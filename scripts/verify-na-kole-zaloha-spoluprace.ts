/**
 * Ověření zálohy spolupráce bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-zaloha-spoluprace
 * Síť nevolá a soubor sit.ts nenačítá.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NA_KOLE_ADMIN_SPRAVA_SEKCE } from "../src/lib/na-kole/admin/sekce";
import { textCasuOperace } from "../src/lib/na-kole/historie/archiv";
import { SPOLUPRACE_CESTA, type SpolupraceDokument } from "../src/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "../src/lib/na-kole/spoluprace/validace";
import { NA_KOLE_PREFIX_ZALOH } from "../src/lib/na-kole/zaloha/obalka";
import {
  PREFIX_ZALOH_SPOLUPRACE,
  VERZE_ZALOHY_SPOLUPRACE,
  ZALOHA_SPOLUPRACE_HLASKY,
  cestaZalohySpoluprace,
  idZCestyZalohySpoluprace,
  nazevSouboruZalohySpoluprace,
  serializovatZalohuSpoluprace,
  sestavitIdZalohySpoluprace,
  validovatSouborZalohySpoluprace,
} from "../src/lib/na-kole/zaloha-spoluprace/obalka";
import {
  nacistSeznamZalohSpoluprace,
  smazatZalohuSpoluprace,
  stahnoutZalohuSpoluprace,
  vytvoritZalohuSpoluprace,
  type NacteniZiveSpoluprace,
  type VysledekCteniZalohySpoluprace,
  type VysledekZapisuZalohySpoluprace,
  type ZalohaSpolupraceIo,
  type ZdrojeZalohySpoluprace,
} from "../src/lib/na-kole/zaloha-spoluprace/operace";
import { vyhradneProSpravceSpoluprace } from "../src/lib/na-kole/zaloha-spoluprace/pristup";

function overit(nazev: string, podminka: boolean, detail = ""): void {
  if (!podminka) throw new Error(detail ? `${nazev}: ${detail}` : nazev);
  console.log(`OK  ${nazev}`);
}

function klic(znak: string): string {
  return znak.repeat(64);
}

function dokumentNeboChyba(vstup: unknown): SpolupraceDokument {
  const vysledek = validovatSpolupraci(vstup);
  if (!vysledek.ok) throw new Error("Fiktivní dokument spolupráce není platný.");
  return vysledek.dokument;
}

function fiktivniDokument(): SpolupraceDokument {
  const generace = klic("a");
  return dokumentNeboChyba({
    verze: 1,
    zaznamy: [
      {
        mistoId: "fiktivni-zastavka",
        generace,
        telefon: "+420777000111",
        poznamka: "Interní poznámka\nřádek",
        overeniKontaktu: "2026-12-01",
        odkazy: [
          {
            identifikator: klic("b"),
            generace,
            stav: "platny",
            vytvoreno: "2026-12-01T10:00:00.000Z",
            zruseno: null,
          },
          {
            identifikator: klic("c"),
            generace,
            stav: "neplatny",
            vytvoreno: "2026-11-01T10:00:00.000Z",
            zruseno: "2026-12-01T11:00:00.000Z",
          },
        ],
      },
      {
        mistoId: "druha-zastavka",
        generace: klic("d"),
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        odkazy: [],
      },
    ],
  });
}

type Pamet = {
  io: ZalohaSpolupraceIo;
  soubory: Map<string, string>;
  zivyText: () => string;
  cteniZiveho: () => number;
  smazane: () => readonly string[];
};

function pamet(
  zivy: NacteniZiveSpoluprace,
  volby: {
    zapis?: (id: string, text: string, soubory: Map<string, string>) => VysledekZapisuZalohySpoluprace;
    cteni?: (id: string, text: string | undefined) => VysledekCteniZalohySpoluprace;
    seznam?: () => { stav: "nacteno"; id: readonly string[] } | { stav: "nedostupne" };
    smazani?: (id: string, soubory: Map<string, string>) => { stav: "smazano" } | { stav: "chybi" } | { stav: "selhalo" };
  } = {},
): Pamet {
  const soubory = new Map<string, string>();
  const smazane: string[] = [];
  let cteniZiveho = 0;
  const zivyText = JSON.stringify(zivy);
  const io: ZalohaSpolupraceIo = {
    nacistZivy: async () => {
      cteniZiveho += 1;
      if (zivy.stav === "platny") return { stav: "platny", dokument: JSON.parse(zivyText).dokument };
      return zivy;
    },
    nacistZalohu: async (id) => {
      const text = soubory.get(id);
      if (volby.cteni) return volby.cteni(id, text);
      if (text === undefined) return { stav: "chybi" };
      return { stav: "nacteno", text };
    },
    ulozitZalohu: async (id, text) => {
      if (volby.zapis) return volby.zapis(id, text, soubory);
      if (soubory.has(id)) return { stav: "obsazeno" };
      soubory.set(id, text);
      return { stav: "ulozeno" };
    },
    seznamId: async () => {
      if (volby.seznam) return volby.seznam();
      return { stav: "nacteno", id: [...soubory.keys()] };
    },
    smazatZalohu: async (id) => {
      smazane.push(id);
      if (volby.smazani) return volby.smazani(id, soubory);
      if (!soubory.has(id)) return { stav: "chybi" };
      soubory.delete(id);
      return { stav: "smazano" };
    },
  };
  return {
    io,
    soubory,
    zivyText: () => JSON.stringify(zivy),
    cteniZiveho: () => cteniZiveho,
    smazane: () => smazane,
  };
}

function zdroje(casy: readonly string[], nahody: readonly string[]): ZdrojeZalohySpoluprace {
  let cas = 0;
  let nahoda = 0;
  return {
    cas: () => new Date(casy[cas++] ?? casy[casy.length - 1] ?? "2026-12-05T18:00:00.000Z"),
    nahoda: () => nahody[nahoda++] ?? "aaaaaaaa",
  };
}

function textSlozky(adresar: string): string {
  let text = "";
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (polozka.isDirectory()) text += textSlozky(cesta);
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) {
      text += readFileSync(cesta, "utf8");
    }
  }
  return text;
}

async function hlavni(): Promise<void> {
  const dokument = fiktivniDokument();
  const otisk = JSON.stringify(dokument);
  const prvni = pamet({ stav: "platny", dokument });
  const vytvoreno = await vytvoritZalohuSpoluprace(
    prvni.io,
    zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]),
  );
  overit(
    "záloha vznikne jen z platného dokumentu a ohlásí úspěch až po shodě",
    vytvoreno.stav === "vytvorena" &&
      vytvoreno.vytvoreno === "2026-12-05T18:00:00.000Z" &&
      JSON.stringify(vytvoreno.dokument) === otisk &&
      prvni.soubory.size === 1,
  );
  const ulozeny = [...prvni.soubory.values()][0] ?? "";
  const validace = validovatSouborZalohySpoluprace(ulozeny);
  const zaznam = validace.ok ? validace.zaloha.dokument.zaznamy[0] : null;
  const odkazy = zaznam?.odkazy ?? [];
  overit(
    "záloha uchová kontakty, poznámky, ověření, generace, odkazy i zneplatnění",
    validace.ok &&
      validace.zaloha.verzeZalohy === VERZE_ZALOHY_SPOLUPRACE &&
      validace.zaloha.dokument.zaznamy.length === 2 &&
      zaznam?.mistoId === "fiktivni-zastavka" &&
      zaznam.generace === klic("a") &&
      zaznam.telefon === "+420777000111" &&
      zaznam.poznamka === "Interní poznámka\nřádek" &&
      zaznam.overeniKontaktu === "2026-12-01" &&
      odkazy[0]?.identifikator === klic("b") &&
      odkazy[0]?.stav === "platny" &&
      odkazy[0]?.generace === klic("a") &&
      odkazy[0]?.zruseno === null &&
      odkazy[1]?.identifikator === klic("c") &&
      odkazy[1]?.stav === "neplatny" &&
      odkazy[1]?.zruseno === "2026-12-01T11:00:00.000Z" &&
      validace.zaloha.dokument.zaznamy[1]?.telefon === null &&
      validace.zaloha.dokument.zaznamy[1]?.poznamka === null &&
      JSON.stringify(validace.zaloha.dokument) === otisk &&
      prvni.zivyText() === JSON.stringify({ stav: "platny", dokument }),
  );

  const druhy = await vytvoritZalohuSpoluprace(
    prvni.io,
    zdroje(["2026-12-05T19:00:00.000Z"], ["bbb22222"]),
  );
  const puvodni = prvni.soubory.get(vytvoreno.stav === "vytvorena" ? vytvoreno.id : "") ?? "";
  overit(
    "nová záloha starší nepřepíše",
    druhy.stav === "vytvorena" &&
      druhy.id !== (vytvoreno.stav === "vytvorena" ? vytvoreno.id : "") &&
      prvni.soubory.size === 2 &&
      prvni.soubory.get(vytvoreno.stav === "vytvorena" ? vytvoreno.id : "") === puvodni &&
      puvodni === ulozeny,
  );

  const stazeni = await stahnoutZalohuSpoluprace(
    prvni.io,
    vytvoreno.stav === "vytvorena" ? vytvoreno.id : "",
  );
  overit(
    "stažený soubor je přesně uložený obsah",
    stazeni.stav === "soubor" &&
      stazeni.obsah === ulozeny &&
      stazeni.nazev === nazevSouboruZalohySpoluprace(stazeni.id) &&
      JSON.stringify(stazeni.zaloha.dokument) === otisk &&
      serializovatZalohuSpoluprace(stazeni.zaloha) === ulozeny,
  );

  const seznam = await nacistSeznamZalohSpoluprace(prvni.io);
  overit(
    "nejnovější záloha je první a nese počet zastávek i velikost",
    seznam.stav === "nacteno" &&
      seznam.polozky[0]?.stav === "platna" &&
      seznam.polozky[0].vytvoreno === "2026-12-05T19:00:00.000Z" &&
      seznam.polozky[0].pocetZastavek === 2 &&
      seznam.polozky[0].velikostBajtu === new TextEncoder().encode(prvni.soubory.get(seznam.polozky[0].id) ?? "").length &&
      seznam.polozky[1]?.stav === "platna" &&
      seznam.polozky[1].vytvoreno === "2026-12-05T18:00:00.000Z" &&
      textCasuOperace("2026-12-05T18:00:00.000Z").includes("2026"),
  );

  const chybejici = pamet({ stav: "neexistuje" });
  const bezDokumentu = await vytvoritZalohuSpoluprace(chybejici.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  const neplatny = pamet({ stav: "neplatny" });
  const odmitnuty = await vytvoritZalohuSpoluprace(neplatny.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  const nedostupny = pamet({ stav: "nedostupne" });
  const bezCteni = await vytvoritZalohuSpoluprace(nedostupny.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  const hazi = pamet({ stav: "platny", dokument });
  hazi.io.nacistZivy = async () => {
    throw new Error("výpadek");
  };
  const poVyjimce = await vytvoritZalohuSpoluprace(hazi.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  overit(
    "chybějící, neplatný ani nedostupný dokument nenahradí prázdná záloha",
    bezDokumentu.stav === "neexistuje" &&
      chybejici.soubory.size === 0 &&
      odmitnuty.stav === "neplatnyDokument" &&
      neplatny.soubory.size === 0 &&
      bezCteni.stav === "nedostupne" &&
      nedostupny.soubory.size === 0 &&
      poVyjimce.stav === "nedostupne" &&
      hazi.soubory.size === 0,
  );

  const selhani = pamet(
    { stav: "platny", dokument },
    { zapis: () => ({ stav: "selhalo" }) },
  );
  const predSelhanim = selhani.zivyText();
  const neuspech = await vytvoritZalohuSpoluprace(selhani.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  overit(
    "chyba úložiště zálohu neohlásí jako uloženou a živý dokument nechá",
    neuspech.stav === "selhala" && selhani.soubory.size === 0 && selhani.zivyText() === predSelhanim,
  );

  const nejasne = pamet(
    { stav: "platny", dokument },
    {
      zapis: (id, text, soubory) => {
        soubory.set(id, `${text} `);
        return { stav: "nejiste" };
      },
    },
  );
  const nepotvrzene = await vytvoritZalohuSpoluprace(nejasne.io, zdroje(["2026-12-05T18:00:00.000Z"], ["abc12345"]));
  overit(
    "neshodné zpětné čtení není úspěch",
    nepotvrzene.stav === "nepotvrzena" && nejasne.soubory.size === 1,
  );

  const obsazeno = pamet({ stav: "platny", dokument });
  const starsiId = sestavitIdZalohySpoluprace(new Date("2026-12-05T17:00:00.000Z"), "zzzz9999");
  if (!starsiId) throw new Error("Identifikátor starší zálohy nevznikl.");
  obsazeno.soubory.set(starsiId, ulozeny);
  const vedle = await vytvoritZalohuSpoluprace(
    obsazeno.io,
    zdroje(["2026-12-05T17:00:00.000Z", "2026-12-05T17:30:00.000Z"], ["zzzz9999", "nova1234"]),
  );
  overit(
    "obsazený identifikátor založí jiný soubor a starší obsah nechá",
    vedle.stav === "vytvorena" &&
      vedle.id !== starsiId &&
      obsazeno.soubory.get(starsiId) === ulozeny &&
      obsazeno.soubory.size === 2,
  );

  const idKeSmazani = vytvoreno.stav === "vytvorena" ? vytvoreno.id : "";
  const druhyId = druhy.stav === "vytvorena" ? druhy.id : "";
  const textDruhe = prvni.soubory.get(druhyId) ?? "";
  const zivyPredSmazanim = prvni.zivyText();
  const smazani = await smazatZalohuSpoluprace(prvni.io, idKeSmazani);
  overit(
    "smaže se jen vybraná záloha",
    smazani.stav === "smazano" &&
      smazani.id === idKeSmazani &&
      !prvni.soubory.has(idKeSmazani) &&
      prvni.soubory.get(druhyId) === textDruhe &&
      prvni.zivyText() === zivyPredSmazanim &&
      prvni.smazane().join(",") === idKeSmazani,
  );

  const neplatneId = await smazatZalohuSpoluprace(prvni.io, "../na-kole/spoluprace.json");
  const ciziStazeni = await stahnoutZalohuSpoluprace(prvni.io, "neplatne");
  overit(
    "neplatný identifikátor nic nesmaže ani nestáhne",
    neplatneId.stav === "neplatneId" &&
      prvni.smazane().length === 1 &&
      ciziStazeni.stav === "neplatneId" &&
      prvni.soubory.get(druhyId) === textDruhe,
  );

  const bezPotvrzeni = pamet({ stav: "platny", dokument });
  const idBezPotvrzeni = sestavitIdZalohySpoluprace(new Date("2026-12-05T16:00:00.000Z"), "potvrzen");
  if (!idBezPotvrzeni) throw new Error("Identifikátor pro nepotvrzené smazání nevznikl.");
  bezPotvrzeni.soubory.set(idBezPotvrzeni, ulozeny);
  bezPotvrzeni.io.smazatZalohu = async () => ({ stav: "smazano" });
  const zustava = await smazatZalohuSpoluprace(bezPotvrzeni.io, idBezPotvrzeni);
  overit(
    "smazání bez ověřené absence není úspěch a soubor v paměti zůstane",
    zustava.stav === "nepotvrzeno" && bezPotvrzeni.soubory.get(idBezPotvrzeni) === ulozeny,
  );

  const vypadekSeznamu = pamet({ stav: "platny", dokument }, { seznam: () => ({ stav: "nedostupne" }) });
  vypadekSeznamu.soubory.set(idBezPotvrzeni, ulozeny);
  const seznamChybi = await nacistSeznamZalohSpoluprace(vypadekSeznamu.io);
  overit(
    "chyba seznamu se nehlásí jako prázdný seznam",
    seznamChybi.stav === "nedostupne" && seznamChybi.hlaska === ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny,
  );

  const poskozena = pamet({ stav: "platny", dokument });
  const idPoskozene = sestavitIdZalohySpoluprace(new Date("2026-12-05T15:00:00.000Z"), "poskozen");
  if (!idPoskozene) throw new Error("Identifikátor poškozené zálohy nevznikl.");
  poskozena.soubory.set(idPoskozene, '{"verzeZalohy":1,"vytvoreno":"2026-12-05T15:00:00.000Z","dokument":{"verze":1}}');
  const stazeniPoskozene = await stahnoutZalohuSpoluprace(poskozena.io, idPoskozene);
  const rozbita = validovatSouborZalohySpoluprace("{");
  const ciziVerze = validovatSouborZalohySpoluprace(
    `{"verzeZalohy":2,"vytvoreno":"2026-12-05T15:00:00.000Z","dokument":${otisk}}`,
  );
  overit(
    "poškozená a nekompatibilní záloha se nestáhne",
    stazeniPoskozene.stav === "poskozena" &&
      rozbita.ok === false &&
      ciziVerze.ok === false &&
      ciziVerze.duvod === "nekompatibilniVerze",
  );

  const neprihlaseno = await vyhradneProSpravceSpoluprace(async () => false, async () => "nesmi");
  const vyjimkaPrihlaseni = await vyhradneProSpravceSpoluprace(
    async () => {
      throw new Error("relace");
    },
    async () => "nesmi",
  );
  const pusteno = await vyhradneProSpravceSpoluprace(async () => true, async () => "smí");
  overit(
    "nepřihlášený přístup operaci nespustí",
    typeof neprihlaseno !== "string" &&
      neprihlaseno.stav === "neprihlaseno" &&
      neprihlaseno.hlaska === ZALOHA_SPOLUPRACE_HLASKY.neprihlaseno &&
      typeof vyjimkaPrihlaseni !== "string" &&
      vyjimkaPrihlaseni.stav === "neprihlaseno" &&
      pusteno === "smí",
  );

  const idCesty = sestavitIdZalohySpoluprace(new Date("2026-12-05T18:00:00.000Z"), "abc12345");
  const cesta = idCesty ? cestaZalohySpoluprace(idCesty) : null;
  if (!idCesty || !cesta) throw new Error("Cesta zálohy nevznikla.");
  overit(
    "předpona je mimo živý dokument i zálohy zastávek",
    cesta === `${PREFIX_ZALOH_SPOLUPRACE}${idCesty}.json` &&
      cesta.startsWith(PREFIX_ZALOH_SPOLUPRACE) &&
      !cesta.startsWith(NA_KOLE_PREFIX_ZALOH) &&
      !`${NA_KOLE_PREFIX_ZALOH}${idCesty}.json`.startsWith(PREFIX_ZALOH_SPOLUPRACE) &&
      !(SPOLUPRACE_CESTA as string).startsWith(PREFIX_ZALOH_SPOLUPRACE) &&
      idZCestyZalohySpoluprace(`${NA_KOLE_PREFIX_ZALOH}${idCesty}.json`) === null &&
      idZCestyZalohySpoluprace(cesta) === idCesty,
  );

  const koren = fileURLToPath(new URL("..", import.meta.url));
  const slozka = textSlozky(join(koren, "src/lib/na-kole/zaloha-spoluprace"));
  const sit = readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8");
  const bezneCteni = sit.slice(sit.indexOf("nacistZalohu: async"), sit.indexOf("ulozitZalohu:"));
  const cteniSmazani = sit.slice(sit.indexOf("async function cistZalohuProPotvrzeniSmazani"));
  const stranka = readFileSync(join(koren, "src/app/na-kole/admin/sprava/zaloha/page.tsx"), "utf8");
  const komponenta = readFileSync(
    join(koren, "src/components/na-kole/admin/NaKoleSpolupraceZalohyPrehled.tsx"),
    "utf8",
  );
  const route = readFileSync(
    join(koren, "src/app/api/na-kole/zaloha/spoluprace/stahnout/route.ts"),
    "utf8",
  );
  const akce = readFileSync(join(koren, "src/app/na-kole/admin/sprava/zaloha/spoluprace-akce.ts"), "utf8");
  const sekce = NA_KOLE_ADMIN_SPRAVA_SEKCE.map((polozka) => polozka.id).join(",");
  const poradiZaloh = stranka.indexOf("<NaKoleZalohyPrehled");
  const poradiUceni = stranka.indexOf("<NaKoleUceniPrehled");
  const poradiSpoluprace = stranka.indexOf("<NaKoleSpolupraceZalohyPrehled");
  overit(
    "síť je soukromá, jen pro správce a živý dokument nezapisuje",
    sit.includes('access: "private"') &&
      !sit.includes('access: "public"') &&
      sit.includes("allowOverwrite: false") &&
      !sit.includes("allowOverwrite: true") &&
      sit.includes("jeNaKoleTestovaciBeh") &&
      sit.includes("jeAdminPrihlasen") &&
      sit.includes("vyhradneProSpravceSpoluprace") &&
      sit.includes("vytvoritBlobSpoluprace().nacist()") &&
      !sit.includes(".ulozit") &&
      !sit.includes("na-kole/dokument.json") &&
      !sit.includes("na-kole/uloziste") &&
      !sit.includes("console.") &&
      !slozka.includes("console.") &&
      !slozka.includes("brana/vzkaz") &&
      !slozka.includes("kontaktyUlozeny") &&
      !slozka.toLowerCase().includes("obnovit") &&
      bezneCteni.includes("vysledek === null || !vysledek.stream") &&
      bezneCteni.includes('return { stav: "nedostupne" }') &&
      cteniSmazani.includes("vyhodnotitTeloGetPriPotvrzeniSmazani") &&
      cteniSmazani.includes('if (telo === "chybi") return { stav: "chybi" };') &&
      route.includes("no-store") &&
      route.includes("attachment") &&
      !route.includes("put(") &&
      !route.includes("del(") &&
      !route.includes("console.") &&
      !route.includes("na-kole/spoluprace") &&
      !komponenta.includes("na-kole/spoluprace") &&
      !komponenta.includes("Obnovit") &&
      !komponenta.includes("telefon") &&
      !komponenta.includes("identifikator") &&
      !komponenta.includes("console.") &&
      komponenta.includes("Spolupráce") &&
      komponenta.includes("Vytvořit zálohu") &&
      komponenta.includes("Stáhnout") &&
      komponenta.includes("Smazat") &&
      komponenta.includes("Opravdu smazat") &&
      komponenta.includes("Ponechat") &&
      komponenta.includes("textCasuOperace") &&
      poradiZaloh >= 0 &&
      poradiZaloh < poradiUceni &&
      poradiUceni < poradiSpoluprace &&
      sekce === "pozornost,mista,vyber,upozorneni,zaloha,facebook" &&
      akce.includes("revalidatePath") &&
      !akce.includes("na-kole/dokument.json") &&
      !akce.includes("na-kole/spoluprace"),
  );

  console.log("Záloha spolupráce NA KOLE: vše prošlo.");
}

void hlavni().then(
  () => undefined,
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
