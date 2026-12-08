/**
 * Ověření ukládání NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-uloziste
 * Síť nevolá a soubor blob.ts nenačítá.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import { NA_KOLE_CESTA_DOKUMENTU } from "../src/lib/na-kole/uloziste/cesta";
import { nacistSoukromyDokumentMist, type VolbyCteniMist } from "../src/lib/na-kole/uloziste/cteni-mist";
import { NA_KOLE_CESTA_HISTORIE, parsovatNaKoleHistorii } from "../src/lib/na-kole/historie/archiv";
import { pripojitZaznamHistorie } from "../src/lib/na-kole/historie/smycka";
import {
  NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
  NA_KOLE_PRODUKCNI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  uplatnitPojistkuVolby,
  volbySoukromehoUlozisteNaKole,
} from "../src/lib/na-kole/pojistka-blob";
import { nahodnyKlic } from "../src/lib/na-kole/spoluprace/nahoda";
import type { SpolupraceIo } from "../src/lib/na-kole/spoluprace/smycka";
import { SPOLUPRACE_CESTA, type SpolupraceDokument } from "../src/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "../src/lib/na-kole/spoluprace/validace";
import {
  odstranitMistoAZneplatnitOdkazy,
  ulozitKontaktMista,
  vytvoritIdentifikatorMista,
  zalozitMistoSNovymZivotem,
  zneplatnitUlozenyIdentifikator,
} from "../src/lib/na-kole/spoluprace/zivot-mista";
import {
  NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY,
  NA_KOLE_HLASKA_VEREJNY_NEPLATNY,
  vysledekVerejnehoCteni,
} from "../src/lib/na-kole/vyhodnoceni";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "../src/lib/na-kole/uloziste/klasifikace";
import {
  prikazNahraditMisto,
  prikazOdebratMisto,
  prikazZalozitDokument,
  prikazZalozitMisto,
  prikazZmenitVyber,
  type NaKolePrikaz,
} from "../src/lib/na-kole/uloziste/prikazy";
import {
  NA_KOLE_MAX_POKUSU_ZAPISU,
  nacistNaKoleDokument,
  provestNaKolePrikaz,
  type NaKoleUlozisteIo,
} from "../src/lib/na-kole/uloziste/smycka";
import { NA_KOLE_HLASKY } from "../src/lib/na-kole/uloziste/vysledky";
import { spustitZkouskuUlozeniNaKole } from "../src/lib/na-kole/uloziste/zkouska";
const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

const zavreno: NaKoleStavDne = { stav: "zavreno" };

function overit(nazev: string, podminka: boolean, detail = ""): void {
  if (!podminka) {
    throw new Error(detail ? `${nazev}: ${detail}` : nazev);
  }
  console.log(`OK  ${nazev}`);
}

function otevreno(od: string, konec: string): NaKoleStavDne {
  return { stav: "otevreno", intervaly: [{ od, do: konec }] };
}

function sestavitMisto(
  id: string,
  nazev: string,
  sobota: NaKoleStavDne = zavreno,
  nedele: NaKoleStavDne = zavreno,
): unknown {
  const tyden = Object.fromEntries(
    NA_KOLE_DNY.map((den) => [
      den,
      den === "sobota" ? sobota : den === "nedele" ? nedele : zavreno,
    ]),
  );
  return {
    id,
    nazev,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 1,
    zdroje: [],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden },
    sezony: [],
    vyjimky: [],
  };
}

function kanonMisto(vstup: unknown): NaKoleMisto {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [vstup],
  });
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => `${chyba.cesta}: ${chyba.zprava}`).join(" | "));
  }
  const misto = vysledek.dokument.mista[0];
  if (!misto) throw new Error("Validace nevrátila místo.");
  return misto;
}

function dokumentZ(mista: readonly NaKoleMisto[]): NaKoleDokument {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista,
  });
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => chyba.zprava).join(" | "));
  }
  return vysledek.dokument;
}

function spustit(io: NaKoleUlozisteIo, prikaz: NaKolePrikaz) {
  return provestNaKolePrikaz(io, prikaz, klasifikace);
}

function pamet(pocatek: NaKoleDokument | null = null) {
  let dokument = pocatek ? dokumentZ(pocatek.mista) : null;
  let etagCislo = dokument ? 1 : 0;
  let zapisu = 0;
  const etagy: Array<string | null> = [];
  const io: NaKoleUlozisteIo = {
    async nacist() {
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      etagy.push(etag);
      if (etag === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      dokument = dokumentZ(novy.mista);
      etagCislo += 1;
      return { etag: String(etagCislo) };
    },
  };
  return {
    io,
    zapisu: () => zapisu,
    dokument: () => dokument,
    etagy: () => etagy,
  };
}

function cestySouboru(adresar: string): string[] {
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (polozka.isDirectory()) nalezene.push(...cestySouboru(cesta));
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) nalezene.push(cesta);
  }
  return nalezene;
}

function textSlozky(adresar: string, pominout: (cesta: string) => boolean = () => false): string {
  let text = "";
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (pominout(cesta)) continue;
    if (polozka.isDirectory()) {
      text += textSlozky(cesta, pominout);
    } else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) {
      text += readFileSync(cesta, "utf8");
    }
  }
  return text;
}

class NenalezenoDokumentu extends Error {
  constructor() {
    super("nenalezeno");
    this.name = "NenalezenoDokumentu";
  }
}

const KLICE_CTENI = [
  "VERCEL_ENV",
  "VERCEL_GIT_COMMIT_REF",
  "VERCEL_OIDC_TOKEN",
  "NA_KOLE_PROD_STORE_ID",
  "NA_KOLE_PROD_READ_WRITE_TOKEN",
  "NA_KOLE_FACEBOOK_PROD_STORE_ID",
  "NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN",
  "NA_KOLE_FACEBOOK_TEST_STORE_ID",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
] as const;

const KLIC_POZADAVKU = Symbol.for("@vercel/request-context");
const KULTURNI_TOKEN = "vercel_blob_rw_8l4CDeJsxUEt11AJ_pouzeProTest";
const KULTURNI_ID = "8l4CDeJsxUEt11AJ";

function tokenUloziste(id: string): string {
  return `vercel_blob_rw_${id}_pouzeProTest`;
}

function proudJson(hodnota: string): ReadableStream<Uint8Array> {
  const telo = new Response(hodnota).body;
  if (!telo) throw new Error("Chybí proud odpovědi.");
  return telo;
}

type ZaznamCteni = {
  operace: "head" | "get";
  cesta: string;
  volby: VolbyCteniMist & { useCache?: false };
};

async function overitVerejneCteniDokumentu(hajenka: NaKoleMisto, rybnik: NaKoleMisto): Promise<void> {
  const puvodni = new Map<string, string | undefined>();
  for (const klic of KLICE_CTENI) puvodni.set(klic, process.env[klic]);
  const svet = globalThis as typeof globalThis & { [KLIC_POZADAVKU]?: unknown };
  const puvodniKontext = svet[KLIC_POZADAVKU];
  delete svet[KLIC_POZADAVKU];

  const smazat = () => {
    for (const klic of KLICE_CTENI) delete process.env[klic];
  };
  const jeNenalezeno = (error: unknown) => error instanceof NenalezenoDokumentu;

  const cist = async (
    headVysledek: () => Promise<never | { etag: string }>,
    getVysledek?: () => Promise<{ stream: ReadableStream<Uint8Array> } | null>,
  ) => {
    const zaznamy: ZaznamCteni[] = [];
    const cteni = await nacistSoukromyDokumentMist({
      volby: volbySoukromehoUlozisteNaKole,
      jeNenalezeno,
      async head(cesta, volby) {
        zaznamy.push({ operace: "head", cesta, volby: { ...volby } });
        return headVysledek();
      },
      async get(cesta, volby) {
        zaznamy.push({ operace: "get", cesta, volby: { ...volby } });
        if (!getVysledek) throw new Error("get se neměl volat");
        return getVysledek();
      },
    });
    return { cteni, zaznamy };
  };

  try {
    smazat();
    const blob = readFileSync(join(fileURLToPath(new URL(".", import.meta.url)), "../src/lib/na-kole/uloziste/blob.ts"), "utf8");
    const cteniMist = readFileSync(join(fileURLToPath(new URL(".", import.meta.url)), "../src/lib/na-kole/uloziste/cteni-mist.ts"), "utf8");
    const verejny = readFileSync(join(fileURLToPath(new URL(".", import.meta.url)), "../src/lib/na-kole/verejny-zdroj.ts"), "utf8");
    const zapis = blob.slice(
      blob.indexOf("async function ulozitDoTestovacihoUloziste"),
      blob.indexOf("export function vytvoritBlobUlozisteNaKole"),
    );
    const sprava = blob.slice(
      blob.indexOf("async function nacistZTestovacihoUloziste"),
      blob.indexOf("async function ulozitDoTestovacihoUloziste"),
    );
    const verejneCteni = blob.slice(blob.indexOf("export async function nacistDokumentMistProVerejneCteni"));
    overit(
      "zápis dokumentu míst zůstává za testovací branou",
      zapis.indexOf("vyzadovatTestovaciBeh()") >= 0 &&
        zapis.indexOf("put(") > zapis.indexOf("vyzadovatTestovaciBeh()") &&
        sprava.includes("vyzadovatTestovaciBeh()") &&
        blob.includes("nacist: nacistZTestovacihoUloziste") &&
        !verejneCteni.includes("put(") &&
        verejneCteni.includes("volbySoukromehoUlozisteNaKole") &&
        verejneCteni.includes("head(") &&
        verejneCteni.includes("get(") &&
        !cteniMist.includes("put(") &&
        !cteniMist.includes("del(") &&
        !cteniMist.includes("list(") &&
        !cteniMist.includes("BLOB_READ_WRITE_TOKEN") &&
        verejny.includes("nacistDokumentMistProVerejneCteni") &&
        verejny.includes("vysledekVerejnehoCteni") &&
        verejny.includes("misto.interniLokalita"),
    );

    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const nahled = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    const nahledVolby = nahled.zaznamy[0]?.volby;
    const poPojistce = uplatnitPojistkuVolby(nahledVolby) as {
      token?: string;
      storeId?: string;
      oidcToken?: string;
      access?: string;
    };
    overit(
      "náhled čte testovací úložiště a produkční token ignoruje",
      nahled.cteni.stav === "neexistuje" &&
        nahled.zaznamy.length === 1 &&
        nahled.zaznamy[0]?.cesta === NA_KOLE_CESTA_DOKUMENTU &&
        nahledVolby?.access === "private" &&
        nahledVolby.token === undefined &&
        nahledVolby.storeId === undefined &&
        poPojistce.storeId === NA_KOLE_TESTOVACI_ULOZISTE &&
        poPojistce.oidcToken === "oidc-pro-test" &&
        poPojistce.token === undefined &&
        !JSON.stringify(nahledVolby).includes(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !JSON.stringify(nahledVolby).includes(KULTURNI_ID),
    );

    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const prazdne = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    const produkcniVolby = prazdne.zaznamy[0]?.volby;
    const poProdukci = uplatnitPojistkuVolby(produkcniVolby) as {
      token?: string;
      storeId?: string;
      oidcToken?: string;
      access?: string;
    };
    overit(
      "prázdná produkce je neexistující dokument a nejde kulturním tokenem",
      prazdne.cteni.stav === "neexistuje" &&
        prazdne.zaznamy.length === 1 &&
        prazdne.zaznamy[0]?.cesta === NA_KOLE_CESTA_DOKUMENTU &&
        produkcniVolby?.access === "private" &&
        produkcniVolby.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        produkcniVolby.token === tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        poProdukci.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        poProdukci.token === tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        poProdukci.oidcToken === undefined &&
        !JSON.stringify(produkcniVolby).includes(KULTURNI_ID) &&
        !JSON.stringify(poProdukci).includes(KULTURNI_ID),
    );

    const ciziChyba = await cist(() => Promise.reject(new Error("BlobNotFoundError")));
    overit(
      "cizí chyba přístupu není neexistující dokument",
      ciziChyba.cteni.stav === "nedostupne" && ciziChyba.zaznamy.length === 1,
    );
    const zobrazeniChyby = vysledekVerejnehoCteni("nedostupne", null);
    overit(
      "nedostupné úložiště veřejně neukáže prázdný seznam",
      zobrazeniChyby.stav === "chyba" && zobrazeniChyby.hlaska === NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY,
    );

    const bezTokenu = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    const bezTokenuZnovu = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    overit(
      "chybějící produkční token síť nezavolá",
      bezTokenu.cteni.stav === "neexistuje" && bezTokenuZnovu.cteni.stav === "nedostupne" && bezTokenuZnovu.zaznamy.length === 0,
    );

    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE);
    const prohozeny = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    overit(
      "prohozený facebookový token síť nezavolá",
      prohozeny.cteni.stav === "nedostupne" && prohozeny.zaznamy.length === 0,
    );

    smazat();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = "jina-vetev";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    const jinaVetev = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    overit(
      "jiná preview větev produkční dokument neotevře",
      jinaVetev.cteni.stav === "nedostupne" && jinaVetev.zaznamy.length === 0,
    );

    smazat();
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    const mimo = await cist(() => Promise.reject(new NenalezenoDokumentu()));
    overit(
      "běh mimo Vercel produkční dokument neotevře",
      mimo.cteni.stav === "nedostupne" && mimo.zaznamy.length === 0,
    );

    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    const verejneMisto = dokumentZ([{ ...hajenka, interniLokalita: "Fiktivní hráz" }]).mista[0];
    const skryteMisto = dokumentZ([{ ...rybnik, verejne: false, interniLokalita: "Tajná cesta" }]).mista[0];
    if (!verejneMisto || !skryteMisto) throw new Error("Dokument míst nevznikl.");
    const dokument = dokumentZ([verejneMisto, skryteMisto]);
    const nacteny = await cist(
      () => Promise.resolve({ etag: "etag-fiktivni" }),
      () => Promise.resolve({ stream: proudJson(JSON.stringify(dokument)) }),
    );
    const getVolby = nacteny.zaznamy.find((zaznam) => zaznam.operace === "get")?.volby;
    overit(
      "platný neprázdný dokument se načte jen čtením",
      nacteny.cteni.stav === "platny" &&
        nacteny.cteni.etag === "etag-fiktivni" &&
        nacteny.cteni.dokument.mista.length === 2 &&
        nacteny.zaznamy.length === 2 &&
        nacteny.zaznamy.every((zaznam) => zaznam.cesta === NA_KOLE_CESTA_DOKUMENTU) &&
        getVolby?.useCache === false &&
        getVolby.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        getVolby.token === tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !JSON.stringify(getVolby).includes(KULTURNI_ID),
    );
    if (nacteny.cteni.stav !== "platny") throw new Error("Čtení nevrátilo platný dokument.");
    const pohled = vysledekVerejnehoCteni("platny", nacteny.cteni.dokument);
    const lokality = new Map<string, string | null>();
    for (const misto of nacteny.cteni.dokument.mista) {
      if (misto.verejne) lokality.set(misto.id, misto.interniLokalita);
    }
    const verejne = pohled.stav === "mista" ? pohled.mista : [];
    overit(
      "platný dokument se předá veřejnému zobrazení",
      pohled.stav === "mista" &&
        verejne.length === 1 &&
        verejne[0]?.id === hajenka.id &&
        verejne[0]?.nazev === "Fiktivní hájenka" &&
        !("interniLokalita" in verejne[0]) &&
        !("poznamka" in verejne[0]) &&
        !("zdroje" in verejne[0]) &&
        lokality.get(hajenka.id) === "Fiktivní hráz" &&
        !lokality.has(rybnik.id) &&
        !JSON.stringify(verejne).includes("Tajná cesta") &&
        !JSON.stringify(verejne).includes("Fiktivní rybník"),
    );

    const neplatny = await cist(
      () => Promise.resolve({ etag: "etag-neplatny" }),
      () => Promise.resolve({ stream: proudJson("{") }),
    );
    const pohledNeplatny = vysledekVerejnehoCteni("neplatny", null);
    overit(
      "neplatný dokument není prázdný seznam",
      neplatny.cteni.stav === "neplatny" &&
        neplatny.cteni.etag === "etag-neplatny" &&
        pohledNeplatny.stav === "chyba" &&
        pohledNeplatny.hlaska === NA_KOLE_HLASKA_VEREJNY_NEPLATNY,
    );

    const zmizel = await cist(
      () => Promise.resolve({ etag: "etag-byl" }),
      () => Promise.reject(new NenalezenoDokumentu()),
    );
    overit(
      "zmizení mezi head a get není důkaz prázdného dokumentu",
      zmizel.cteni.stav === "nedostupne" && zmizel.zaznamy.length === 2,
    );

    const bezZnacky = await cist(() => Promise.resolve({ etag: "  " }));
    overit(
      "prázdná značka verze není neexistující dokument",
      bezZnacky.cteni.stav === "nedostupne" && bezZnacky.zaznamy.length === 1,
    );

    const prazdnyPohled = vysledekVerejnehoCteni("neexistuje", null);
    overit(
      "prokázaná neexistence veřejně ukáže prázdný seznam",
      prazdnyPohled.stav === "mista" && prazdnyPohled.mista.length === 0,
    );
  } finally {
    for (const [klic, hodnota] of puvodni) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
    if (puvodniKontext === undefined) delete svet[KLIC_POZADAVKU];
    else svet[KLIC_POZADAVKU] = puvodniKontext;
  }
}

function uplnyUspesh(vysledek: { stav: string; historie?: string }): boolean {
  return vysledek.stav === "ulozeno" && vysledek.historie === "zapsana";
}

function vytvoritPametSpravy() {
  const soubory = new Map<string, { text: string; etag: string }>();
  const poradi: string[] = [];
  const uloziste: string[] = [];
  let dalsi = 1;
  let kulturni = false;
  const jednou = new Set<string>();
  const konflikt = new Set<string>();
  const pristup = new Set<string>();

  function uplatnit(): void {
    const po = uplatnitPojistkuVolby(volbySoukromehoUlozisteNaKole()) as {
      token?: string;
      storeId?: string;
    };
    const znacka = `${po.storeId ?? ""} ${po.token ?? ""}`.toLowerCase();
    if (znacka.includes(KULTURNI_ID.toLowerCase())) kulturni = true;
    uloziste.push(po.storeId ?? "");
  }

  return {
    poradi,
    uloziste,
    kulturni: () => kulturni,
    pocet: (cesta: string) => poradi.filter((zapis) => zapis === cesta).length,
    text: (cesta: string) => soubory.get(cesta)?.text ?? null,
    vlozit: (cesta: string, text: string) => {
      soubory.set(cesta, { text, etag: "seed" });
    },
    selhatDalsi: (cesta: string) => {
      jednou.add(cesta);
    },
    nastavitKonflikt: (cesta: string) => {
      konflikt.add(cesta);
    },
    nastavitPristup: (cesta: string) => {
      pristup.add(cesta);
    },
    cist(cesta: string) {
      uplatnit();
      if (pristup.has(cesta)) return { stav: "nedostupne" as const };
      const soubor = soubory.get(cesta);
      if (!soubor) return { stav: "neexistuje" as const };
      if (soubor.text === "{") return { stav: "neplatny" as const, etag: soubor.etag };
      return { stav: "platny" as const, text: soubor.text, etag: soubor.etag };
    },
    ulozit(cesta: string, text: string, etag: string | null): { etag: string } {
      uplatnit();
      if (konflikt.has(cesta)) throw new BlobPreconditionFailedError();
      if (jednou.has(cesta)) {
        jednou.delete(cesta);
        throw new Error("zapis selhal");
      }
      const soucasny = soubory.get(cesta);
      if (etag === null) {
        if (soucasny) throw new Error("The blob already exists");
      } else if (!soucasny || soucasny.etag !== etag) {
        throw new BlobPreconditionFailedError();
      }
      const novy = `e${dalsi}`;
      dalsi += 1;
      soubory.set(cesta, { text, etag: novy });
      poradi.push(cesta);
      return { etag: novy };
    },
  };
}

function ioSpravy(pamet: ReturnType<typeof vytvoritPametSpravy>) {
  const mista: NaKoleUlozisteIo = {
    async nacist() {
      try {
        const cteni = pamet.cist(NA_KOLE_CESTA_DOKUMENTU);
        if (cteni.stav === "neexistuje" || cteni.stav === "nedostupne") return cteni;
        if (cteni.stav === "neplatny") return { stav: "neplatny", etag: cteni.etag };
        let parsed: unknown;
        try {
          parsed = JSON.parse(cteni.text) as unknown;
        } catch {
          return { stav: "neplatny", etag: cteni.etag };
        }
        const validace = validovatNaKoleDokument(parsed);
        if (!validace.ok) return { stav: "neplatny", etag: cteni.etag };
        return { stav: "platny", dokument: validace.dokument, etag: cteni.etag };
      } catch {
        return { stav: "nedostupne" };
      }
    },
    async ulozit(dokument, etag) {
      return pamet.ulozit(NA_KOLE_CESTA_DOKUMENTU, JSON.stringify(dokument), etag);
    },
  };
  const spoluprace: SpolupraceIo = {
    async nacist() {
      try {
        const cteni = pamet.cist(SPOLUPRACE_CESTA);
        if (cteni.stav === "neexistuje" || cteni.stav === "nedostupne") return cteni;
        if (cteni.stav === "neplatny") return { stav: "neplatny", etag: cteni.etag };
        let parsed: unknown;
        try {
          parsed = JSON.parse(cteni.text) as unknown;
        } catch {
          return { stav: "neplatny", etag: cteni.etag };
        }
        const validace = validovatSpolupraci(parsed);
        if (!validace.ok) return { stav: "neplatny", etag: cteni.etag };
        return { stav: "platny", dokument: validace.dokument, etag: cteni.etag };
      } catch {
        return { stav: "nedostupne" };
      }
    },
    async ulozit(dokument, etag) {
      return pamet.ulozit(SPOLUPRACE_CESTA, JSON.stringify(dokument), etag);
    },
  };
  const historie = {
    async nacist() {
      try {
        const cteni = pamet.cist(NA_KOLE_CESTA_HISTORIE);
        if (cteni.stav === "neexistuje" || cteni.stav === "nedostupne") return { stav: cteni.stav };
        if (cteni.stav === "neplatny") return { stav: "neplatny" as const };
        const archiv = parsovatNaKoleHistorii(JSON.parse(cteni.text) as unknown);
        if (!archiv) return { stav: "neplatny" as const };
        return {
          stav: "platny" as const,
          archiv,
          etag: cteni.etag,
          velikostBajtu: cteni.text.length,
        };
      } catch {
        return { stav: "nedostupne" as const };
      }
    },
    async ulozit(archiv: unknown, etag: string | null) {
      pamet.ulozit(NA_KOLE_CESTA_HISTORIE, JSON.stringify(archiv), etag);
    },
    jeKonflikt: (error: unknown) =>
      error instanceof BlobPreconditionFailedError ||
      (error instanceof Error && error.message.toLowerCase().includes("already exists")),
  };
  return { mista, spoluprace, historie };
}

function mistoZTextu(text: string): NaKoleMisto {
  const validace = validovatNaKoleDokument(JSON.parse(text) as unknown);
  if (!validace.ok || !validace.dokument.mista[0]) throw new Error("uložené místo nejde přečíst");
  return validace.dokument.mista[0];
}

function spolupraceZTextu(text: string): SpolupraceDokument {
  const validace = validovatSpolupraci(JSON.parse(text) as unknown);
  if (!validace.ok) throw new Error("uložená spolupráce nejde přečíst");
  return validace.dokument;
}

async function overitSpravuZivota(misto: NaKoleMisto): Promise<void> {
  const puvodni = new Map<string, string | undefined>();
  for (const klic of KLICE_CTENI) puvodni.set(klic, process.env[klic]);
  const svet = globalThis as typeof globalThis & { [KLIC_POZADAVKU]?: unknown };
  const puvodniKontext = svet[KLIC_POZADAVKU];
  delete svet[KLIC_POZADAVKU];
  const smazat = () => {
    for (const klic of KLICE_CTENI) delete process.env[klic];
  };
  const produkce = () => {
    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
  };
  const cas = () => "2026-12-07T12:00:00.000Z";
  const zdroje = (klic: string) => ({
    generace: () => klic,
    ted: cas,
  });

  try {
    const koren = fileURLToPath(new URL("..", import.meta.url));
    const sitKontaktu = readFileSync(join(koren, "src/lib/na-kole/spoluprace/sit.ts"), "utf8");
    const zaloha = readFileSync(join(koren, "src/lib/na-kole/zaloha/sit.ts"), "utf8");
    const zalohaSpoluprace = readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8");
    const vzkazy = readFileSync(join(koren, "src/lib/na-kole/vzkazy/sit.ts"), "utf8");
    const upozorneni = readFileSync(join(koren, "src/lib/na-kole/upozorneni/blob.ts"), "utf8");
    const analytika = readFileSync(join(koren, "src/lib/na-kole/analytika/blob.ts"), "utf8");
    const podkladyOdkazu = sitKontaktu.slice(
      sitKontaktu.indexOf("export async function nacistPodkladyOdkazu"),
      sitKontaktu.indexOf("export async function nacistSpolupraciProSpravu"),
    );
    overit(
      "veřejné ověření, vzkazy, upozornění, analytika a zálohy zůstávají zavřené",
      sitKontaktu.includes("jeNaKoleTestovaciBeh") &&
        sitKontaktu.includes("jenProSpravce") &&
        sitKontaktu.includes("ulozitKontaktProSpravu") &&
        sitKontaktu.includes("vytvoritIdentifikatorProSpravu") &&
        podkladyOdkazu.includes("vytvoritBlobSpolupraceProSpravu()") &&
        podkladyOdkazu.includes("nacistDokumentMistProVerejneCteni()") &&
        !podkladyOdkazu.includes("vytvoritBlobSpoluprace()") &&
        !podkladyOdkazu.includes("nacistUlozenyNaKoleDokument") &&
        !podkladyOdkazu.includes("ulozit") &&
        !podkladyOdkazu.includes("NA_KOLE_PROD_") &&
        !sitKontaktu.includes("volbySoukromehoUlozisteNaKole") &&
        !sitKontaktu.includes("volbyVerejnehoUlozisteFacebookNaKole") &&
        !sitKontaktu.includes("BLOB_READ_WRITE_TOKEN") &&
        zaloha.includes("jeNaKoleTestovaciBeh") &&
        zaloha.includes("nacistDokumentMistProSpravu") &&
        zaloha.includes("vytvoritBlobUlozisteNaKoleProSpravu") &&
        !zaloha.includes("nacistUlozenyNaKoleDokument") &&
        !zaloha.includes("vytvoritBlobUlozisteNaKole()") &&
        !zaloha.includes("ulozitNaKolePrikazProSpravu") &&
        zalohaSpoluprace.includes("vytvoritBlobSpolupraceProSpravu().nacist()") &&
        zalohaSpoluprace.includes("vytvoritBlobSpolupraceProSpravu().ulozit") &&
        !zalohaSpoluprace.includes("vytvoritBlobSpoluprace()") &&
        !vzkazy.includes("zaznamenatNaKoleHistoriiProSpravu") &&
        !upozorneni
          .slice(0, upozorneni.indexOf("/** Správa podle společných voleb. */"))
          .includes("volbySoukromehoUlozisteNaKole()") &&
        analytika.includes("return volbySoukromehoUlozisteNaKole()") &&
        analytika.includes("jeNaKoleTestovaciBeh()") &&
        analytika.includes('access: "private"') &&
        !analytika.includes("BLOB_READ_WRITE_TOKEN") &&
        !analytika.includes("NA_KOLE_PROD_") &&
        !analytika.includes("data/brana-analytika") &&
        !analytika.includes("volbyVerejnehoUlozisteFacebookNaKole") &&
        !analytika.includes('access: "public"') &&
        !analytika.includes("del("),
    );

    produkce();
    const nahledPamet = vytvoritPametSpravy();
    smazat();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const nahledIo = ioSpravy(nahledPamet);
    const nahledZalozeni = await zalozitMistoSNovymZivotem(
      nahledIo.mista,
      nahledIo.spoluprace,
      misto,
      {
        ...zdroje(nahodnyKlic()),
        historie: {
          async zaznamenat(zaznam) {
            return pripojitZaznamHistorie(nahledIo.historie, zaznam);
          },
        },
      },
    );
    const idNahleduZapisu = nahledPamet.uloziste;
    const zapisyJenTestovaci = idNahleduZapisu.every((id) => id === NA_KOLE_TESTOVACI_ULOZISTE);
    const zapisyBezProdukce = !idNahleduZapisu.some((id) => id === NA_KOLE_PRODUKCNI_ULOZISTE);
    overit(
      "náhled zapíše jen testovací úložiště",
      nahledZalozeni.stav === "ulozeno" &&
        idNahleduZapisu.length > 0 &&
        zapisyJenTestovaci &&
        zapisyBezProdukce &&
        !nahledPamet.kulturni(),
    );

    produkce();
    const prazdna = vytvoritPametSpravy();
    const prazdneIo = ioSpravy(prazdna);
    const prvni = await zalozitMistoSNovymZivotem(prazdneIo.mista, prazdneIo.spoluprace, misto, {
      ...zdroje(nahodnyKlic()),
      historie: {
        async zaznamenat(zaznam) {
          return pripojitZaznamHistorie(prazdneIo.historie, zaznam);
        },
      },
    });
    const zivot = spolupraceZTextu(prazdna.text(SPOLUPRACE_CESTA) ?? "");
    const archiv = parsovatNaKoleHistorii(JSON.parse(prazdna.text(NA_KOLE_CESTA_HISTORIE) ?? "") as unknown);
    overit(
      "první místo nad prázdným úložištěm zapíše tři dokumenty ve správném pořadí",
      prvni.stav === "ulozeno" &&
        prvni.historie === "zapsana" &&
        prazdna.poradi.join(">") ===
          [SPOLUPRACE_CESTA, NA_KOLE_CESTA_DOKUMENTU, NA_KOLE_CESTA_HISTORIE].join(">") &&
        zivot.zaznamy.length === 1 &&
        zivot.zaznamy[0]?.telefon === null &&
        zivot.zaznamy[0]?.odkazy.length === 0 &&
        archiv?.zaznamy.length === 1 &&
        prazdna.uloziste.every((id) => id === NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !prazdna.kulturni(),
    );
    const predPrepisem = prazdna.text(NA_KOLE_CESTA_DOKUMENTU);
    const zapisuPredPrepisem = prazdna.pocet(NA_KOLE_CESTA_DOKUMENTU);
    let odmitnutyPrepis = false;
    try {
      await prazdneIo.mista.ulozit(dokumentZ([misto]), null);
    } catch (error) {
      odmitnutyPrepis = error instanceof Error && error.message.toLowerCase().includes("already exists");
    }
    overit(
      "první založení existující dokument nepřepíše",
      odmitnutyPrepis &&
        prazdna.text(NA_KOLE_CESTA_DOKUMENTU) === predPrepisem &&
        prazdna.pocet(NA_KOLE_CESTA_DOKUMENTU) === zapisuPredPrepisem,
    );

    const ulozene = mistoZTextu(prazdna.text(NA_KOLE_CESTA_DOKUMENTU) ?? "");
    const upravene = kanonMisto({
      ...ulozene,
      bezny: {
        ...ulozene.bezny,
        tyden: { ...ulozene.bezny.tyden, sobota: otevreno("10:00", "16:00") },
      },
    });
    const spolupracePredUpravou = prazdna.pocet(SPOLUPRACE_CESTA);
    const uprava = await provestNaKolePrikaz(
      prazdneIo.mista,
      prikazNahraditMisto(ulozene.id, ulozene, upravene),
      klasifikace,
      {
        async zaznamenat(zaznam) {
          return pripojitZaznamHistorie(prazdneIo.historie, zaznam);
        },
      },
    );
    const poUprave = mistoZTextu(prazdna.text(NA_KOLE_CESTA_DOKUMENTU) ?? "");
    overit(
      "úprava místa a provozu spolupráci nezapisuje",
      uprava.stav === "ulozeno" &&
        uprava.historie === "zapsana" &&
        poUprave.bezny.tyden.sobota.stav === "otevreno" &&
        prazdna.pocet(SPOLUPRACE_CESTA) === spolupracePredUpravou,
    );
    const vyber = await provestNaKolePrikaz(
      prazdneIo.mista,
      prikazZmenitVyber(poUprave.id, "zaradit"),
      klasifikace,
      {
        async zaznamenat(zaznam) {
          return pripojitZaznamHistorie(prazdneIo.historie, zaznam);
        },
      },
    );
    const poVyberu = mistoZTextu(prazdna.text(NA_KOLE_CESTA_DOKUMENTU) ?? "");
    overit(
      "změna Výběru spolupráci nezapisuje",
      vyber.stav === "ulozeno" &&
        vyber.historie === "zapsana" &&
        poVyberu.vyber.zarazeno === true &&
        prazdna.pocet(SPOLUPRACE_CESTA) === spolupracePredUpravou,
    );
    const odstraneni = await odstranitMistoAZneplatnitOdkazy(
      prazdneIo.mista,
      prazdneIo.spoluprace,
      poVyberu,
      {
        ted: cas,
        historie: {
          async zaznamenat(zaznam) {
            return pripojitZaznamHistorie(prazdneIo.historie, zaznam);
          },
        },
      },
    );
    const poOdstraneni = validovatNaKoleDokument(JSON.parse(prazdna.text(NA_KOLE_CESTA_DOKUMENTU) ?? "") as unknown);
    const archivPoOdstraneni = parsovatNaKoleHistorii(
      JSON.parse(prazdna.text(NA_KOLE_CESTA_HISTORIE) ?? "") as unknown,
    );
    overit(
      "odstranění místa smaže místo a připíše historii",
      odstraneni.stav === "ulozeno" &&
        odstraneni.historie === "zapsana" &&
        poOdstraneni.ok &&
        poOdstraneni.dokument.mista.length === 0 &&
        archivPoOdstraneni?.zaznamy.some((zaznam) => zaznam.typ === "odstraneni") === true,
    );

    const soubeh = vytvoritPametSpravy();
    const soubehIo = ioSpravy(soubeh);
    await zalozitMistoSNovymZivotem(soubehIo.mista, soubehIo.spoluprace, misto, {
      ...zdroje(nahodnyKlic()),
      historie: { async zaznamenat() { return "zapsano"; } },
    });
    const predKonfliktem = soubeh.text(NA_KOLE_CESTA_DOKUMENTU);
    soubeh.nastavitKonflikt(NA_KOLE_CESTA_DOKUMENTU);
    const konfliktni = await provestNaKolePrikaz(
      soubehIo.mista,
      prikazNahraditMisto(misto.id, mistoZTextu(predKonfliktem ?? ""), kanonMisto({ ...misto, nazev: "Jiný název" })),
      klasifikace,
      { async zaznamenat() { return "zapsano"; } },
    );
    overit(
      "konflikt souběžného zápisu ponechá původní místo",
      konfliktni.stav === "konflikt" && soubeh.text(NA_KOLE_CESTA_DOKUMENTU) === predKonfliktem,
    );

    const bezSpoluprace = vytvoritPametSpravy();
    const bezSpolupraceIo = ioSpravy(bezSpoluprace);
    bezSpoluprace.selhatDalsi(SPOLUPRACE_CESTA);
    const spolupraceSelhala = await zalozitMistoSNovymZivotem(
      bezSpolupraceIo.mista,
      bezSpolupraceIo.spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    overit(
      "selhání zápisu spolupráce místo nezaloží",
      spolupraceSelhala.stav !== "ulozeno" &&
        !uplnyUspesh(spolupraceSelhala) &&
        bezSpoluprace.text(NA_KOLE_CESTA_DOKUMENTU) === null &&
        bezSpoluprace.text(SPOLUPRACE_CESTA) === null,
    );

    const g1 = nahodnyKlic();
    const g2 = nahodnyKlic();
    const poZivote = vytvoritPametSpravy();
    const poZivoteIo = ioSpravy(poZivote);
    poZivote.selhatDalsi(NA_KOLE_CESTA_DOKUMENTU);
    const mistoSelhalo = await zalozitMistoSNovymZivotem(
      poZivoteIo.mista,
      poZivoteIo.spoluprace,
      misto,
      zdroje(g1),
    );
    const zivotBezMista = spolupraceZTextu(poZivote.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "selhání zápisu místa po životě místo nepotvrdí",
      mistoSelhalo.stav !== "ulozeno" &&
        !uplnyUspesh(mistoSelhalo) &&
        poZivote.text(NA_KOLE_CESTA_DOKUMENTU) === null &&
        zivotBezMista.zaznamy.length === 1 &&
        zivotBezMista.zaznamy[0]?.generace === g1,
    );
    const opakovani = await zalozitMistoSNovymZivotem(
      poZivoteIo.mista,
      poZivoteIo.spoluprace,
      misto,
      {
        ...zdroje(g2),
        historie: { async zaznamenat() { return "zapsano"; } },
      },
    );
    const poOpakovani = spolupraceZTextu(poZivote.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "opakovaný pokus život neduplikuje",
      opakovani.stav === "ulozeno" &&
        poOpakovani.zaznamy.length === 1 &&
        poOpakovani.zaznamy[0]?.generace === g2 &&
        mistoZTextu(poZivote.text(NA_KOLE_CESTA_DOKUMENTU) ?? "").id === misto.id,
    );

    const bezHistorie = vytvoritPametSpravy();
    const bezHistorieIo = ioSpravy(bezHistorie);
    const historieSelhala = await zalozitMistoSNovymZivotem(
      bezHistorieIo.mista,
      bezHistorieIo.spoluprace,
      misto,
      {
        ...zdroje(nahodnyKlic()),
        historie: { async zaznamenat() { return "selhalo"; } },
      },
    );
    overit(
      "selhání historie po uložení místa není úplný úspěch",
      historieSelhala.stav === "ulozeno" &&
        historieSelhala.historie === "selhala" &&
        !uplnyUspesh(historieSelhala) &&
        bezHistorie.text(NA_KOLE_CESTA_DOKUMENTU) !== null &&
        bezHistorie.text(NA_KOLE_CESTA_HISTORIE) === null,
    );

    const odkaz = nahodnyKlic();
    const generaceOdkazu = nahodnyKlic();
    const seOdkazem = vytvoritPametSpravy();
    const seOdkazemIo = ioSpravy(seOdkazem);
    seOdkazem.vlozit(NA_KOLE_CESTA_DOKUMENTU, JSON.stringify(dokumentZ([misto])));
    const dokumentOdkazu = validovatSpolupraci({
      verze: 1,
      zaznamy: [
        {
          mistoId: misto.id,
          generace: generaceOdkazu,
          telefon: null,
          poznamka: null,
          overeniKontaktu: null,
          odkazy: [
            {
              identifikator: odkaz,
              generace: generaceOdkazu,
              stav: "platny",
              vytvoreno: "2026-12-07T12:00:00.000Z",
              zruseno: null,
            },
          ],
        },
      ],
    });
    if (!dokumentOdkazu.ok) throw new Error("odkaz nelze sestavit");
    seOdkazem.vlozit(SPOLUPRACE_CESTA, JSON.stringify(dokumentOdkazu.dokument));
    seOdkazem.selhatDalsi(SPOLUPRACE_CESTA);
    const odkazSelhal = await odstranitMistoAZneplatnitOdkazy(
      seOdkazemIo.mista,
      seOdkazemIo.spoluprace,
      misto,
      { ted: cas },
    );
    const odkazZustal = spolupraceZTextu(seOdkazem.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "selhání zneplatnění odkazů místo ponechá",
      odkazSelhal.stav !== "ulozeno" &&
        !uplnyUspesh(odkazSelhal) &&
        seOdkazem.text(NA_KOLE_CESTA_DOKUMENTU) !== null &&
        odkazZustal.zaznamy[0]?.odkazy[0]?.stav === "platny",
    );

    const sKontaktem = vytvoritPametSpravy();
    const sKontaktemIo = ioSpravy(sKontaktem);
    sKontaktem.vlozit(NA_KOLE_CESTA_DOKUMENTU, JSON.stringify(dokumentZ([misto])));
    const dokumentKontaktu = validovatSpolupraci({
      verze: 1,
      zaznamy: [
        {
          mistoId: misto.id,
          generace: nahodnyKlic(),
          telefon: "777111222",
          poznamka: null,
          overeniKontaktu: null,
          odkazy: [],
        },
      ],
    });
    if (!dokumentKontaktu.ok) throw new Error("kontakt nelze sestavit");
    sKontaktem.vlozit(SPOLUPRACE_CESTA, JSON.stringify(dokumentKontaktu.dokument));
    sKontaktem.selhatDalsi(SPOLUPRACE_CESTA);
    const vymazSelhal = await odstranitMistoAZneplatnitOdkazy(
      sKontaktemIo.mista,
      sKontaktemIo.spoluprace,
      misto,
      { ted: cas, historie: { async zaznamenat() { return "zapsano"; } } },
    );
    const kontaktZustal = spolupraceZTextu(sKontaktem.text(SPOLUPRACE_CESTA) ?? "");
    const mistaPoVymazu = validovatNaKoleDokument(
      JSON.parse(sKontaktem.text(NA_KOLE_CESTA_DOKUMENTU) ?? "") as unknown,
    );
    overit(
      "selhání výmazu kontaktu po odstranění není úplný úspěch",
      vymazSelhal.stav === "nepotvrzeno" &&
        !uplnyUspesh(vymazSelhal) &&
        mistaPoVymazu.ok &&
        mistaPoVymazu.dokument.mista.length === 0 &&
        kontaktZustal.zaznamy[0]?.telefon === "777111222",
    );

    const neplatny = vytvoritPametSpravy();
    const neplatnyIo = ioSpravy(neplatny);
    neplatny.vlozit(NA_KOLE_CESTA_DOKUMENTU, "{");
    const neplatneMisto = await zalozitMistoSNovymZivotem(
      neplatnyIo.mista,
      neplatnyIo.spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    overit(
      "neplatný dokument míst se nenahrazuje prázdným",
      neplatneMisto.stav === "neplatnyDokument" &&
        neplatny.text(NA_KOLE_CESTA_DOKUMENTU) === "{" &&
        neplatny.pocet(NA_KOLE_CESTA_DOKUMENTU) === 0 &&
        neplatny.text(SPOLUPRACE_CESTA) === null,
    );

    const nedostupne = vytvoritPametSpravy();
    const nedostupneIo = ioSpravy(nedostupne);
    nedostupne.nastavitPristup(NA_KOLE_CESTA_DOKUMENTU);
    const cteniPristupu = await nedostupneIo.mista.nacist();
    const pristupSelhal = await zalozitMistoSNovymZivotem(
      nedostupneIo.mista,
      nedostupneIo.spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    overit(
      "chyba přístupu není neexistující dokument",
      cteniPristupu.stav === "nedostupne" &&
        pristupSelhal.stav === "nedostupne" &&
        nedostupne.pocet(NA_KOLE_CESTA_DOKUMENTU) === 0,
    );

    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    const bezTokenu = vytvoritPametSpravy();
    const bezTokenuIo = ioSpravy(bezTokenu);
    const chybiToken = await zalozitMistoSNovymZivotem(
      bezTokenuIo.mista,
      bezTokenuIo.spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE);
    const cizyTokenPamet = vytvoritPametSpravy();
    const ciziToken = await zalozitMistoSNovymZivotem(
      ioSpravy(cizyTokenPamet).mista,
      ioSpravy(cizyTokenPamet).spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    const kulturniPamet = vytvoritPametSpravy();
    const kulturniToken = await zalozitMistoSNovymZivotem(
      ioSpravy(kulturniPamet).mista,
      ioSpravy(kulturniPamet).spoluprace,
      misto,
      zdroje(nahodnyKlic()),
    );
    overit(
      "chybějící nebo cizí token nic nezapíše",
      chybiToken.stav === "nedostupne" &&
        ciziToken.stav === "nedostupne" &&
        kulturniToken.stav === "nedostupne" &&
        bezTokenu.poradi.length === 0 &&
        cizyTokenPamet.poradi.length === 0 &&
        kulturniPamet.poradi.length === 0 &&
        !bezTokenu.kulturni() &&
        !kulturniPamet.kulturni(),
    );

    produkce();
    const kontakty = vytvoritPametSpravy();
    const kontaktyIo = ioSpravy(kontakty);
    const generaceZivota = nahodnyKlic();
    const mistoSZivotem = await zalozitMistoSNovymZivotem(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto,
      {
        ...zdroje(generaceZivota),
        historie: { async zaznamenat() { return "zapsano"; } },
      },
    );
    const telefon = "777111222";
    const poznamka = "Fiktivní poznámka";
    const overeni = "2026-12-01";
    const ulozenyKontakt = await ulozitKontaktMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { telefon, poznamka, overeniKontaktu: overeni },
      { generace: () => nahodnyKlic() },
    );
    const poKontaktu = spolupraceZTextu(kontakty.text(SPOLUPRACE_CESTA) ?? "");
    const zapisuKontaktu = kontakty.pocet(SPOLUPRACE_CESTA);
    overit(
      "kontakt zůstane na generaci života a v produkčním úložišti",
      mistoSZivotem.stav === "ulozeno" &&
        ulozenyKontakt.stav === "ulozeno" &&
        poKontaktu.zaznamy.length === 1 &&
        poKontaktu.zaznamy[0]?.generace === generaceZivota &&
        poKontaktu.zaznamy[0]?.telefon === telefon &&
        poKontaktu.zaznamy[0]?.poznamka === poznamka &&
        kontakty.uloziste.every((id) => id === NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !kontakty.kulturni(),
    );
    const stejnyKontakt = await ulozitKontaktMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { telefon, poznamka, overeniKontaktu: overeni },
      { generace: () => nahodnyKlic() },
    );
    overit(
      "stejný kontakt se znovu nezapíše",
      stejnyKontakt.stav === "ulozeno" &&
        "bezeZmeny" in stejnyKontakt &&
        stejnyKontakt.bezeZmeny &&
        kontakty.pocet(SPOLUPRACE_CESTA) === zapisuKontaktu,
    );
    const novyTelefon = "777111333";
    const zmenenyKontakt = await ulozitKontaktMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { telefon: novyTelefon, poznamka, overeniKontaktu: overeni },
      { generace: () => nahodnyKlic() },
    );
    const poZmeneKontaktu = spolupraceZTextu(kontakty.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "změna kontaktu ponechá generaci",
      zmenenyKontakt.stav === "ulozeno" &&
        poZmeneKontaktu.zaznamy.length === 1 &&
        poZmeneKontaktu.zaznamy[0]?.generace === generaceZivota &&
        poZmeneKontaktu.zaznamy[0]?.telefon === novyTelefon,
    );
    const prvniOdkaz = nahodnyKlic();
    const druhyOdkaz = nahodnyKlic();
    const prvniIdentifikator = await vytvoritIdentifikatorMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { generace: () => nahodnyKlic(), identifikator: () => prvniOdkaz, ted: cas },
    );
    const druhyIdentifikator = await vytvoritIdentifikatorMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { generace: () => nahodnyKlic(), identifikator: () => druhyOdkaz, ted: cas },
    );
    const poOdkazech = spolupraceZTextu(kontakty.text(SPOLUPRACE_CESTA) ?? "");
    const odkazy = poOdkazech.zaznamy[0]?.odkazy ?? [];
    overit(
      "identifikátor patří ke stávající generaci a starý se znovu nezapne",
      prvniIdentifikator.stav === "vytvoren" &&
        druhyIdentifikator.stav === "vytvoren" &&
        poOdkazech.zaznamy[0]?.generace === generaceZivota &&
        odkazy.find((odkaz) => odkaz.identifikator === prvniOdkaz)?.stav === "neplatny" &&
        odkazy.find((odkaz) => odkaz.identifikator === druhyOdkaz)?.stav === "platny",
    );
    const obnoveny = await vytvoritIdentifikatorMista(
      kontaktyIo.mista,
      kontaktyIo.spoluprace,
      misto.id,
      { generace: () => nahodnyKlic(), identifikator: () => prvniOdkaz, ted: cas },
    );
    const poObnoveni = spolupraceZTextu(kontakty.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "neplatný identifikátor se znovu nezapne",
      obnoveny.stav === "neplatne" &&
        poObnoveni.zaznamy[0]?.odkazy.find((odkaz) => odkaz.identifikator === prvniOdkaz)?.stav === "neplatny" &&
        poObnoveni.zaznamy[0]?.odkazy.find((odkaz) => odkaz.identifikator === druhyOdkaz)?.stav === "platny",
    );
    const zruseny = await zneplatnitUlozenyIdentifikator(kontaktyIo.spoluprace, druhyOdkaz, cas);
    const poZruseni = spolupraceZTextu(kontakty.text(SPOLUPRACE_CESTA) ?? "");
    overit(
      "zneplatnění identifikátoru ponechá záznam neplatný",
      zruseny.stav === "ulozeno" &&
        poZruseni.zaznamy[0]?.generace === generaceZivota &&
        poZruseni.zaznamy[0]?.odkazy.every((odkaz) => odkaz.stav === "neplatny") === true &&
        kontakty.uloziste.every((id) => id === NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !kontakty.kulturni(),
    );

    const soubehKontaktu = vytvoritPametSpravy();
    const soubehKontaktuIo = ioSpravy(soubehKontaktu);
    await zalozitMistoSNovymZivotem(soubehKontaktuIo.mista, soubehKontaktuIo.spoluprace, misto, {
      ...zdroje(nahodnyKlic()),
      historie: { async zaznamenat() { return "zapsano"; } },
    });
    await ulozitKontaktMista(
      soubehKontaktuIo.mista,
      soubehKontaktuIo.spoluprace,
      misto.id,
      { telefon, poznamka: null, overeniKontaktu: null },
      { generace: () => nahodnyKlic() },
    );
    const predSoubehem = soubehKontaktu.text(SPOLUPRACE_CESTA);
    soubehKontaktu.nastavitKonflikt(SPOLUPRACE_CESTA);
    const konfliktKontaktu = await ulozitKontaktMista(
      soubehKontaktuIo.mista,
      soubehKontaktuIo.spoluprace,
      misto.id,
      { telefon: novyTelefon, poznamka: null, overeniKontaktu: null },
      { generace: () => nahodnyKlic() },
    );
    overit(
      "souběh kontaktu původní telefon ponechá",
      konfliktKontaktu.stav === "konflikt" && soubehKontaktu.text(SPOLUPRACE_CESTA) === predSoubehem,
    );

    smazat();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenUloziste(NA_KOLE_PRODUKCNI_ULOZISTE);
    process.env.BLOB_READ_WRITE_TOKEN = KULTURNI_TOKEN;
    const nahledKontaktu = vytvoritPametSpravy();
    const nahledKontaktuIo = ioSpravy(nahledKontaktu);
    await zalozitMistoSNovymZivotem(nahledKontaktuIo.mista, nahledKontaktuIo.spoluprace, misto, {
      ...zdroje(nahodnyKlic()),
      historie: { async zaznamenat() { return "zapsano"; } },
    });
    const kontaktNahledu = await ulozitKontaktMista(
      nahledKontaktuIo.mista,
      nahledKontaktuIo.spoluprace,
      misto.id,
      { telefon, poznamka: null, overeniKontaktu: null },
      { generace: () => nahodnyKlic() },
    );
    const idNahleduKontaktu = nahledKontaktu.uloziste;
    const kontaktyJenTestovaci = idNahleduKontaktu.every((id) => id === NA_KOLE_TESTOVACI_ULOZISTE);
    const kontaktyBezProdukce = !idNahleduKontaktu.some((id) => id === NA_KOLE_PRODUKCNI_ULOZISTE);
    overit(
      "kontakt v náhledu zůstane v testovacím úložišti",
      kontaktNahledu.stav === "ulozeno" &&
        kontaktyJenTestovaci &&
        kontaktyBezProdukce &&
        !nahledKontaktu.kulturni(),
    );
  } finally {
    for (const [klic, hodnota] of puvodni) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
    if (puvodniKontext === undefined) delete svet[KLIC_POZADAVKU];
    else svet[KLIC_POZADAVKU] = puvodniKontext;
  }
}

