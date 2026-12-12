/**
 * Společné grafy CELKEM a export verze 2. Bez sítě a bez zápisu.
 * Spuštění: npx tsx scripts/verify-na-kole-analytika-spolecne.ts
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prazdnyDokumentAnalytiky } from "../src/lib/brana/analytika/model";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import { ANALYTIKA_GRAF_VYCHOZI_OBDOBI, sestavitPodkladySpolecne } from "../src/lib/na-kole/analytika/grafy-spolecne";
import { prazdnyMesicAnalytiky, SPOLECNE_MERENI_OD, type DenSpolecneAnalytiky } from "../src/lib/na-kole/analytika/typy";
import { pripojitKulturniHistorii, sestavitZalohuZCteni, serializovatZalohu } from "../src/lib/na-kole/analytika/zaloha";
import { hraniceSpolecnehoMereni, jeSpolecneCteniPovolene, jeSpolecneMereniZapnute } from "../src/lib/na-kole/analytika/zapnuti";
import { NA_KOLE_TESTOVACI_VETEV } from "../src/lib/na-kole/pojistka-blob";
import type { PodkladSpolecnehoMesice } from "../src/lib/na-kole/analytika/validace";

const TED = okamzikZPrahy(2026, 12, 8, 12, 0);
const ZAHAJENI = "2026-12-08";

let selhani = 0;

function overit(nazev: string, skutecnost: unknown, ocekavano?: unknown): void {
  const ok = ocekavano === undefined ? skutecnost === true : JSON.stringify(skutecnost) === JSON.stringify(ocekavano);
  if (!ok) {
    selhani += 1;
    console.error(`NE  ${nazev}`);
    console.error("  skutečnost:", skutecnost);
    if (ocekavano !== undefined) console.error("  očekáváno:", ocekavano);
    return;
  }
  console.log(`OK  ${nazev}`);
}

function prehled(
  dny: Record<string, DenSpolecneAnalytiky>,
  zahajeni: string | null = ZAHAJENI,
  mesic: PodkladSpolecnehoMesice = { stav: "platny", dny },
) {
  return sestavitPodkladySpolecne({ "2026-12": mesic }, TED, zahajeni)[7];
}

function posledni<T>(rada: readonly T[]): T | undefined {
  return rada[rada.length - 1];
}

function rady(): void {
  const smichane = prehled({
    "2026-12-08": {
      celkem: 1,
      casti: { mesto: 1, kolo: 1 },
      prechody: { "mesto-kolo": 1, "kolo-mesto": 0 },
      setrvani: {
        mesto: { soucetMs: 10_000, pocet: 1 },
        kolo: { soucetMs: 8_000, pocet: 1 },
        navstevy: 1,
      },
    },
  });
  overit("CELKEM není součet částí", smichane.rady.celkem?.soucet, 1);
  overit("vstup do města je vlastní řada", smichane.rady["casti.mesto"]?.soucet, 1);
  overit("vstup do NA KOLE je vlastní řada", smichane.rady["casti.kolo"]?.soucet, 1);
  overit("přechod do NA KOLE se k CELKEM nepřičítá", smichane.rady["prechody.mesto-kolo"]?.soucet, 1);
  overit("opačný přechod zůstane výslovná nula", smichane.rady["prechody.kolo-mesto"]?.soucet, 0);
  overit(
    "průměr dělí počtem hlášení, ne CELKEM ani součtem částí",
    smichane.dobaCelkem.soucet,
    18_000,
  );

  const bezKola = prehled({
    "2026-12-08": {
      celkem: 1,
      setrvani: { mesto: { soucetMs: 10_000, pocet: 1 }, navstevy: 1 },
    },
  });
  overit("jen město dá průměr města", bezKola.dobaCelkem.soucet, 10_000);
  overit("bod jen města není nula", posledni(bezKola.dobaCelkem.rada)?.hodnota, 10_000);

  const jenKolo = prehled({
    "2026-12-08": {
      celkem: 1,
      setrvani: { kolo: { soucetMs: 8_000, pocet: 1 }, navstevy: 1 },
    },
  });
  overit("jen NA KOLE dá průměr kola", jenKolo.dobaCelkem.soucet, 8_000);

  const bezMs = prehled({
    "2026-12-08": { celkem: 1, setrvani: { navstevy: 1 } },
  });
  overit("hlášení bez milisekund není nula", bezMs.dobaCelkem.stav, "chybi");
  overit("hlášení bez milisekund nemá průměr", bezMs.dobaCelkem.soucet, null);

  const vynechanyDen = prehled({
    "2026-12-07": { celkem: 1 },
    "2026-12-08": {
      celkem: 1,
      setrvani: { mesto: { soucetMs: 10_000, pocet: 1 }, navstevy: 1 },
    },
  });
  overit("den bez hlášení doby průměr neblokuje", vynechanyDen.dobaCelkem.soucet, 10_000);

  const nulaDoby = prehled({
    "2026-12-08": {
      setrvani: {
        mesto: { soucetMs: 0, pocet: 1 },
        kolo: { soucetMs: 0, pocet: 1 },
        navstevy: 1,
      },
    },
  });
  overit("výslovná nula milisekund zůstane nulou", nulaDoby.dobaCelkem.soucet, 0);

  const predDoba = prehled({
    "2026-12-07": { setrvani: { mesto: { soucetMs: 10_000, pocet: 1 }, navstevy: 1 } },
  });
  overit("doba před zahájením není průměr", predDoba.dobaCelkem.stav, "nezahajeno");
  overit("doba před zahájením není nula", predDoba.dobaCelkem.soucet, null);

  const bezZahajeni = prehled(
    { "2026-12-08": { setrvani: { mesto: { soucetMs: 10_000, pocet: 1 }, navstevy: 1 } } },
    null,
  );
  overit("prázdné zahájení průměr nedoplní", bezZahajeni.dobaCelkem.stav, "nezahajeno");
  overit("prázdné zahájení nemá nulu", bezZahajeni.dobaCelkem.soucet, null);

  const nula = prehled({ "2026-12-08": { celkem: 0 } });
  overit("výslovná nula zůstane nulou", nula.rady.celkem?.soucet, 0);
  overit("výslovná nula je číslo", posledni(nula.rady.celkem?.rada ?? [])?.stav, "cislo");

  const chybiCast = prehled({ "2026-12-08": { celkem: 1 } });
  overit("chybějící část není nula", chybiCast.rady["casti.mesto"]?.stav, "chybi");
  overit("chybějící část nemá součet", chybiCast.rady["casti.mesto"]?.soucet, null);

  const pred = prehled({ "2026-12-07": { celkem: 5 } });
  const denPred = pred.rady.celkem?.rada.find((bod) => bod.od === "2026-12-07");
  overit("den před zahájením není naměřená pětka", denPred?.hodnota, null);
  overit("okno před doplněným dnem není nula ani pětka", pred.rady.celkem?.soucet, null);

  const poskozeny = prehled({}, ZAHAJENI, { stav: "neplatny" });
  overit("poškozený měsíc není nula", poskozeny.rady.celkem?.stav, "nedostupne");
  overit("poškozený měsíc nemá součet", poskozeny.rady.celkem?.soucet, null);
  overit("poškozený měsíc nemá průměr doby", poskozeny.dobaCelkem.stav, "nedostupne");

  const vse = sestavitPodkladySpolecne({ "2026-12": { stav: "platny", dny: { "2026-12-08": { celkem: 1 } } } }, TED, ZAHAJENI);
  const obdobi = [7, 30, 90, 365] as const;
  overit("období jsou 7, 30, 90 a rok", obdobi.every((klic) => vse[klic].obdobi === klic));
  overit("výchozí období je 30 dní", ANALYTIKA_GRAF_VYCHOZI_OBDOBI, 30);
  overit("rok nemá předchozí období", vse[365].predchoziOkno, null);
  overit("rok je po měsících", vse[365].rozliseni, "mesic");
  overit("třicet dní má předchozí okno", vse[30].predchoziOkno !== null);
  overit("WhatsApp není zdroj CELKEM", !Object.keys(vse[30].rady).some((klic) => klic.includes("whatsapp")));
  overit("kulturní návštěva není řada CELKEM", vse[30].rady.navstevy === undefined);
}

function exportHistorie(): void {
  overit("produkční zahájení je 12. 12. 2026", SPOLECNE_MERENI_OD, "2026-12-12");
  const cela = sestavitZalohuZCteni([], TED);
  if (!cela.ok) {
    overit("prázdné čtení se sestaví", false);
    return;
  }
  overit("export je verze 2", cela.zaloha.verzeFormatu, 2);
  overit("zahájení v exportu je 12. 12. 2026", cela.zaloha.zahajeniSpolecne, "2026-12-12");
  overit("nepřipojená kulturní historie se neoznačí za dokument", cela.zaloha.kulturni.stav, "nepripojena");

  const dokument = prazdnyDokumentAnalytiky();
  const pripojena = pripojitKulturniHistorii(cela.zaloha, { stav: "dokument", dokument });
  const text = serializovatZalohu(pripojena);
  overit("připojený dokument drží účel úplné historie", pripojena.ucel, "kompletni-historie");
  overit("kulturní dokument se vloží beze změny", pripojena.kulturni.stav === "dokument" && pripojena.kulturni.dokument, dokument);
  overit("připojení nepřidá měsíce", pripojena.mesice.length, 0);
  overit("export má jednotky", text.includes("milisekunda") && text.includes("počet"));
  overit("export odlišuje společnou návštěvu města od kulturní", text.includes("Není to kulturní návštěva."));
  overit("export má WhatsApp v kulturních definicích", pripojena.ukazateleKulturni.some((polozka) => polozka.klic === "zdroje.whatsapp"));
  overit("export nevymýšlí den před první zápis", !text.includes("2019-01-01"));

  const bezDokumentu = pripojitKulturniHistorii(cela.zaloha, { stav: "neexistuje" });
  const textBez = serializovatZalohu(bezDokumentu);
  overit("chybějící kulturní dokument není úplná historie", bezDokumentu.ucel, "bez-kulturniho-dokumentu");
  overit("chybějící dokument je výslovný", bezDokumentu.kulturni, { stav: "neexistuje" });
  overit("neúplný export se nejmenuje úplná historie", !textBez.includes('"ucel": "kompletni-historie"'));

  const sMezerou = sestavitZalohuZCteni(
    [
      { mesic: "2026-11", cteni: { stav: "neexistuje" } },
      { mesic: "2026-12", cteni: { stav: "platny", dokument: prazdnyMesicAnalytiky("2026-12"), etag: "a" } },
    ],
    TED,
  );
  overit("mezera zůstane mezerou", sMezerou.ok && sMezerou.zaloha.stavDat, "sMezerami");
  const poskozeny = sestavitZalohuZCteni([{ mesic: "2026-12", cteni: { stav: "neplatny", etag: "x" } }], TED);
  overit("poškozený měsíc se nevydá", !poskozeny.ok && poskozeny.ok === false && poskozeny.duvod, "neuplna");
}

function soubory(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const trasa = cist("src/app/api/na-kole/analytika/stahnout/route.ts");
  const cteni = cist("src/lib/na-kole/analytika/podklady-grafu.ts");
  const spolecne = cteni.slice(cteni.indexOf("function nacistPodkladySpolecne"));
  const obal = cist("src/components/na-kole/admin/SpolecnaAnalytikaGrafy.tsx");
  const brana = cist("src/components/brana/admin/BranaAdminAnalytikaGrafy.tsx");
  const stranka = cist("src/app/na-kole/admin/analytika/page.tsx");
  overit(
    "export čte kulturu až po přihlášení a bráně běhu",
    trasa.indexOf("jeAdminPrihlasen") >= 0 &&
      trasa.indexOf("jeAdminPrihlasen") < trasa.indexOf("jeSpolecneCteniPovolene") &&
      trasa.indexOf("jeSpolecneCteniPovolene") < trasa.indexOf("nacistBranaAnalytikuKeCteni") &&
      trasa.includes("status: 409") &&
      trasa.includes("status: 503") &&
      trasa.includes("poskozeny") &&
      trasa.includes("neexistuje") &&
      trasa.includes("serializovatZalohu(spojeno)") &&
      !trasa.includes("serializovatZalohu(priprava.zaloha)") &&
      !trasa.includes(".put(") &&
      !trasa.includes("ulozit") &&
      !trasa.includes("volbySoukromehoUlozisteNaKole"),
  );
  overit(
    "společné čtení je za branou běhu a nic nezapisuje",
    spolecne.indexOf("jeSpolecneCteniPovolene") >= 0 &&
      spolecne.indexOf("jeSpolecneCteniPovolene") < spolecne.indexOf("cistRozsah") &&
      !spolecne.includes(".put(") &&
      !spolecne.includes("volbySoukromehoUlozisteNaKole"),
  );
  overit(
    "společné ovládání má dva řádky a etalon tlačítek",
    obal.includes('aria-label="Přehled"') &&
      obal.includes('aria-label="Období"') &&
      obal.includes("CELKEM") &&
      obal.includes("VE MĚSTĚ") &&
      obal.includes("NA KOLE") &&
      obal.includes("min-h-11") &&
      obal.includes("flex-wrap") &&
      obal.includes("useState<Prehled>(\"celkem\")") &&
      obal.includes("useState<ObdobiGrafu>(30)") &&
      obal.includes("GrafKrivek"),
  );
  overit("kulturní graf nezískal cestu NA KOLE", brana.includes("getScreenCTM()") && !brana.includes("na-kole"));
  overit(
    "popisek doby počítá nevyužitou část jako nulu",
    obal.includes("Nevyužitá část je nula milisekund.") &&
      !obal.includes("Chybějící milisekundy jedné části") &&
      obal.includes("zkusebni") &&
      obal.includes("Nuly se nedoplňují."),
  );
  overit(
    "stránka NA KOLE dál jen čte",
    stranka.includes("NaKoleAdminAnalytikaGrafy") &&
      stranka.includes("nacistPodkladyGrafuNaKole") &&
      !stranka.includes("zapsatPrirustek") &&
      !stranka.includes("ulozit"),
  );
}

function behZapnuti(): void {
  const puvodniEnv = process.env.VERCEL_ENV;
  const puvodniVetev = process.env.VERCEL_GIT_COMMIT_REF;
  const obnovit = () => {
    if (puvodniEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = puvodniEnv;
    if (puvodniVetev === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
    else process.env.VERCEL_GIT_COMMIT_REF = puvodniVetev;
  };
  try {
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    overit("ostatní běh měření nezapne", jeSpolecneMereniZapnute() === false && jeSpolecneCteniPovolene() === false);
    overit("ostatní běh nemá hranici", hraniceSpolecnehoMereni(), null);

    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    overit("náhled měření zapne", jeSpolecneMereniZapnute() && jeSpolecneCteniPovolene());
    overit("náhled drží zkušební den", hraniceSpolecnehoMereni(), "2026-12-08");

    process.env.VERCEL_ENV = "production";
    delete process.env.VERCEL_GIT_COMMIT_REF;
    overit("produkce se schváleným datem zapisuje", jeSpolecneMereniZapnute() === true && jeSpolecneCteniPovolene());
    overit("produkce má hranici 12. 12. 2026", hraniceSpolecnehoMereni(), "2026-12-12");
    overit("konstanta zahájení je 12. 12. 2026", SPOLECNE_MERENI_OD, "2026-12-12");
  } finally {
    obnovit();
  }
}

function beh(): void {
  rady();
  exportHistorie();
  soubory();
  behZapnuti();
  if (selhani > 0) {
    console.error(`Ověření společné analytiky skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření společné analytiky prošla.");
}

beh();
