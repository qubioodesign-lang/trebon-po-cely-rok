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
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import { overitIdentifikator } from "../src/lib/na-kole/spoluprace/overeni";
import { SPOLUPRACE_CESTA, type SpolupraceDokument, type SpolupraceOdkaz } from "../src/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "../src/lib/na-kole/spoluprace/validace";
import { NA_KOLE_PREFIX_ZALOH, NA_KOLE_VERZE_ZALOHY, serializovatZalohu } from "../src/lib/na-kole/zaloha/obalka";
import { obnovitNaKoleZeSouboru, type ZalohaIo } from "../src/lib/na-kole/zaloha/operace";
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
  obnovitSpolupraciZeSouboru,
  obnovitSpolupraciZeZalohy,
  pripravitObnovuSpolupraceZeSouboru,
  pripravitObnovuZalohySpoluprace,
  smazatZalohuSpoluprace,
  stahnoutZalohuSpoluprace,
  vytvoritZalohuSpoluprace,
  type NacteniMistProObnovu,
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
  zapisuZiveho: () => number;
  smazane: () => readonly string[];
};

function pamet(
  zivy:
    | Exclude<NacteniZiveSpoluprace, { stav: "platny" }>
    | { stav: "platny"; dokument: SpolupraceDokument; etag?: string },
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
  let zapisuZiveho = 0;
  const zivyText = JSON.stringify(zivy);
  const io: ZalohaSpolupraceIo = {
    nacistZivy: async () => {
      cteniZiveho += 1;
      if (zivy.stav === "platny") {
        return { stav: "platny", dokument: JSON.parse(zivyText).dokument, etag: "etag-vytvoreni" };
      }
      return zivy;
    },
    nacistMista: async () => ({ stav: "neexistuje" }),
    ulozitZivy: async () => {
      zapisuZiveho += 1;
      return { stav: "selhalo" };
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
    zapisuZiveho: () => zapisuZiveho,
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

const CAS_STARY = "2026-11-01T10:00:00.000Z";
const CAS_NOVY = "2026-12-02T10:00:00.000Z";
const GENERACE_STARA = klic("a");
const GENERACE_NOVA = klic("e");
const ODKAZ_STARY = klic("b");
const ODKAZ_NOVY = klic("f");

function odkaz(
  identifikator: string,
  generace: string,
  stav: "platny" | "neplatny",
  vytvoreno: string,
  zruseno: string | null,
): SpolupraceOdkaz {
  return { identifikator, generace, stav, vytvoreno, zruseno };
}

function dokumentZe(zaznamy: readonly unknown[]): SpolupraceDokument {
  return dokumentNeboChyba({ verze: 1, zaznamy });
}

function textZalohy(dokument: SpolupraceDokument, vytvoreno = CAS_STARY): string {
  return serializovatZalohuSpoluprace({
    verzeZalohy: VERZE_ZALOHY_SPOLUPRACE,
    vytvoreno,
    dokument,
  });
}

function zaznamKontaktu(
  cas: string | undefined,
  telefon: string | null,
  poznamka: string | null,
  generace = GENERACE_STARA,
  odkazy: readonly SpolupraceOdkaz[] = [],
) {
  return {
    mistoId: "fiktivni-zastavka",
    generace,
    telefon,
    poznamka,
    overeniKontaktu: null,
    ...(cas ? { kontaktyUlozeny: cas } : {}),
    odkazy,
  };
}

type ZivyStav =
  | { stav: "platny"; dokument: SpolupraceDokument; etag: string }
  | { stav: "neexistuje" }
  | { stav: "neplatny" }
  | { stav: "nedostupne" };

function pametZiva(start: ZivyStav, mistaStart: NacteniMistProObnovu) {
  let zivy = JSON.parse(JSON.stringify(start)) as ZivyStav;
  let mista = JSON.parse(JSON.stringify(mistaStart)) as NacteniMistProObnovu;
  let zapisy = 0;
  let otrava: SpolupraceDokument | null = null;
  const soubory = new Map<string, string>();
  const io: ZalohaSpolupraceIo = {
    nacistZivy: async () => {
      if (zivy.stav !== "platny") return zivy;
      return { stav: "platny", dokument: JSON.parse(JSON.stringify(zivy.dokument)) as SpolupraceDokument, etag: zivy.etag };
    },
    nacistMista: async () => JSON.parse(JSON.stringify(mista)) as NacteniMistProObnovu,
    ulozitZivy: async (dokument, etag) => {
      zapisy += 1;
      if (zivy.stav !== "platny" || zivy.etag !== etag) return { stav: "konflikt" };
      const ulozeny = otrava ?? dokument;
      zivy = { stav: "platny", dokument: JSON.parse(JSON.stringify(ulozeny)) as SpolupraceDokument, etag: "po-zapisu" };
      return { stav: "ulozeno", etag: "po-zapisu" };
    },
    nacistZalohu: async (id) => {
      const text = soubory.get(id);
      return text === undefined ? { stav: "chybi" } : { stav: "nacteno", text };
    },
    ulozitZalohu: async (id, text) => {
      if (soubory.has(id)) return { stav: "obsazeno" };
      soubory.set(id, text);
      return { stav: "ulozeno" };
    },
    seznamId: async () => ({ stav: "nacteno", id: [...soubory.keys()] }),
    smazatZalohu: async (id) => {
      if (!soubory.has(id)) return { stav: "chybi" };
      soubory.delete(id);
      return { stav: "smazano" };
    },
  };
  return {
    io,
    soubory,
    zapisy: () => zapisy,
    dokument: () => (zivy.stav === "platny" ? JSON.stringify(zivy.dokument) : zivy.stav),
    nastavitEtag: (etag: string) => {
      if (zivy.stav === "platny") zivy.etag = etag;
    },
    nastavitMista: (dalsi: NacteniMistProObnovu) => {
      mista = JSON.parse(JSON.stringify(dalsi)) as NacteniMistProObnovu;
    },
    otrava: (dokument: SpolupraceDokument) => {
      otrava = dokument;
    },
  };
}

function mistaZastavky(etag = "etag-mista"): NacteniMistProObnovu {
  return { stav: "platny", id: ["fiktivni-zastavka"], etag };
}

function vetyJsouBezUdaju(vety: readonly string[]): boolean {
  const text = vety.join(" ");
  return !text.includes("+420") && !text.includes("777000") && !/[0-9a-f]{64}/.test(text);
}

async function dokoncit(
  store: ReturnType<typeof pametZiva>,
  vstup: { druh: "online"; id: string } | { druh: "soubor"; text: string },
) {
  const priprava =
    vstup.druh === "online"
      ? await pripravitObnovuZalohySpoluprace(store.io, vstup.id)
      : await pripravitObnovuSpolupraceZeSouboru(store.io, vstup.text);
  if (priprava.stav !== "pripraveno") return { priprava, obnova: null };
  const zadost = {
    potvrzeni: true as const,
    ocekavanaZnacka: priprava.znacka,
    ocekavanaZnackaMist: priprava.znackaMist,
    otisk: priprava.otisk,
  };
  const obnova =
    vstup.druh === "online"
      ? await obnovitSpolupraciZeZalohy(
          store.io,
          { ...zadost, id: vstup.id },
          zdroje(["2026-12-05T20:00:00.000Z"], ["ccc33333"]),
        )
      : await obnovitSpolupraciZeSouboru(
          store.io,
          { ...zadost, text: vstup.text },
          zdroje(["2026-12-05T20:00:00.000Z"], ["ccc33333"]),
        );
  return { priprava, obnova };
}

function prazdneMisto(id: string): NaKoleDokument {
  const zavreno: NaKoleStavDne = { stav: "zavreno" };
  const tyden = Object.fromEntries(NA_KOLE_DNY.map((den) => [den, zavreno]));
  return dokumentMista({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [
      {
        id,
        nazev: "Fiktivní zastávka",
        mistopis: null,
        odkazMapy: null,
        verejne: true,
        vyber: { zarazeno: false },
        kategorieNarocnosti: 1,
        zdroje: [],
        poznamka: null,
        kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
        bezny: { platnost: { typ: "neomezena" }, tyden },
        sezony: [],
        vyjimky: [],
      },
    ],
  });
}

function dokumentMista(vstup: unknown): NaKoleDokument {
  const vysledek = validovatNaKoleDokument(vstup);
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => `${chyba.cesta}: ${chyba.zprava}`).join(" | "));
  }
  return vysledek.dokument;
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
      prvni.soubory.size === 1 &&
      prvni.zapisuZiveho() === 0,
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

  const pripravaShodna = await pripravitObnovuZalohySpoluprace(prvni.io, druhyId);
  const obnovaShodna =
    pripravaShodna.stav === "pripraveno"
      ? await obnovitSpolupraciZeZalohy(
          prvni.io,
          {
            id: druhyId,
            potvrzeni: true,
            ocekavanaZnacka: pripravaShodna.znacka,
            ocekavanaZnackaMist: pripravaShodna.znackaMist,
            otisk: pripravaShodna.otisk,
          },
          zdroje(["2026-12-05T20:00:00.000Z"], ["ccc33333"]),
        )
      : null;
  const souborShodny = await dokoncit(pametZiva({ stav: "platny", dokument, etag: "etag-vytvoreni" }, { stav: "neexistuje" }), {
    druh: "soubor",
    text: ulozeny,
  });
  overit(
    "shodná online záloha i soubor nic nepřepíšou",
    pripravaShodna.stav === "pripraveno" &&
      vetyJsouBezUdaju(pripravaShodna.prehled.vety) &&
      obnovaShodna?.stav === "bezeZmeny" &&
      prvni.zapisuZiveho() === 0 &&
      prvni.soubory.size === 1 &&
      souborShodny.obnova?.stav === "bezeZmeny" &&
      souborShodny.priprava.stav === "pripraveno",
  );

  const zivyStary = dokumentZe([zaznamKontaktu(CAS_STARY, "+420777000111", "stará poznámka")]);
  const zalohaNova = dokumentZe([zaznamKontaktu(CAS_NOVY, "+420777000222", "nová poznámka")]);
  const textNovy = textZalohy(zalohaNova);
  const onlineKontakt = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  const idOnline = sestavitIdZalohySpoluprace(new Date(CAS_STARY), "abc12345");
  if (!idOnline) throw new Error("Id online zálohy nevzniklo.");
  onlineKontakt.soubory.set(idOnline, textNovy);
  const souborKontakt = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  const vysledekOnline = await dokoncit(onlineKontakt, { druh: "online", id: idOnline });
  const vysledekSouboru = await dokoncit(souborKontakt, { druh: "soubor", text: textNovy });
  const bezpecnostSouboru = [...souborKontakt.soubory.values()][0] ?? "";
  overit(
    "online obnova a obnova ze souboru dopadnou stejně a soubor se neukládá jako další záloha",
    vysledekOnline.priprava.stav === "pripraveno" &&
      vysledekSouboru.priprava.stav === "pripraveno" &&
      vetyJsouBezUdaju(vysledekOnline.priprava.prehled.vety) &&
      JSON.stringify(vysledekOnline.priprava.prehled) === JSON.stringify(vysledekSouboru.priprava.prehled) &&
      vysledekOnline.obnova?.stav === "obnoveno" &&
      vysledekSouboru.obnova?.stav === "obnoveno" &&
      onlineKontakt.dokument() === souborKontakt.dokument() &&
      onlineKontakt.dokument().includes("+420777000222") &&
      onlineKontakt.zapisy() === 1 &&
      souborKontakt.soubory.size === 1 &&
      !souborKontakt.soubory.has(idOnline) &&
      bezpecnostSouboru !== textNovy &&
      bezpecnostSouboru.includes("+420777000111") &&
      !bezpecnostSouboru.includes("+420777000222"),
  );

  const vymazany = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([zaznamKontaktu(CAS_NOVY, null, null)]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const starsiKontakt = await dokoncit(vymazany, {
    druh: "soubor",
    text: textZalohy(dokumentZe([zaznamKontaktu(CAS_STARY, "+420777000222", "stará poznámka")])),
  });
  overit(
    "novější úmyslně vymazaný kontakt se ze starší zálohy nevrátí",
    starsiKontakt.obnova?.stav === "bezeZmeny" &&
      vymazany.zapisy() === 0 &&
      vymazany.dokument().includes(`"telefon":null`) &&
      !vymazany.dokument().includes("+420777000222"),
  );

  const bezCasu = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([zaznamKontaktu(undefined, "+420777000111", "živá poznámka")]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const neporovnatelny = await dokoncit(bezCasu, {
    druh: "soubor",
    text: textZalohy(dokumentZe([zaznamKontaktu(CAS_NOVY, "+420777000222", "cizí poznámka")])),
  });
  overit(
    "chybějící čas kontaktu nedovolí přepsat živý údaj",
    neporovnatelny.obnova?.stav === "bezeZmeny" &&
      bezCasu.zapisy() === 0 &&
      bezCasu.dokument().includes("+420777000111") &&
      !bezCasu.dokument().includes("+420777000222"),
  );

  const novyVymaz = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([zaznamKontaktu(CAS_STARY, "+420777000111", "stará poznámka")]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const prevzatyVymaz = await dokoncit(novyVymaz, {
    druh: "soubor",
    text: textZalohy(dokumentZe([zaznamKontaktu(CAS_NOVY, null, null)])),
  });
  overit(
    "prokazatelně novější vymazání se obnoví",
    prevzatyVymaz.obnova?.stav === "obnoveno" &&
      novyVymaz.zapisy() === 1 &&
      novyVymaz.dokument().includes(`"telefon":null`) &&
      novyVymaz.dokument().includes(CAS_NOVY) &&
      !novyVymaz.dokument().includes("+420777000111"),
  );

  const jinaGenerace = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([
        zaznamKontaktu(CAS_NOVY, null, null, GENERACE_NOVA, [
          odkaz(ODKAZ_STARY, GENERACE_STARA, "neplatny", CAS_STARY, CAS_NOVY),
        ]),
      ]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const staryProvozovatel = await dokoncit(jinaGenerace, {
    druh: "soubor",
    text: textZalohy(
      dokumentZe([
        zaznamKontaktu(CAS_STARY, "+420777000222", "bývalý provozovatel", GENERACE_STARA, [
          odkaz(ODKAZ_STARY, GENERACE_STARA, "platny", CAS_STARY, null),
        ]),
      ]),
    ),
  });
  overit(
    "jiná generace nepřebírá kontakt ani nevrátí starý odkaz mezi platné",
    staryProvozovatel.obnova?.stav === "bezeZmeny" &&
      jinaGenerace.zapisy() === 0 &&
      jinaGenerace.dokument().includes(GENERACE_NOVA) &&
      !jinaGenerace.dokument().includes("+420777000222") &&
      overitIdentifikator(JSON.parse(jinaGenerace.dokument()) as SpolupraceDokument, ODKAZ_STARY, () => true).stav ===
        "neplatny",
  );

  const novyPlatny = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([
        zaznamKontaktu(CAS_NOVY, null, null, GENERACE_NOVA, [
          odkaz(ODKAZ_NOVY, GENERACE_NOVA, "platny", CAS_NOVY, null),
        ]),
      ]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const starsiPlatny = await dokoncit(novyPlatny, {
    druh: "soubor",
    text: textZalohy(
      dokumentZe([
        zaznamKontaktu(CAS_STARY, null, null, GENERACE_NOVA, [
          odkaz(ODKAZ_NOVY, GENERACE_NOVA, "platny", CAS_STARY, null),
        ]),
      ]),
    ),
  });
  overit(
    "novější platný odkaz zůstane platný",
    starsiPlatny.obnova?.stav === "bezeZmeny" &&
      overitIdentifikator(JSON.parse(novyPlatny.dokument()) as SpolupraceDokument, ODKAZ_NOVY, () => true).stav ===
        "platny",
  );

  const zivyPlatny = pametZiva(
    {
      stav: "platny",
      dokument: dokumentZe([
        zaznamKontaktu(CAS_NOVY, null, null, GENERACE_NOVA, [
          odkaz(ODKAZ_NOVY, GENERACE_NOVA, "platny", CAS_NOVY, null),
        ]),
      ]),
      etag: "zivy-1",
    },
    mistaZastavky(),
  );
  const zneplatneni = await dokoncit(zivyPlatny, {
    druh: "soubor",
    text: textZalohy(
      dokumentZe([
        zaznamKontaktu(CAS_STARY, null, null, GENERACE_NOVA, [
          odkaz(ODKAZ_NOVY, GENERACE_NOVA, "neplatny", CAS_STARY, CAS_NOVY),
        ]),
      ]),
    ),
  });
  overit(
    "zneplatnění ze zálohy má přednost před živým platným odkazem",
    zneplatneni.obnova?.stav === "obnoveno" &&
      overitIdentifikator(JSON.parse(zivyPlatny.dokument()) as SpolupraceDokument, ODKAZ_NOVY, () => true).stav ===
        "neplatny",
  );

  const bezZaznamu = pametZiva(
    { stav: "platny", dokument: dokumentZe([]), etag: "zivy-1" },
    mistaZastavky(),
  );
  const nezalozeny = await dokoncit(bezZaznamu, {
    druh: "soubor",
    text: textZalohy(
      dokumentZe([
        zaznamKontaktu(CAS_NOVY, "+420777000222", "bez živé generace", GENERACE_STARA, [
          odkaz(ODKAZ_STARY, GENERACE_STARA, "platny", CAS_STARY, null),
        ]),
      ]),
    ),
  });
  overit(
    "chybějící živý záznam se nezaloží a jeho odkaz se nezapne",
    nezalozeny.obnova?.stav === "bezeZmeny" &&
      bezZaznamu.zapisy() === 0 &&
      bezZaznamu.dokument() === JSON.stringify(dokumentZe([])) &&
      overitIdentifikator(dokumentZe([]), ODKAZ_STARY, () => true).stav === "neplatny",
  );

  const chybejiciDokument = pametZiva({ stav: "neexistuje" }, mistaZastavky());
  const obnovaBezDokumentu = await dokoncit(chybejiciDokument, { druh: "soubor", text: textNovy });
  overit(
    "chybějící dokument spolupráce běžná obnova nezapíše",
    obnovaBezDokumentu.priprava.stav === "zivyDokumentChybi" &&
      obnovaBezDokumentu.obnova === null &&
      chybejiciDokument.zapisy() === 0 &&
      chybejiciDokument.soubory.size === 0,
  );

  const poskozeny = pametZiva({ stav: "neplatny" }, mistaZastavky());
  const obnovaPoskozena = await dokoncit(poskozeny, { druh: "soubor", text: textNovy });
  const nedostupnyZivy = pametZiva({ stav: "nedostupne" }, mistaZastavky());
  const obnovaNedostupna = await dokoncit(nedostupnyZivy, { druh: "soubor", text: textNovy });
  const haziZivy = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  haziZivy.io.nacistZivy = async () => {
    throw new Error("výpadek");
  };
  const obnovaVyjimky = await pripravitObnovuSpolupraceZeSouboru(haziZivy.io, textNovy);
  const mistaMimo = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, { stav: "nedostupne" });
  const obnovaMist = await dokoncit(mistaMimo, { druh: "soubor", text: textNovy });
  const mistaPoskozena = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, { stav: "neplatny" });
  const obnovaPoskozenychMist = await dokoncit(mistaPoskozena, { druh: "soubor", text: textNovy });
  overit(
    "poškození a nedostupnost živých dat obnovu zastaví bez zápisu",
    obnovaPoskozena.priprava.stav === "zivyDokumentNeplatny" &&
      poskozeny.zapisy() === 0 &&
      obnovaNedostupna.priprava.stav === "zivyDokumentNedostupny" &&
      nedostupnyZivy.zapisy() === 0 &&
      obnovaVyjimky.stav === "zivyDokumentNedostupny" &&
      haziZivy.zapisy() === 0 &&
      obnovaMist.priprava.stav === "mistaNedostupna" &&
      mistaMimo.zapisy() === 0 &&
      obnovaPoskozenychMist.priprava.stav === "mistaNeplatna" &&
      mistaPoskozena.zapisy() === 0 &&
      mistaPoskozena.soubory.size === 0,
  );

  const bezZastavky = pametZiva(
    { stav: "platny", dokument: zivyStary, etag: "zivy-1" },
    { stav: "neexistuje" },
  );
  const kontaktBezZastavky = await dokoncit(bezZastavky, { druh: "soubor", text: textNovy });
  overit(
    "potvrzeně chybějící zastávky nedovolí obnovit kontakt",
    kontaktBezZastavky.obnova?.stav === "bezeZmeny" &&
      bezZastavky.zapisy() === 0 &&
      bezZastavky.dokument().includes("+420777000111"),
  );

  const soubeh = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  const pripravaSoubehu = await pripravitObnovuSpolupraceZeSouboru(soubeh.io, textNovy);
  soubeh.nastavitEtag("etag-po-soubehu");
  const obnovaSoubehu =
    pripravaSoubehu.stav === "pripraveno"
      ? await obnovitSpolupraciZeSouboru(
          soubeh.io,
          {
            text: textNovy,
            potvrzeni: true,
            ocekavanaZnacka: pripravaSoubehu.znacka,
            ocekavanaZnackaMist: pripravaSoubehu.znackaMist,
            otisk: pripravaSoubehu.otisk,
          },
          zdroje(["2026-12-05T20:00:00.000Z"], ["ccc33333"]),
        )
      : null;
  overit(
    "souběžná změna od přehledu obnovu zastaví bez zápisu",
    pripravaSoubehu.stav === "pripraveno" &&
      obnovaSoubehu?.stav === "konflikt" &&
      soubeh.zapisy() === 0 &&
      soubeh.soubory.size === 0 &&
      soubeh.dokument().includes("+420777000111"),
  );

  const bezPotvrzeniObnovy = await obnovitSpolupraciZeSouboru(
    pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky()).io,
    {
      text: textNovy,
      potvrzeni: false,
      ocekavanaZnacka: "zivy-1",
      ocekavanaZnackaMist: "etag-mista",
      otisk: textNovy,
    },
    zdroje(["2026-12-05T20:00:00.000Z"], ["ccc33333"]),
  );
  overit(
    "obnova bez potvrzení nic nezapíše",
    bezPotvrzeniObnovy.stav === "vyzadujePotvrzeni",
  );

  const selhaniPojistky = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  selhaniPojistky.io.ulozitZalohu = async () => ({ stav: "selhalo" });
  const obnovaBezPojistky = await dokoncit(selhaniPojistky, { druh: "soubor", text: textNovy });
  overit(
    "neověřená bezpečnostní záloha zápis zastaví",
    obnovaBezPojistky.obnova?.stav === "bezpecnostniZalohaSelhala" &&
      selhaniPojistky.zapisy() === 0 &&
      selhaniPojistky.dokument().includes("+420777000111"),
  );

  const neshodaCteni = pametZiva({ stav: "platny", dokument: zivyStary, etag: "zivy-1" }, mistaZastavky());
  neshodaCteni.otrava(dokumentZe([]));
  const obnovaNeshody = await dokoncit(neshodaCteni, { druh: "soubor", text: textNovy });
  overit(
    "neshoda po zápisu není úspěch",
    obnovaNeshody.obnova?.stav === "neshoda" && !neshodaCteni.dokument().includes("+420777000222"),
  );

  const prazdnaMista = dokumentMista({ verze: NA_KOLE_VERZE_DOKUMENTU, mista: [] });
  const zastavka = prazdneMisto("fiktivni-zastavka");
  const spolupracePred = dokumentZe([
    zaznamKontaktu(CAS_NOVY, null, null, GENERACE_NOVA, [
      odkaz(ODKAZ_STARY, GENERACE_STARA, "neplatny", CAS_STARY, CAS_NOVY),
    ]),
  ]);
  const otiskSpoluprace = JSON.stringify(spolupracePred);
  const mistaIo = (() => {
    const soubory = new Map<string, string>();
    let aktualni = JSON.parse(JSON.stringify(prazdnaMista)) as NaKoleDokument;
    let etag = "misto-etag";
    const io: ZalohaIo = {
      nacistZivy: async () => ({
        stav: "platny",
        dokument: JSON.parse(JSON.stringify(aktualni)) as NaKoleDokument,
        etag,
      }),
      ulozitZivy: async (dalsi, znacka) => {
        if (znacka !== etag) return { stav: "konflikt" };
        aktualni = JSON.parse(JSON.stringify(dalsi)) as NaKoleDokument;
        etag = "misto-po";
        return { stav: "ulozeno", etag };
      },
      nacistZalohu: async (id) => {
        const text = soubory.get(id);
        return text === undefined ? { stav: "chybi" } : { stav: "nacteno", text };
      },
      ulozitZalohu: async (id, text) => {
        if (soubory.has(id)) return { stav: "obsazeno" };
        soubory.set(id, text);
        return { stav: "ulozeno" };
      },
      seznamId: async () => ({ stav: "nacteno", id: [...soubory.keys()] }),
      smazatZalohu: async (id) => {
        soubory.delete(id);
        return { stav: "smazano" };
      },
    };
    return { io, aktualni: () => aktualni };
  })();
  const textMist = serializovatZalohu({
    verzeZalohy: NA_KOLE_VERZE_ZALOHY,
    vytvoreno: "2026-10-01T10:00:00.000Z",
    dokument: zastavka,
  });
  const obnovaMistZeSouboru = await obnovitNaKoleZeSouboru(
    mistaIo.io,
    { text: textMist, potvrzeni: true, ocekavanaZnacka: "misto-etag", otisk: textMist },
    { cas: () => new Date("2026-12-05T21:00:00.000Z"), nahoda: () => "ddd44444" },
  );
  const poObnoveMist = JSON.stringify(spolupracePred);
  overit(
    "obnova starší zálohy zastávek spolupráci nezmění a staré oprávnění neoživí",
    obnovaMistZeSouboru.stav === "obnoveno" &&
      mistaIo.aktualni().mista.some((misto) => misto.id === "fiktivni-zastavka") &&
      poObnoveMist === otiskSpoluprace &&
      !JSON.stringify(mistaIo.aktualni()).includes("kontaktyUlozeny") &&
      !JSON.stringify(mistaIo.aktualni()).includes("+420777000") &&
      overitIdentifikator(spolupracePred, ODKAZ_STARY, (id) => id === "fiktivni-zastavka").stav === "neplatny" &&
      spolupracePred.zaznamy[0]?.generace === GENERACE_NOVA &&
      spolupracePred.zaznamy[0]?.telefon === null,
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
    "síť je soukromá, jen pro správce a živý zápis jde jen obnovou",
    sit.includes('access: "private"') &&
      !sit.includes('access: "public"') &&
      sit.includes("allowOverwrite: false") &&
      !sit.includes("allowOverwrite: true") &&
      sit.includes("jeNaKoleTestovaciBeh") &&
      sit.includes('prostrediNaKole() !== "produkce"') &&
      sit.includes("volbySoukromehoUlozisteNaKole()") &&
      sit.includes("jeAdminPrihlasen") &&
      sit.includes("vyhradneProSpravceSpoluprace") &&
      sit.includes("vytvoritBlobSpolupraceProSpravu().nacist()") &&
      sit.includes("vytvoritBlobSpolupraceProSpravu().ulozit") &&
      sit.includes("nacistDokumentMistProSpravu") &&
      !sit.includes("vytvoritBlobSpoluprace()") &&
      !sit.includes("nacistUlozenyNaKoleDokument") &&
      !sit.includes(", {}") &&
      !sit.includes("BLOB_READ_WRITE_TOKEN") &&
      !sit.includes('access: "public"') &&
      bezneCteni.indexOf("volbySoukromychZaloh()") >= 0 &&
      bezneCteni.indexOf("volbySoukromychZaloh()") < bezneCteni.indexOf("get(") &&
      !sit.includes("ulozitNaKolePrikaz") &&
      !sit.includes("vytvoritBlobUlozisteNaKole") &&
      !sit.includes("na-kole/dokument.json") &&
      !sit.includes("console.") &&
      !slozka.includes("console.") &&
      !slozka.includes("brana/vzkaz") &&
      !readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/obnova.ts"), "utf8").includes(
        'stav: "platny"',
      ) &&
      slozka.includes("sloucitSpolupraciProObnovu") &&
      !textSlozky(join(koren, "src/lib/na-kole/zaloha")).includes("na-kole/spoluprace") &&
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
      komponenta.includes("Obnovit ze souboru") &&
      komponenta.includes("Opravdu obnovit") &&
      komponenta.split("Obnovit").length >= 3 &&
      !komponenta.includes("telefon") &&
      !komponenta.includes("identifikator") &&
      !komponenta.includes("window.confirm") &&
      !komponenta.includes("nk-chyba") &&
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