async function hlavni(): Promise<void> {
  const hajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("11:00", "02:00")),
  );
  const rybnik = kanonMisto(sestavitMisto("fiktivni-rybnik", "Fiktivní rybník"));

  const prvni = pamet();
  const zalozeni = await spustit(prvni.io, prikazZalozitDokument());
  overit(
    "první založení dokumentu",
    zalozeni.stav === "ulozeno" &&
      zalozeni.dokument.mista.length === 0 &&
      prvni.etagy()[0] === null &&
      prvni.zapisu() === 1,
  );

  const nacteni = await nacistNaKoleDokument(prvni.io);
  overit(
    "načtení existujícího dokumentu",
    nacteni.stav === "platny" && nacteni.dokument.mista.length === 0 && nacteni.etag === "1",
  );

  const sMistem = pamet();
  const zalozeniMista = await spustit(sMistem.io, prikazZalozitMisto(hajenka));
  overit(
    "založení místa",
    zalozeniMista.stav === "ulozeno" &&
      zalozeniMista.dokument.mista.length === 1 &&
      zalozeniMista.dokument.mista[0]?.nazev === "Fiktivní hájenka" &&
      zalozeniMista.dokument.mista[0]?.bezny.tyden.sobota.stav === "otevreno" &&
      sMistem.etagy()[0] === null,
  );

  const puvodniHajenka = sMistem.dokument()?.mista[0];
  if (!puvodniHajenka) throw new Error("Uložené místo chybí.");
  const zmenena = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("10:00", "18:00")),
  );
  const zmena = await spustit(
    sMistem.io,
    prikazNahraditMisto("fiktivni-hajenka", puvodniHajenka, zmenena),
  );
  const sobota = zmena.stav === "ulozeno" ? zmena.dokument.mista[0]?.bezny.tyden.sobota : null;
  overit(
    "změna existujícího místa",
    zmena.stav === "ulozeno" &&
      sobota?.stav === "otevreno" &&
      JSON.stringify(sobota.intervaly) === JSON.stringify([{ od: "10:00", do: "18:00" }]),
  );

  const dve = pamet(dokumentZ([hajenka, rybnik]));
  const puvodniRybnik = dve.dokument()?.mista.find((misto) => misto.id === "fiktivni-rybnik");
  const rybnikPoZmene = kanonMisto(
    sestavitMisto("fiktivni-rybnik", "Fiktivní rybník", otevreno("09:00", "17:00")),
  );
  const zmenaDruheho = await spustit(
    dve.io,
    prikazNahraditMisto("fiktivni-rybnik", puvodniRybnik, rybnikPoZmene),
  );
  const zachovana =
    zmenaDruheho.stav === "ulozeno"
      ? zmenaDruheho.dokument.mista.find((misto) => misto.id === "fiktivni-hajenka")
      : null;
  overit(
    "zachování ostatních míst",
    Boolean(zachovana) && JSON.stringify(zachovana) === JSON.stringify(hajenka),
  );

  const predNeplatnym = JSON.stringify(dve.dokument());
  const zapisuPredNeplatnym = dve.zapisu();
  const neplatne = await spustit(
    dve.io,
    prikazNahraditMisto(
      "fiktivni-hajenka",
      hajenka,
      sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("10:00", "10:00")),
    ),
  );
  overit(
    "odmítnutí neplatných dat",
    neplatne.stav === "neplatne" &&
      dve.zapisu() === zapisuPredNeplatnym &&
      JSON.stringify(dve.dokument()) === predNeplatnym,
  );

  const cteniSelhalo: NaKoleUlozisteIo = {
    async nacist() {
      throw new Error("čtení selhalo");
    },
    async ulozit() {
      throw new Error("zápis se neměl volat");
    },
  };
  const chybaCteni = await spustit(cteniSelhalo, prikazZalozitMisto(hajenka));
  overit("chyba čtení", chybaCteni.stav === "nedostupne");

  let zapisuNeplatneho = 0;
  const neplatnyDokumentIo: NaKoleUlozisteIo = {
    async nacist() {
      return { stav: "neplatny", etag: "9" };
    },
    async ulozit() {
      zapisuNeplatneho += 1;
      return { etag: "10" };
    },
  };
  const neplatny = await spustit(neplatnyDokumentIo, prikazZalozitDokument());
  overit(
    "neplatný existující dokument",
    neplatny.stav === "neplatnyDokument" && zapisuNeplatneho === 0,
  );

  const predChybou = pamet(dokumentZ([hajenka]));
  const puvodniPredChybou = JSON.stringify(predChybou.dokument());
  let zapisuChyby = 0;
  const chybaZapisu = await spustit(
    {
      nacist: () => predChybou.io.nacist(),
      async ulozit() {
        zapisuChyby += 1;
        throw new Error("úložiště odmítlo zápis");
      },
    },
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "chyba zápisu",
    chybaZapisu.stav === "nedostupne" &&
      zapisuChyby === 1 &&
      JSON.stringify(predChybou.dokument()) === puvodniPredChybou,
  );

  const soubezneZalozeni = pamet(dokumentZ([hajenka]));
  let prvniCteniZalozeni = true;
  const vysledekSoubeznehoZalozeni = await spustit(
    {
      async nacist() {
        if (prvniCteniZalozeni) {
          prvniCteniZalozeni = false;
          return { stav: "neexistuje" };
        }
        return soubezneZalozeni.io.nacist();
      },
      ulozit: soubezneZalozeni.io.ulozit,
    },
    prikazZalozitMisto(rybnik),
  );
  const idPoSoubeznemZalozeni =
    vysledekSoubeznehoZalozeni.stav === "ulozeno"
      ? vysledekSoubeznehoZalozeni.dokument.mista.map((misto) => misto.id).sort()
      : [];
  overit(
    "souběžné založení dokumentu",
    vysledekSoubeznehoZalozeni.stav === "ulozeno" &&
      JSON.stringify(idPoSoubeznemZalozeni) ===
        JSON.stringify(["fiktivni-hajenka", "fiktivni-rybnik"]),
  );

  const stejneSoubezne = pamet(dokumentZ([hajenka]));
  let prvniStejne = true;
  const stejneZalozeni = await spustit(
    {
      async nacist() {
        if (prvniStejne) {
          prvniStejne = false;
          return { stav: "neexistuje" };
        }
        return stejneSoubezne.io.nacist();
      },
      ulozit: stejneSoubezne.io.ulozit,
    },
    prikazZalozitMisto(hajenka),
  );
  overit(
    "souběžné založení stejného místa bez duplicity",
    stejneZalozeni.stav === "ulozeno" && stejneZalozeni.dokument.mista.length === 1,
  );

  const jinaHajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Jiná hájenka", otevreno("11:00", "02:00")),
  );
  const konfliktZalozeni = pamet(dokumentZ([hajenka]));
  let prvniKonfliktZalozeni = true;
  const stejneId = await spustit(
    {
      async nacist() {
        if (prvniKonfliktZalozeni) {
          prvniKonfliktZalozeni = false;
          return { stav: "neexistuje" };
        }
        return konfliktZalozeni.io.nacist();
      },
      ulozit: konfliktZalozeni.io.ulozit,
    },
    prikazZalozitMisto(jinaHajenka),
  );
  overit(
    "souběžné založení stejného id s jiným obsahem",
    stejneId.stav === "konflikt" &&
      stejneId.duvod === "udaj" &&
      konfliktZalozeni.dokument()?.mista[0]?.nazev === "Fiktivní hájenka",
  );

  const ciziHajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Hájenka po cizím zápisu", otevreno("11:00", "02:00")),
  );
  const ciziDokument = dokumentZ([ciziHajenka, rybnik]);
  const soubeznaMista = pamet(ciziDokument);
  const vychozi = dokumentZ([hajenka, rybnik]);
  let prvniSoubezneCteni = true;
  const soubeznaZmena = await spustit(
    {
      async nacist() {
        if (prvniSoubezneCteni) {
          prvniSoubezneCteni = false;
          return { stav: "platny", dokument: vychozi, etag: "stary" };
        }
        return soubeznaMista.io.nacist();
      },
      async ulozit(dokument, etag) {
        if (etag === "stary") throw new BlobPreconditionFailedError();
        return soubeznaMista.io.ulozit(dokument, etag);
      },
    },
    prikazNahraditMisto("fiktivni-rybnik", rybnik, rybnikPoZmene),
  );
  const hajenkaPoSoubehu =
    soubeznaZmena.stav === "ulozeno"
      ? soubeznaZmena.dokument.mista.find((misto) => misto.id === "fiktivni-hajenka")
      : null;
  const rybnikPoSoubehu =
    soubeznaZmena.stav === "ulozeno"
      ? soubeznaZmena.dokument.mista.find((misto) => misto.id === "fiktivni-rybnik")
      : null;
  overit(
    "souběžné změny různých míst",
    soubeznaZmena.stav === "ulozeno" &&
      JSON.stringify(hajenkaPoSoubehu) === JSON.stringify(ciziHajenka) &&
      JSON.stringify(rybnikPoSoubehu?.bezny.tyden.sobota) ===
        JSON.stringify(otevreno("09:00", "17:00")),
  );

  const konfliktUdaje = pamet(dokumentZ([ciziHajenka]));
  let prvniKonfliktUdaje = true;
  const konflikt = await spustit(
    {
      async nacist() {
        if (prvniKonfliktUdaje) {
          prvniKonfliktUdaje = false;
          return { stav: "platny", dokument: dokumentZ([hajenka]), etag: "stary" };
        }
        return konfliktUdaje.io.nacist();
      },
      async ulozit(dokument, etag) {
        if (etag === "stary") throw new BlobPreconditionFailedError();
        return konfliktUdaje.io.ulozit(dokument, etag);
      },
    },
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "konflikt změn stejného údaje",
    konflikt.stav === "konflikt" &&
      konflikt.duvod === "udaj" &&
      konfliktUdaje.dokument()?.mista[0]?.nazev === "Hájenka po cizím zápisu",
  );

  const opakovani = pamet();
  const prvniPokus = await spustit(opakovani.io, prikazZalozitMisto(hajenka));
  const zapisuPoPrvnim = opakovani.zapisu();
  const druhyPokus = await spustit(opakovani.io, prikazZalozitMisto(hajenka));
  overit(
    "opakovaný pokus bez duplicity",
    prvniPokus.stav === "ulozeno" &&
      druhyPokus.stav === "ulozeno" &&
      druhyPokus.dokument.mista.length === 1 &&
      opakovani.zapisu() === zapisuPoPrvnim,
  );

  let prijato: NaKoleDokument | null = null;
  let etagPoPrijeti = 0;
  let zapisuPrijeti = 0;
  const preruseni: NaKoleUlozisteIo = {
    async nacist() {
      if (!prijato) return { stav: "neexistuje" };
      return { stav: "platny", dokument: prijato, etag: String(etagPoPrijeti) };
    },
    async ulozit(dokument) {
      zapisuPrijeti += 1;
      prijato = dokumentZ(dokument.mista);
      etagPoPrijeti += 1;
      throw new TypeError("fetch failed");
    },
  };
  const poPreruseni = await spustit(preruseni, prikazZalozitMisto(hajenka));
  overit(
    "přerušení spojení po přijetí zápisu",
    poPreruseni.stav === "ulozeno" &&
      zapisuPrijeti === 1 &&
      poPreruseni.dokument.mista.length === 1 &&
      poPreruseni.dokument.mista[0]?.nazev === "Fiktivní hájenka",
  );

  let zapisuVycerpani = 0;
  const vycerpani: NaKoleUlozisteIo = {
    async nacist() {
      zapisuVycerpani += 0;
      return { stav: "platny", dokument: dokumentZ([hajenka]), etag: `e${zapisuVycerpani + 1}` };
    },
    async ulozit() {
      zapisuVycerpani += 1;
      throw new BlobPreconditionFailedError();
    },
  };
  const poLimitu = await spustit(
    vycerpani,
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "vyčerpání povoleného počtu pokusů",
    poLimitu.stav === "konflikt" &&
      poLimitu.duvod === "vycerpano" &&
      zapisuVycerpani === NA_KOLE_MAX_POKUSU_ZAPISU,
  );

  const plny = pamet(dokumentZ([hajenka]));
  const bezPrepsani = await spustit(plny.io, prikazZalozitDokument());
  overit(
    "existující dokument se nezakládá znovu",
    bezPrepsani.stav === "ulozeno" &&
      bezPrepsani.dokument.mista.length === 1 &&
      plny.zapisu() === 0,
  );

  let zapisuNejasne = 0;
  const nepotvrzenoIo: NaKoleUlozisteIo = {
    async nacist() {
      if (zapisuNejasne === 0) return { stav: "neexistuje" };
      return { stav: "nedostupne" };
    },
    async ulozit() {
      zapisuNejasne += 1;
      throw new TypeError("fetch failed");
    },
  };
  const nepotvrzeno = await spustit(nepotvrzenoIo, prikazZalozitMisto(hajenka));
  overit(
    "nepotvrzený výsledek při výpadku ověření",
    nepotvrzeno.stav === "nepotvrzeno" && zapisuNejasne === 1,
  );

  const kOdstraneni = pamet(dokumentZ([hajenka, rybnik]));
  const odstraneni = await spustit(
    kOdstraneni.io,
    prikazOdebratMisto("fiktivni-hajenka", hajenka),
  );
  const znovuOdstraneni = await spustit(
    kOdstraneni.io,
    prikazOdebratMisto("fiktivni-hajenka", hajenka),
  );
  overit(
    "odstranění jen zvoleného místa",
    odstraneni.stav === "ulozeno" &&
      odstraneni.dokument.mista.length === 1 &&
      odstraneni.dokument.mista[0]?.id === "fiktivni-rybnik" &&
      znovuOdstraneni.stav === "ulozeno" &&
      znovuOdstraneni.dokument.mista.length === 1,
  );

  const prazdnaZkouska = pamet();
  const typyZkousky: string[] = [];
  const prakticka = await spustitZkouskuUlozeniNaKole({
    nacist: () => prazdnaZkouska.io.nacist(),
    ulozit: async (prikaz) => {
      typyZkousky.push(prikaz.typ);
      return provestNaKolePrikaz(prazdnaZkouska.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška na prázdném úložišti",
    prakticka.vysledek === "prosel" &&
      JSON.stringify(typyZkousky) ===
        JSON.stringify(["zalozitMisto", "nahraditMisto", "odebratMisto"]) &&
      prazdnaZkouska.dokument()?.verze === 1 &&
      prazdnaZkouska.dokument()?.mista.length === 0 &&
      prakticka.kroky.map((krok) => krok.nazev).join("|") ===
        [
          "založení fiktivního místa",
          "nové načtení a shoda údajů",
          "změna otevírací doby",
          "nové načtení a shoda změny",
          "zachování nezměněných údajů",
          "odstranění pouze fiktivního místa",
          "výsledný platný prázdný dokument",
        ].join("|"),
  );

  const obsazenaZkouska = pamet(dokumentZ([rybnik]));
  let zapisuObsazene = 0;
  const zastavena = await spustitZkouskuUlozeniNaKole({
    nacist: () => obsazenaZkouska.io.nacist(),
    ulozit: async (prikaz) => {
      zapisuObsazene += 1;
      return provestNaKolePrikaz(obsazenaZkouska.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška se zastaví, když dokument už obsahuje místo",
    zastavena.vysledek === "zastaveno" &&
      zapisuObsazene === 0 &&
      obsazenaZkouska.dokument()?.mista[0]?.id === "fiktivni-rybnik",
  );

  const bezCteni = await spustitZkouskuUlozeniNaKole({
    nacist: async () => ({ stav: "nedostupne" }),
    ulozit: async () => {
      throw new Error("zápis se neměl volat");
    },
  });
  overit("praktická zkouška při chybě čtení nezapisuje", bezCteni.vysledek === "zastaveno");

  const poSelhani = pamet();
  let zapisuPoSelhani = 0;
  const nedokoncena = await spustitZkouskuUlozeniNaKole({
    nacist: () => poSelhani.io.nacist(),
    ulozit: async (prikaz) => {
      if (prikaz.typ !== "zalozitMisto") {
        zapisuPoSelhani += 1;
        return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
      }
      return provestNaKolePrikaz(poSelhani.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška po neúspěchu nepokračuje",
    nedokoncena.vysledek === "zastaveno" &&
      zapisuPoSelhani === 1 &&
      poSelhani.dokument()?.mista.length === 1 &&
      nedokoncena.skutecnyStav.includes("fiktivni-hajenka"),
  );

  const zaznamy: string[] = [];
  const vyberUloziste = pamet(dokumentZ([hajenka, rybnik]));
  const zarazeni = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(hajenka.id, "zaradit"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:00.000Z",
      async zaznamenat(zaznam) {
        zaznamy.push(zaznam.id);
        return "zapsano";
      },
    },
  );
  const poZarazeni = vyberUloziste.dokument()?.mista.find((misto) => misto.id === hajenka.id);
  const rybnikBezeZmeny = vyberUloziste.dokument()?.mista.find((misto) => misto.id === rybnik.id);
  overit(
    "zařazení uloží jen Výběr a zapíše snímek",
    zarazeni.stav === "ulozeno" &&
      zarazeni.historie === "zapsana" &&
      zaznamy.join(",") === hajenka.id &&
      poZarazeni?.vyber.zarazeno === true &&
      poZarazeni.vyber.poradi === 1 &&
      poZarazeni.verejne === true &&
      poZarazeni.nazev === hajenka.nazev &&
      JSON.stringify(rybnikBezeZmeny) === JSON.stringify(rybnik) &&
      vyberUloziste.etagy()[0] === "1",
  );
  const druheZarazeni = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(rybnik.id, "zaradit"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:01.000Z",
      async zaznamenat(zaznam) {
        zaznamy.push(`${zaznam.id}:${zaznam.misto.vyber.zarazeno ? zaznam.misto.vyber.poradi : 0}`);
        return "zapsano";
      },
    },
  );
  overit(
    "druhé místo jde na konec a historie má jen něj",
    druheZarazeni.stav === "ulozeno" &&
      druheZarazeni.historie === "zapsana" &&
      zaznamy.at(-1) === `${rybnik.id}:2`,
  );
  const posun = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(rybnik.id, "nahoru"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:02.000Z",
      async zaznamenat() {
        return "selhalo";
      },
    },
  );
  const poPosunu = vyberUloziste.dokument()?.mista ?? [];
  const poradiMista = (id: string) => {
    const nalezene = poPosunu.find((misto) => misto.id === id);
    return nalezene?.vyber.zarazeno ? nalezene.vyber.poradi : 0;
  };
  overit(
    "neúspěšné Učení neruší uložené pořadí",
    posun.stav === "ulozeno" &&
      posun.historie === "selhala" &&
      poradiMista(rybnik.id) === 1 &&
      poradiMista(hajenka.id) === 2,
  );
  const oba: string[] = [];
  const zpet = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(hajenka.id, "nahoru"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:03.000Z",
      async zaznamenat(zaznam) {
        oba.push(zaznam.id);
        return "zapsano";
      },
    },
  );
  overit(
    "posun zapíše snímek obou změněných míst",
    zpet.stav === "ulozeno" &&
      zpet.historie === "zapsana" &&
      oba.slice().sort().join(",") === [hajenka.id, rybnik.id].slice().sort().join(","),
  );

  const root = fileURLToPath(new URL("..", import.meta.url));
  const uloziste = textSlozky(join(root, "src/lib/na-kole/uloziste"));
  const souhrnPozornosti = join(root, "src/app/api/na-kole/pozornost/souhrn/route.ts");
  const ciziOdkazy = cestySouboru(join(root, "src/app")).filter(
    (cesta) => cesta !== souhrnPozornosti && readFileSync(cesta, "utf8").includes("na-kole/uloziste"),
  );
  const textSouhrnu = readFileSync(souhrnPozornosti, "utf8");
  const docasnaStranka = join(root, "src/app/na-kole/admin/zkouska-uloziste");
  const napojeniZalohy = join(root, "src/lib/na-kole/zaloha/sit.ts");
  const zkouskaZalohy = join(root, "src/lib/na-kole/zaloha/zkouska.ts");
  const spravaMist = join(root, "src/lib/na-kole/admin/mista-sit.ts");
  const verejnyZdroj = join(root, "src/lib/na-kole/verejny-zdroj.ts");
  const zivotSpoluprace = join(root, "src/lib/na-kole/spoluprace/zivot-mista.ts");
  const sitSpoluprace = join(root, "src/lib/na-kole/spoluprace/sit.ts");
  const sitZalohySpoluprace = join(root, "src/lib/na-kole/zaloha-spoluprace/sit.ts");
  const ostatniNaKole = textSlozky(
    join(root, "src/lib/na-kole"),
    (cesta) =>
      cesta.includes(`${join("na-kole", "uloziste")}`) ||
      cesta === napojeniZalohy ||
      cesta === zkouskaZalohy ||
      cesta === spravaMist ||
      cesta === verejnyZdroj ||
      cesta === zivotSpoluprace ||
      cesta === sitSpoluprace ||
      cesta === sitZalohySpoluprace,
  );
  const sitZalohy = readFileSync(napojeniZalohy, "utf8");
  const blob = readFileSync(join(root, "src/lib/na-kole/uloziste/blob.ts"), "utf8");
  const cesta = readFileSync(join(root, "src/lib/na-kole/uloziste/cesta.ts"), "utf8");
  overit(
    "oddělení od ukázkových dat a veřejné aplikace",
    NA_KOLE_CESTA_DOKUMENTU === "na-kole/dokument.json" &&
      !uloziste.includes("ukazkova") &&
      !uloziste.includes("BLOB_READ_WRITE_TOKEN") &&
      !uloziste.includes("vercel_blob") &&
      ciziOdkazy.length === 0 &&
      textSouhrnu.includes("nacistDokumentMistProSpravu") &&
      !textSouhrnu.includes("nacistUlozenyNaKoleDokument") &&
      !textSouhrnu.includes("ulozitNaKolePrikaz") &&
      !textSouhrnu.includes("put(") &&
      !textSouhrnu.includes("BLOB_READ_WRITE_TOKEN") &&
      textSouhrnu.slice(textSouhrnu.indexOf("export async function GET")).indexOf("jeNaKoleProdukcniBeh()") <
        textSouhrnu.slice(textSouhrnu.indexOf("export async function GET")).indexOf("nacistPodkladySouhrnu()") &&
      !existsSync(docasnaStranka) &&
      !ostatniNaKole.includes("na-kole/uloziste") &&
      sitZalohy.includes("nacistDokumentMistProSpravu") &&
      sitZalohy.includes("vytvoritBlobUlozisteNaKoleProSpravu") &&
      !sitZalohy.includes("nacistUlozenyNaKoleDokument") &&
      !sitZalohy.includes("vytvoritBlobUlozisteNaKole()") &&
      sitZalohy.includes("jeAdminPrihlasen") &&
      sitZalohy.includes("jeNaKoleTestovaciBeh") &&
      readFileSync(spravaMist, "utf8").includes("jeAdminPrihlasen") &&
      readFileSync(spravaMist, "utf8").includes("jeNaKoleTestovaciBeh") &&
      readFileSync(spravaMist, "utf8").includes("prostrediNaKole()") &&
      readFileSync(spravaMist, "utf8").includes("ulozitNaKolePrikazProSpravu") &&
      readFileSync(spravaMist, "utf8").includes("nacistDokumentMistProSpravu") &&
      readFileSync(spravaMist, "utf8").includes("vytvoritBlobSpolupraceProSpravu") &&
      !readFileSync(spravaMist, "utf8").includes("nacistUlozenyNaKoleDokument") &&
      !readFileSync(spravaMist, "utf8").includes("vytvoritBlobSpoluprace()") &&
      !readFileSync(spravaMist, "utf8").includes("BLOB_READ_WRITE_TOKEN") &&
      blob.includes("jeNaKoleTestovaciBeh") &&
      blob.includes("allowOverwrite: etag !== null") &&
      blob.includes("useCache: false") &&
      blob.includes('access: "private"') &&
      blob.includes("ifMatch: etag") &&
      cesta.includes("na-kole/dokument.json") &&
      !cesta.includes("brana-") &&
      readFileSync(verejnyZdroj, "utf8").includes("nacistDokumentMistProVerejneCteni") &&
      readFileSync(verejnyZdroj, "utf8").includes("vysledekVerejnehoCteni") &&
      !readFileSync(verejnyZdroj, "utf8").includes("nacistUlozenyNaKoleDokument") &&
      !readFileSync(verejnyZdroj, "utf8").includes("ulozitNaKolePrikaz") &&
      !readFileSync(verejnyZdroj, "utf8").includes("put(") &&
      !readFileSync(verejnyZdroj, "utf8").includes("ukazkova") &&
      !readFileSync(verejnyZdroj, "utf8").includes("BLOB_READ_WRITE_TOKEN"),
  );

  await overitVerejneCteniDokumentu(hajenka, rybnik);
  await overitSpravuZivota(hajenka);

  console.log("Všechna ověření ukládání prošla.");
}

void hlavni().then(
  () => undefined,
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
