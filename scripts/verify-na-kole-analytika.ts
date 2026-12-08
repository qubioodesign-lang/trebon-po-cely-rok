/**
 * Datový model a izolace analytiky NA KOLE.
 * Spuštění: npm run test:na-kole-analytika
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import { cistRozsah } from "../src/lib/na-kole/analytika/cteni";
import {
  cestaMesice,
  mesicZCesty,
  mesiceZNazvu,
  priraditOkamzik,
} from "../src/lib/na-kole/analytika/prirazeni";
import { ANALYTIKA_POKUSU_ZAPISU } from "../src/lib/na-kole/analytika/typy";
import { cistMesic, sestavitPrirustek, type PrirustekDne } from "../src/lib/na-kole/analytika/validace";
import { serializovatZalohu, sestavitZalohuZCteni } from "../src/lib/na-kole/analytika/zaloha";
import { zapsatPrirustek, zapsatPrirustky } from "../src/lib/na-kole/analytika/zapis";
import {
  spustitZkouskuUlozeniAnalytiky,
  vytvoritPametAnalytiky,
  type PametAnalytiky,
} from "../src/lib/na-kole/analytika/zkouska";

let selhani = 0;

function overit(nazev: string, skutecnost: unknown, ocekavano?: unknown): void {
  const ok =
    ocekavano === undefined
      ? skutecnost === true
      : JSON.stringify(skutecnost) === JSON.stringify(ocekavano);
  if (!ok) {
    selhani += 1;
    console.error(`NE  ${nazev}`);
    console.error("  skutečnost:", skutecnost);
    if (ocekavano !== undefined) console.error("  očekáváno:", ocekavano);
    return;
  }
  console.log(`OK  ${nazev}`);
}

function navsteva(okamzik: Date, vracejiciSe = false): PrirustekDne {
  return sestavitPrirustek(okamzik, {
    navstevy: 1,
    novi: vracejiciSe ? 0 : 1,
    vracejici: vracejiciSe ? 1 : 0,
    spusteni: { prohlizec: 1 },
    zarizeni: { android: 1 },
    oblast: { trebonsko: 1 },
    pohledy: { dnes: { prvni: 1 } },
    zdroje: { qr: 1 },
  });
}

function denZTextu(text: string | null, klic: string): number | null {
  if (!text) return null;
  const dokument = cistMesic(JSON.parse(text) as unknown);
  return dokument?.dny[klic]?.navstevy ?? null;
}

function soubory(adresar: string): string[] {
  if (!existsSync(adresar)) return [];
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar)) {
    const cesta = join(adresar, polozka);
    if (statSync(cesta).isDirectory()) nalezene.push(...soubory(cesta));
    else nalezene.push(cesta);
  }
  return nalezene;
}

async function soubeznyZapis(pamet: PametAnalytiky, okamzik: Date, ted: Date): Promise<void> {
  let cteni = 0;
  let otevrit: () => void = () => undefined;
  const bran = new Promise<void>((resolve) => {
    otevrit = resolve;
  });
  const puvodni = pamet.io.nacist.bind(pamet.io);
  pamet.io.nacist = async (mesic) => {
    const vysledek = await puvodni(mesic);
    cteni += 1;
    if (cteni === 1) await bran;
    if (cteni === 2) otevrit();
    return vysledek;
  };
  const vysledky = await Promise.all([
    zapsatPrirustek(pamet.io, navsteva(okamzik), ted),
    zapsatPrirustek(pamet.io, navsteva(okamzik, true), ted),
  ]);
  overit(
    "souběžné zápisy se oba uloží",
    vysledky.every((vysledek) => vysledek.stav === "ulozeno"),
  );
}

async function hlavni(): Promise<void> {
  const zkouska = await spustitZkouskuUlozeniAnalytiky();
  overit("praktická zkouška projde v paměti", zkouska.vysledek, "prosel");
  for (const krok of zkouska.kroky) {
    overit(`zkouška: ${krok.nazev}`, krok.stav, "prosel");
  }

  const vznik = vytvoritPametAnalytiky();
  const vznikTed = okamzikZPrahy(2026, 6, 2, 12, 0);
  const vznikDen = okamzikZPrahy(2026, 6, 2, 9, 0);
  const prvni = await zapsatPrirustek(vznik.io, navsteva(vznikDen), vznikTed);
  overit("vznikne první měsíční dokument", prvni.stav, "ulozeno");
  overit("první den má jednu návštěvu", denZTextu(vznik.text("2026-06"), "2026-06-02"), 1);
  const druhy = await zapsatPrirustek(vznik.io, navsteva(vznikDen, true), vznikTed);
  overit("druhý zápis aktualizuje tentýž den", druhy.stav, "ulozeno");
  overit("v dni jsou dvě návštěvy", denZTextu(vznik.text("2026-06"), "2026-06-02"), 2);

  const soubeh = vytvoritPametAnalytiky();
  const soubehDen = okamzikZPrahy(2026, 6, 15, 10, 0);
  const soubehTed = okamzikZPrahy(2026, 6, 15, 12, 0);
  await soubeznyZapis(soubeh, soubehDen, soubehTed);
  overit("souběh neztratí návštěvu", denZTextu(soubeh.text("2026-06"), "2026-06-15"), 2);

  const pulnocZima = okamzikZPrahy(2027, 1, 1, 0, 30);
  overit("půlnoc v Praze je v UTC ještě předchozí den", pulnocZima.toISOString(), "2026-12-31T23:30:00.000Z");
  const novyRok = vytvoritPametAnalytiky();
  const rocni = await zapsatPrirustek(novyRok.io, navsteva(pulnocZima), pulnocZima);
  overit("přelom roku patří lednu podle Prahy", rocni.stav === "ulozeno" && rocni.mesice, ["2027-01"]);
  overit("prosincový soubor při lednové půlnoci nevznikne", novyRok.text("2026-12"), null);

  const pulnocLeto = okamzikZPrahy(2026, 7, 1, 0, 30);
  overit("letní půlnoc v Praze je o dvě hodiny před UTC", pulnocLeto.toISOString(), "2026-06-30T22:30:00.000Z");
  const cervenec = vytvoritPametAnalytiky();
  await zapsatPrirustek(cervenec.io, navsteva(pulnocLeto), pulnocLeto);
  overit("letní půlnoc patří červenci", denZTextu(cervenec.text("2026-07"), "2026-07-01"), 1);
  overit("červen se kvůli UTC nezaloží", cervenec.text("2026-06"), null);

  const vecer = okamzikZPrahy(2026, 6, 15, 23, 59);
  const rano = okamzikZPrahy(2026, 6, 16, 0, 0);
  const prelomDne = vytvoritPametAnalytiky();
  prelomDne.cteni.length = 0;
  prelomDne.zapisy.length = 0;
  const dvaDny = await zapsatPrirustky(prelomDne.io, [navsteva(vecer), navsteva(rano)], rano);
  overit("půlnoc rozdělí dva dny jednoho měsíce", dvaDny.stav === "ulozeno" && dvaDny.dny, [
    "2026-06-15",
    "2026-06-16",
  ]);
  overit("dva dny téhož měsíce jsou jeden zápis", prelomDne.zapisy, ["2026-06"]);

  const stara = okamzikZPrahy(2026, 12, 31, 23, 50);
  const poPulnoci = okamzikZPrahy(2027, 1, 1, 0, 20);
  const opozdena = vytvoritPametAnalytiky();
  const zpozdeni = await zapsatPrirustek(opozdena.io, navsteva(stara), poPulnoci);
  overit(
    "opožděná událost patří dni, kdy nastala",
    zpozdeni.stav === "ulozeno" && zpozdeni.opozdene,
    ["2026-12-31"],
  );
  overit("opožděný zápis nezaloží leden", opozdena.text("2027-01"), null);
  overit("prosinec opožděnou návštěvu má", denZTextu(opozdena.text("2026-12"), "2026-12-31"), 1);

  const silvestr = okamzikZPrahy(2026, 12, 31, 23, 59);
  const blizko = new Date(silvestr.getTime() + 90_000);
  const daleko = new Date(silvestr.getTime() + 180_000);
  const skluz = vytvoritPametAnalytiky();
  const prijaty = await zapsatPrirustek(skluz.io, navsteva(blizko), silvestr);
  overit("dvě minuty přes půlnoc se ještě přijmou", prijaty.stav === "ulozeno" && prijaty.mesice, [
    "2027-01",
  ]);
  const budoucnost = vytvoritPametAnalytiky();
  const odmitnuta = await zapsatPrirustek(budoucnost.io, navsteva(daleko), silvestr);
  overit("vzdálenější budoucnost se odmítne", odmitnuta, {
    stav: "odmitnuto",
    duvod: "budoucnost",
  });
  overit("odmítnutá budoucnost nic nezaloží", budoucnost.text("2027-01"), null);

  const dnes = okamzikZPrahy(2026, 6, 15, 11, 0);
  const zitra = okamzikZPrahy(2026, 6, 16, 12, 0);
  const smes = vytvoritPametAnalytiky();
  const davka = await zapsatPrirustky(smes.io, [navsteva(dnes), navsteva(zitra)], dnes);
  overit("jedna budoucí položka zastaví celou dávku", davka, {
    stav: "odmitnuto",
    duvod: "budoucnost",
  });
  overit("zastavená dávka neotevře zápis", smes.zapisy.length, 0);

  const historicka = vytvoritPametAnalytiky();
  for (let poradi = 0; poradi < 48; poradi += 1) {
    const rok = 2020 + Math.floor(poradi / 12);
    const mesic = (poradi % 12) + 1;
    const okamzik = okamzikZPrahy(rok, mesic, 1, 12, 0);
    await zapsatPrirustek(historicka.io, navsteva(okamzik), okamzik);
  }
  const staryText = historicka.text("2020-01");
  historicka.cteni.length = 0;
  historicka.zapisy.length = 0;
  const cerven = okamzikZPrahy(2026, 6, 15, 12, 0);
  await zapsatPrirustek(historicka.io, navsteva(cerven), cerven);
  overit(
    "běžný zápis čte jen svůj měsíc",
    historicka.cteni.every((mesic) => mesic === "2026-06") && historicka.cteni.length > 0,
  );
  overit(
    "běžný zápis přepisuje jen svůj měsíc",
    historicka.zapisy.every((mesic) => mesic === "2026-06"),
  );
  overit("čtyři roky starší měsíc zůstane stejný", historicka.text("2020-01"), staryText);

  const rozsahPamet = vytvoritPametAnalytiky();
  await zapsatPrirustek(rozsahPamet.io, navsteva(okamzikZPrahy(2026, 1, 10, 10, 0)), okamzikZPrahy(2026, 3, 1, 10, 0));
  await zapsatPrirustek(rozsahPamet.io, navsteva(okamzikZPrahy(2026, 3, 1, 10, 0)), okamzikZPrahy(2026, 3, 1, 10, 0));
  rozsahPamet.vlozit("2026-04", "{");
  rozsahPamet.zapisy.length = 0;
  const rozsah = await cistRozsah(rozsahPamet.io, "2025-12", "2026-04");
  overit(
    "rozsah přes rok rozliší chybějící, platné a poškozené",
    rozsah.ok
      ? rozsah.polozky.map((polozka) => `${polozka.mesic}:${polozka.cteni.stav}`)
      : [],
    [
      "2025-12:neexistuje",
      "2026-01:platny",
      "2026-02:neexistuje",
      "2026-03:platny",
      "2026-04:neplatny",
    ],
  );
  overit("čtení rozsahu nezapisuje", rozsahPamet.zapisy.length, 0);
  overit("chybějící únor nevznikl", rozsahPamet.text("2026-02"), null);
  overit("poškozený duben se čtením nezmění", rozsahPamet.text("2026-04"), "{");

  const poskozenyZapis = vytvoritPametAnalytiky();
  poskozenyZapis.vlozit("2026-05", "{");
  const odmitnuty = await zapsatPrirustek(
    poskozenyZapis.io,
    navsteva(okamzikZPrahy(2026, 5, 2, 10, 0)),
    okamzikZPrahy(2026, 5, 2, 11, 0),
  );
  overit("poškozený měsíc se nepřepíše", odmitnuty, { stav: "neplatnyDokument", mesic: "2026-05" });
  overit("text poškozeného měsíce zůstane", poskozenyZapis.text("2026-05"), "{");

  const nedostupna = vytvoritPametAnalytiky();
  nedostupna.io.nacist = async () => {
    throw new Error("síť");
  };
  let zapisu = 0;
  nedostupna.io.ulozit = async () => {
    zapisu += 1;
    return { etag: "x" };
  };
  const vypadek = await zapsatPrirustek(
    nedostupna.io,
    navsteva(okamzikZPrahy(2026, 5, 3, 10, 0)),
    okamzikZPrahy(2026, 5, 3, 11, 0),
  );
  overit("nedostupný měsíc se nezakládá", vypadek, { stav: "nedostupne", mesic: "2026-05" });
  overit("při výpadku není zápis", zapisu, 0);

  const ciziMesic = cistMesic(
    {
      verze: 1,
      cast: "na-kole",
      casovePasmo: "Europe/Prague",
      mesic: "2026-01",
      dny: {
        "2026-02-01": {
          ...sestavitPrirustek(okamzikZPrahy(2026, 1, 1, 10, 0)),
          okamzik: undefined,
        },
      },
    },
    "2026-01",
  );
  overit("den jiného měsíce dokument znehodnotí", ciziMesic, null);
  overit("29. únor 2026 není kalendářní den", priraditOkamzik(new Date("2026-02-29T12:00:00.000Z"), new Date("2026-02-28T12:00:00.000Z")).ok, false);
  const prestupny = await zapsatPrirustek(
    vytvoritPametAnalytiky().io,
    navsteva(okamzikZPrahy(2028, 2, 29, 12, 0)),
    okamzikZPrahy(2028, 2, 29, 13, 0),
  );
  overit("29. únor 2028 se zapíše", prestupny.stav === "ulozeno" && prestupny.dny, ["2028-02-29"]);

  const konflikt = vytvoritPametAnalytiky();
  konflikt.io.ulozit = async () => {
    throw new BlobPreconditionFailedError();
  };
  const poKonfliktech = await zapsatPrirustek(
    konflikt.io,
    navsteva(okamzikZPrahy(2026, 8, 1, 10, 0)),
    okamzikZPrahy(2026, 8, 1, 11, 0),
  );
  overit("po opakovaném střetu se zápis vzdá", poKonfliktech, { stav: "konflikt", mesic: "2026-08" });
  overit("počet pokusů je omezený", ANALYTIKA_POKUSU_ZAPISU, 8);

  const cast = vytvoritPametAnalytiky();
  const puvodniUlozeni = cast.io.ulozit.bind(cast.io);
  cast.io.ulozit = async (mesic, dokument, etag) => {
    if (mesic === "2027-01") throw new BlobPreconditionFailedError();
    return puvodniUlozeni(mesic, dokument, etag);
  };
  const castecne = await zapsatPrirustky(
    cast.io,
    [navsteva(okamzikZPrahy(2026, 12, 31, 20, 0)), navsteva(okamzikZPrahy(2027, 1, 1, 10, 0))],
    okamzikZPrahy(2027, 1, 1, 11, 0),
  );
  overit("nedokončený sousední měsíc neshodí už uložený", castecne.stav, "castecne");
  overit("prosinec ve smíšené dávce zůstane", denZTextu(cast.text("2026-12"), "2026-12-31"), 1);
  overit("nedokončený leden nevznikne", cast.text("2027-01"), null);

  const zalohaPamet = vytvoritPametAnalytiky();
  await zapsatPrirustek(
    zalohaPamet.io,
    navsteva(okamzikZPrahy(2026, 1, 5, 10, 0)),
    okamzikZPrahy(2026, 3, 5, 10, 0),
  );
  await zapsatPrirustek(
    zalohaPamet.io,
    navsteva(okamzikZPrahy(2027, 1, 5, 10, 0)),
    okamzikZPrahy(2027, 1, 5, 11, 0),
  );
  const podklady = await cistRozsah(zalohaPamet.io, "2026-01", "2027-01");
  const zaloha = podklady.ok
    ? sestavitZalohuZCteni(podklady.polozky, okamzikZPrahy(2027, 1, 6, 8, 0))
    : null;
  const textZalohy = zaloha?.ok ? serializovatZalohu(zaloha.zaloha) : "";
  overit("záloha projde i s chybějícími měsíci", zaloha?.ok === true && zaloha.zaloha.stavDat, "sMezerami");
  overit("záloha nese verzi, pásmo a definici návštěvy", textZalohy.includes("\"verzeFormatu\": 2") && textZalohy.includes("Europe/Prague") && textZalohy.includes("30 minut"));
  overit("záloha vysvětluje jednotky a odvozené ukazatele", textZalohy.includes("milisekunda") && textZalohy.includes("spendlikKlik / navstevy"));
  overit("záloha drží oba ledny pro meziroční porovnání", zaloha?.ok === true && zaloha.zaloha.mesice.map((mesic) => mesic.mesic), [
    "2026-01",
    "2027-01",
  ]);
  overit("záloha neobsahuje identifikátor návštěvníka", !textZalohy.includes("navstevnikId"));
  overit("záloha pojmenovává budoucí celek bez jeho výpočtu", textZalohy.includes("CELKEM") && !textZalohy.includes("\"cast\": \"ve-meste\""));

  zalohaPamet.vlozit("2027-02", "{");
  const sPoskozenim = await cistRozsah(zalohaPamet.io, "2027-01", "2027-02");
  const neuplna = sPoskozenim.ok
    ? sestavitZalohuZCteni(sPoskozenim.polozky, okamzikZPrahy(2027, 2, 2, 8, 0))
    : null;
  overit("poškozený měsíc zabrání označit zálohu za kompletní", neuplna, {
    ok: false,
    duvod: "neuplna",
    mesice: ["2027-02"],
  });

  overit("cesta měsíce je jen analytika NA KOLE", cestaMesice("2026-12"), "na-kole/analytika/2026-12.json");
  overit("cesta kulturní analytiky se nevrací", cestaMesice("data/brana-analytika.json"), null);
  overit(
    "cizí názvy se do historie nepočítají",
    mesiceZNazvu([
      "data/brana-analytika.json",
      "na-kole/dokument.json",
      "na-kole/analytika/zkouska/2099-01.json",
      "na-kole/analytika/2026-12.json",
      "https://blob.example/na-kole/analytika/2026-11.json",
    ]),
    ["2026-11", "2026-12"],
  );
  overit("měsíc z adresy kulturní analytiky je prázdný", mesicZCesty("data/brana-analytika.json"), null);

  const root = fileURLToPath(new URL("..", import.meta.url));
  const slozka = join(root, "src/lib/na-kole/analytika");
  const textSlozky = soubory(slozka).map((cesta) => readFileSync(cesta, "utf8")).join("\n");
  const blob = readFileSync(join(slozka, "blob.ts"), "utf8");
  const aplikace = soubory(join(root, "src/app")).concat(soubory(join(root, "src/components")));
  const povoleneNapojeni = new Set([
    "src/app/api/na-kole/analytika/route.ts",
    "src/app/api/na-kole/analytika/stahnout/route.ts",
    "src/app/na-kole/admin/analytika/page.tsx",
    "src/components/na-kole/admin/NaKoleAdminAnalytikaGrafy.tsx",
    "src/components/na-kole/admin/SpolecnaAnalytikaGrafy.tsx",
    "src/components/na-kole/NaKoleRozpoznaniNavstevy.tsx",
    "src/components/na-kole/NaKoleObrazovka.tsx",
    "src/components/brana/BranaVyzvaPlocha.tsx",
    "src/app/brana/admin/analytika/page.tsx",
  ]);
  const napojene = aplikace.filter((cesta) => readFileSync(cesta, "utf8").includes("na-kole/analytika"));
  const navic = napojene
    .map((cesta) => cesta.slice(root.length).replaceAll("\\", "/").replace(/^\//, ""))
    .filter((cesta) => !povoleneNapojeni.has(cesta));
  overit(
    "modul nezapisuje kulturní analytiku",
    !textSlozky.includes("data/brana-analytika") &&
      !textSlozky.includes("/api/brana/analytika") &&
      !textSlozky.includes("zaznamenatBranaAnalytiku") &&
      !textSlozky.includes("nastavitBranaVylouceni") &&
      !textSlozky.includes("na-kole/uloziste") &&
      !textSlozky.includes("web-push") &&
      navic.length === 0,
  );
  overit(
    "síťový zápis je podmíněný a jen v testovacím běhu",
    blob.includes("jeNaKoleTestovaciBeh") &&
      blob.includes("ifMatch: etag") &&
      blob.includes('access: "private"') &&
      blob.includes("useCache: false") &&
      blob.includes("allowOverwrite: etag !== null") &&
      blob.includes("na-kole/analytika/") &&
      !blob.includes("BLOB_READ_WRITE_TOKEN") &&
      !blob.includes("BLOB_BRANA_ADMIN_READ_WRITE_TOKEN"),
  );

  if (selhani > 0) {
    console.error(`Ověření analytiky skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření analytiky NA KOLE prošla.");
}

void hlavni().then(
  () => undefined,
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
