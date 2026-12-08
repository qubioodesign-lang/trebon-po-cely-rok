/**
 * Pojistka Blobu pro Preview větve na-kole-etapa-1.
 * Mimo tento běh nic nemění.
 */

export const NA_KOLE_TESTOVACI_VETEV = "na-kole-etapa-1";

/** Úložiště brana-na-kole-test bez předpony store_. */
export const NA_KOLE_TESTOVACI_ULOZISTE = "aNXcTSnOsEWevAfz";

/** Veřejné úložiště brana-na-kole-facebook-test bez předpony store_. */
export const NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE = "rCL560uhXrerQtte";

/** Soukromé produkční úložiště brana-na-kole bez předpony store_. */
export const NA_KOLE_PRODUKCNI_ULOZISTE = "MsIyrK94snfpwwMl";

/** Veřejné produkční úložiště brana-na-kole-facebook bez předpony store_. */
export const NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE = "F18ecwq6QfxVTXm5";

const VZOR_FACEBOOKOVE_KARTY =
  /^na-kole-facebook\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

const PRODUKCNI_ULOZISTE = new Set([
  "8l4cdejsxuet11aj",
  "qtihsbhmoXkq9okw".toLowerCase(),
  "mjjtcsys7b9tujnn",
]);

export type IdentitaTokenu = "test" | "produkce" | "jiny" | "chybi";

export class PojistkaBlobChyba extends Error {
  constructor() {
    super(
      "Testovací větev smí použít jen úložiště brana-na-kole-test. Síťové volání bylo zastaveno.",
    );
    this.name = "PojistkaBlobChyba";
  }
}

function cistEnv(nazev: string): string | undefined {
  const hodnota = process.env[nazev];
  if (typeof hodnota !== "string") return undefined;
  const orezana = hodnota.trim();
  return orezana.length > 0 ? orezana : undefined;
}

/**
 * Stejné pořadí jako SDK Vercel Blob:
 * nejdřív token požadavku, potom proměnná prostředí.
 */
function ziskatPlatformniOidc(): string | undefined {
  const klic = Symbol.for("@vercel/request-context");
  const schranka = globalThis as typeof globalThis & {
    [klic]?: { get?: () => { headers?: Record<string, string | undefined> } };
  };
  const zPozadavku = schranka[klic]?.get?.()?.headers?.["x-vercel-oidc-token"];
  if (typeof zPozadavku === "string" && zPozadavku.trim() !== "") {
    return zPozadavku.trim();
  }
  return cistEnv("VERCEL_OIDC_TOKEN");
}

/** Preview nasazení větve na-kole-etapa-1. Jiný běh pojistku nespouští. */
export function jeNaKoleTestovaciBeh(): boolean {
  return (
    cistEnv("VERCEL_ENV") === "preview" &&
    cistEnv("VERCEL_GIT_COMMIT_REF") === NA_KOLE_TESTOVACI_VETEV
  );
}

/** Ostrý běh. Náhled ani chybějící prostředí sem nepatří. */
export function jeNaKoleProdukcniBeh(): boolean {
  return cistEnv("VERCEL_ENV") === "production";
}

export type ProstrediNaKole = "test" | "produkce" | "ostatni";

/** Chráněný náhled, produkce, nebo každý jiný běh. `jeNaKoleTestovaciBeh` se nemění. */
export function prostrediNaKole(): ProstrediNaKole {
  if (jeNaKoleTestovaciBeh()) return "test";
  if (jeNaKoleProdukcniBeh()) return "produkce";
  return "ostatni";
}

export type VolbySoukromehoUlozisteNaKole = {
  access: "private";
  token?: string;
  storeId?: string;
};

export type VolbyVerejnehoUlozisteFacebookNaKole = {
  access: "public";
  token?: string;
  storeId: string;
};

function idSouhlasi(nazev: string, uloziste: string): void {
  const id = cistEnv(nazev);
  if (!id || !stejneUloziste(id, uloziste)) throw new PojistkaBlobChyba();
}

function tokenVlastnihoUloziste(nazev: string, uloziste: string): string {
  const token = cistEnv(nazev);
  const id = token ? ulozisteZTokenu(token) : null;
  if (!token || !id || !stejneUloziste(id, uloziste)) throw new PojistkaBlobChyba();
  const identita = identitaTokenu(token);
  if (identita === "produkce" || identita === "test" || identita === "chybi") {
    throw new PojistkaBlobChyba();
  }
  return token;
}

/**
 * Volby soukromého úložiště NA KOLE. Síť nevolá.
 * Náhled vrací přístup bez tokenu a pojistka dál doplní testovací úložiště.
 * Produkce vrátí jen vlastní token a kanonické id. Chybějící nebo cizí hodnota se zastaví.
 * Kulturní token se nedoplňuje. Ostatní běhy nevrátí žádné volby.
 */
export function volbySoukromehoUlozisteNaKole(): VolbySoukromehoUlozisteNaKole {
  const beh = prostrediNaKole();
  if (beh === "ostatni") throw new PojistkaBlobChyba();
  if (beh === "test") {
    if (!ziskatPlatformniOidc()) throw new PojistkaBlobChyba();
    return { access: "private" };
  }
  idSouhlasi("NA_KOLE_PROD_STORE_ID", NA_KOLE_PRODUKCNI_ULOZISTE);
  return {
    access: "private",
    token: tokenVlastnihoUloziste("NA_KOLE_PROD_READ_WRITE_TOKEN", NA_KOLE_PRODUKCNI_ULOZISTE),
    storeId: NA_KOLE_PRODUKCNI_ULOZISTE,
  };
}

/**
 * Volby veřejných JPEG karet NA KOLE. Síť nevolá.
 * Náhled vrací testovací úložiště bez tokenu. Produkce vrací jen vlastní veřejný token.
 * Chybějící, prohozená nebo kulturní hodnota se zastaví před sítí.
 */
export function volbyVerejnehoUlozisteFacebookNaKole(): VolbyVerejnehoUlozisteFacebookNaKole {
  const beh = prostrediNaKole();
  if (beh === "ostatni") throw new PojistkaBlobChyba();
  if (beh === "test") {
    if (!ziskatPlatformniOidc()) throw new PojistkaBlobChyba();
    const testId = cistEnv("NA_KOLE_FACEBOOK_TEST_STORE_ID");
    if (!testId || !stejneUloziste(testId, NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE)) {
      throw new PojistkaBlobChyba();
    }
    return { access: "public", storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE };
  }
  idSouhlasi("NA_KOLE_FACEBOOK_PROD_STORE_ID", NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE);
  return {
    access: "public",
    token: tokenVlastnihoUloziste(
      "NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN",
      NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
    ),
    storeId: NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
  };
}

export function ulozisteZTokenu(token: string): string | null {
  if (!token.startsWith("vercel_blob_rw_")) return null;
  const casti = token.split("_");
  if (casti.length < 5) return null;
  const uloziste = casti[3];
  return uloziste.length > 0 ? uloziste : null;
}

export function identitaTokenu(
  token: string | null | undefined,
): IdentitaTokenu {
  if (typeof token !== "string" || token.trim().length === 0) return "chybi";
  const uloziste = ulozisteZTokenu(token.trim());
  if (!uloziste) return "jiny";
  if (uloziste === NA_KOLE_TESTOVACI_ULOZISTE) return "test";
  if (PRODUKCNI_ULOZISTE.has(uloziste.toLowerCase())) return "produkce";
  return "jiny";
}

/** Vrátí ořezaný token, nebo zastaví ještě před sítí. */
export function overitTokenTestovaciVetve(
  token: string | null | undefined,
): string {
  const orezany = typeof token === "string" ? token.trim() : "";
  if (identitaTokenu(orezany) !== "test") {
    throw new PojistkaBlobChyba();
  }
  return orezany;
}

type VolbySTokenem = {
  token?: string;
  oidcToken?: string;
  storeId?: string;
  access?: string;
  presignedUrlPayload?: unknown;
};

type DruhUlozisteNaKole = "test-soukrome" | "test-facebook" | "prod-soukrome" | "prod-facebook";

function druhUloziste(id: string | null): DruhUlozisteNaKole | null {
  if (!id) return null;
  if (stejneUloziste(id, NA_KOLE_TESTOVACI_ULOZISTE)) return "test-soukrome";
  if (stejneUloziste(id, NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE)) return "test-facebook";
  if (stejneUloziste(id, NA_KOLE_PRODUKCNI_ULOZISTE)) return "prod-soukrome";
  if (stejneUloziste(id, NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE)) return "prod-facebook";
  return null;
}

function jeProdukcniDruh(druh: DruhUlozisteNaKole | null): boolean {
  return druh === "prod-soukrome" || druh === "prod-facebook";
}

function druhZVolby(volby: unknown): DruhUlozisteNaKole | null {
  const zdroj = (volby ?? {}) as VolbySTokenem;
  const zeStore = typeof zdroj.storeId === "string" ? druhUloziste(zdroj.storeId) : null;
  const zTokenu =
    typeof zdroj.token === "string" ? druhUloziste(ulozisteZTokenu(zdroj.token.trim())) : null;
  if (zeStore && zTokenu && zeStore !== zTokenu && (jeProdukcniDruh(zeStore) || jeProdukcniDruh(zTokenu))) {
    throw new PojistkaBlobChyba();
  }
  if (jeProdukcniDruh(zeStore)) return zeStore;
  if (jeProdukcniDruh(zTokenu)) return zTokenu;
  return zeStore ?? zTokenu;
}

function soukromeProdukcniVolby(volby: unknown): VolbySTokenem {
  const zdroj = (volby ?? {}) as VolbySTokenem;
  if (zdroj.presignedUrlPayload) throw new PojistkaBlobChyba();
  const zEnv = cistEnv("NA_KOLE_PROD_STORE_ID");
  if (!zEnv || !stejneUloziste(zEnv, NA_KOLE_PRODUKCNI_ULOZISTE)) throw new PojistkaBlobChyba();
  const token = typeof zdroj.token === "string" ? zdroj.token.trim() : "";
  const zTokenu = ulozisteZTokenu(token);
  if (!zTokenu || !stejneUloziste(zTokenu, NA_KOLE_PRODUKCNI_ULOZISTE)) throw new PojistkaBlobChyba();
  if (typeof zdroj.storeId !== "string" || !stejneUloziste(zdroj.storeId, NA_KOLE_PRODUKCNI_ULOZISTE)) {
    throw new PojistkaBlobChyba();
  }
  if (zdroj.access !== "private") throw new PojistkaBlobChyba();
  const {
    token: _token,
    oidcToken: _oidc,
    storeId: _store,
    presignedUrlPayload: _podpis,
    ...zbytek
  } = zdroj;
  return {
    ...zbytek,
    access: "private",
    token,
    storeId: NA_KOLE_PRODUKCNI_ULOZISTE,
  };
}

/**
 * Mimo testovací větev vrátí volby beze změny, pokud nejmenují úložiště NA KOLE.
 * Na větvi na-kole-etapa-1 zahodí každý statický token i cizí úložiště
 * a pustí dál jen OIDC do brana-na-kole-test.
 * Produkční úložiště NA KOLE v náhledu volání zastaví.
 * Chybějící OIDC volání zastaví. Náhradní kulturní token se nepoužije.
 */
export function uplatnitPojistkuVolby<T>(volby: T): T {
  const druh = druhZVolby(volby);
  if (jeNaKoleTestovaciBeh()) {
    if (druh === "prod-soukrome" || druh === "prod-facebook") throw new PojistkaBlobChyba();
    const zdroj = (volby ?? {}) as VolbySTokenem;
    if (zdroj.presignedUrlPayload) throw new PojistkaBlobChyba();
    const oidc = ziskatPlatformniOidc();
    if (!oidc) throw new PojistkaBlobChyba();
    const {
      oidcToken: _oidc,
      storeId: _store,
      presignedUrlPayload: _podpis,
      token: _token,
      ...zbytek
    } = zdroj;
    return {
      ...zbytek,
      oidcToken: oidc,
      storeId: NA_KOLE_TESTOVACI_ULOZISTE,
    } as T;
  }

  if (!druh) return volby;
  if (!jeNaKoleProdukcniBeh() || druh !== "prod-soukrome") throw new PojistkaBlobChyba();
  return soukromeProdukcniVolby(volby) as T;
}

export function vykonatAzPoPojistce<T>(
  volby: unknown,
  operace: (volby: unknown) => T,
): T {
  if (!jeNaKoleTestovaciBeh() && !druhZVolby(volby)) {
    return operace(volby);
  }
  const pripravene = uplatnitPojistkuVolby(volby ?? {});
  return operace(pripravene);
}

type FacebookovaOperace = "put" | "get" | "head" | "del" | "list";

type VolbyFacebooku = {
  token?: string;
  oidcToken?: string;
  storeId?: string;
  presignedUrlPayload?: unknown;
  access?: string;
  contentType?: string;
  allowOverwrite?: boolean;
  prefix?: string;
};

function stejneUloziste(id: string, ocekavane: string): boolean {
  const orez = id.trim();
  const hole = /^store_/i.test(orez) ? orez.slice("store_".length) : orez;
  return hole.toLowerCase() === ocekavane.toLowerCase();
}

/** Cesta jedné JPEG karty, nebo null. Cizí host ani jiná přípona neprojde. */
export function cestaFacebookoveKarty(
  vstup: string | undefined,
  uloziste: string = NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
): string | null {
  if (typeof vstup !== "string") return null;
  const orez = vstup.trim();
  if (VZOR_FACEBOOKOVE_KARTY.test(orez)) return orez;
  try {
    const url = new URL(orez);
    const host = `${uloziste.toLowerCase()}.public.blob.vercel-storage.com`;
    if (url.hostname.toLowerCase() !== host) return null;
    const cesta = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    return VZOR_FACEBOOKOVE_KARTY.test(cesta) ? cesta : null;
  } catch {
    return null;
  }
}

function zminujeFacebook(text: string | undefined): boolean {
  return typeof text === "string" && text.includes("na-kole-facebook/");
}

/**
 * Volání se týká facebookové karty, když jmenuje její úložiště nebo předponu.
 * Takové volání nesmí spadnout do soukromého úložiště.
 */
export function tykaSeFacebookoveKarty(vstup: {
  pathname?: string;
  prefix?: string;
  storeId?: string;
}): boolean {
  return (
    (typeof vstup.storeId === "string" &&
      (stejneUloziste(vstup.storeId, NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE) ||
        stejneUloziste(vstup.storeId, NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE))) ||
    zminujeFacebook(vstup.pathname) ||
    zminujeFacebook(vstup.prefix)
  );
}

/**
 * Jediná výjimka pojistky. Pustí jen veřejnou JPEG kartu
 * na-kole-facebook/{uuid}.jpg do brana-na-kole-facebook-test.
 * Nesprávné volání se zastaví a nikam jinam se nezapíše.
 */
function verejnaKarta(
  operaceSit: FacebookovaOperace,
  cesta: string | undefined,
  zdroj: VolbyFacebooku,
  uloziste: string,
): void {
  if (zdroj.presignedUrlPayload) throw new PojistkaBlobChyba();
  if (zdroj.access !== "public") throw new PojistkaBlobChyba();
  if (typeof zdroj.storeId !== "string" || !stejneUloziste(zdroj.storeId, uloziste)) {
    throw new PojistkaBlobChyba();
  }
  if (operaceSit === "list") {
    if (typeof zdroj.prefix !== "string" || !VZOR_FACEBOOKOVE_KARTY.test(zdroj.prefix)) {
      throw new PojistkaBlobChyba();
    }
  } else if (!cestaFacebookoveKarty(cesta, uloziste)) {
    throw new PojistkaBlobChyba();
  }
  if (operaceSit === "put") {
    if (zdroj.contentType !== "image/jpeg" || zdroj.allowOverwrite !== false) {
      throw new PojistkaBlobChyba();
    }
  }
}

export function vykonatFacebookovouKartu<T>(
  operaceSit: FacebookovaOperace,
  cesta: string | undefined,
  volby: unknown,
  operace: (volby: unknown) => T,
): T {
  const zdroj = (volby ?? {}) as VolbyFacebooku;
  const druh = druhZVolby(zdroj);
  if (druh === "prod-soukrome" || druh === "test-soukrome") throw new PojistkaBlobChyba();

  if (jeNaKoleTestovaciBeh()) {
    if (druh === "prod-facebook") throw new PojistkaBlobChyba();
    const oidc = ziskatPlatformniOidc();
    const zEnv = cistEnv("NA_KOLE_FACEBOOK_TEST_STORE_ID");
    if (!oidc || !zEnv || !stejneUloziste(zEnv, NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE)) {
      throw new PojistkaBlobChyba();
    }
    verejnaKarta(operaceSit, cesta, zdroj, NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE);
    const {
      token: _token,
      oidcToken: _oidc,
      storeId: _store,
      presignedUrlPayload: _podpis,
      ...zbytek
    } = zdroj;
    return operace({
      ...zbytek,
      access: "public",
      oidcToken: oidc,
      storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
    });
  }

  if (!jeNaKoleProdukcniBeh() || druh !== "prod-facebook") throw new PojistkaBlobChyba();
  const zEnv = cistEnv("NA_KOLE_FACEBOOK_PROD_STORE_ID");
  const token = typeof zdroj.token === "string" ? zdroj.token.trim() : "";
  const zTokenu = ulozisteZTokenu(token);
  if (!zEnv || !stejneUloziste(zEnv, NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE)) throw new PojistkaBlobChyba();
  if (!zTokenu || !stejneUloziste(zTokenu, NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE)) throw new PojistkaBlobChyba();
  verejnaKarta(operaceSit, cesta, zdroj, NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE);
  const {
    token: _token,
    oidcToken: _oidc,
    storeId: _store,
    presignedUrlPayload: _podpis,
    ...zbytek
  } = zdroj;
  return operace({
    ...zbytek,
    access: "public",
    token,
    storeId: NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
  });
}

export type RozhodnutiKontrolyUloziste = {
  status: 200 | 401 | 404;
  telo: {
    chyba?: string;
    uloziste?: "brana-na-kole-test";
    tokeny?: {
      BLOB_READ_WRITE_TOKEN: IdentitaTokenu;
      BLOB_BRANA_ADMIN_READ_WRITE_TOKEN: IdentitaTokenu;
      TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN: IdentitaTokenu;
    };
  };
};

export type DuvodCteni =
  | "zamitnuto"
  | "nenalezeno"
  | "pozastaveno"
  | "pojistka"
  | "jine";

export type VysledekCteniTokenu =
  | { stav: "platny"; pocet: number }
  | {
      stav: "neplatny";
      duvod: DuvodCteni;
      sit?: true;
      http?: number;
      typ?: string;
    };

const SITOVE_HLASKY = new Set([
  "network error",
  "Failed to fetch",
  "NetworkError when attempting to fetch resource.",
  "The Internet connection appears to be offline.",
  "Load failed",
  "Network request failed",
  "fetch failed",
  "terminated",
  "Network request timed out",
]);

function bezpecnyTyp(error: unknown): string | undefined {
  if (error instanceof PojistkaBlobChyba) return "PojistkaBlobChyba";
  if (!error || typeof error !== "object") return undefined;
  const nazev = (error as { constructor?: { name?: unknown } }).constructor?.name;
  if (typeof nazev === "string" && /^[A-Za-z][A-Za-z0-9]{0,48}$/.test(nazev)) {
    return nazev;
  }
  return undefined;
}

function bezpecnyHttp(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const zdroj = error as {
    status?: unknown;
    statusCode?: unknown;
    response?: { status?: unknown };
  };
  for (const hodnota of [zdroj.status, zdroj.statusCode, zdroj.response?.status]) {
    if (typeof hodnota === "number" && Number.isInteger(hodnota) && hodnota >= 100 && hodnota <= 599) {
      return hodnota;
    }
  }
  return undefined;
}

function jeSitovaChyba(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const chyba = error as { name?: unknown; message?: unknown };
  return chyba.name === "TypeError" && typeof chyba.message === "string" && SITOVE_HLASKY.has(chyba.message);
}

/**
 * Z počtu souborů vráceného úspěšným čtením složí odpověď.
 * Neúplná odpověď počet neuvádí, protože skutečný počet neznáme.
 */
export function vysledekCteniSeznamu(
  vstup: { pocet: number; dalsi: boolean } | null,
): VysledekCteniTokenu {
  if (!vstup || !Number.isInteger(vstup.pocet) || vstup.pocet < 0) {
    return { stav: "neplatny", duvod: "jine", typ: "NeuplnaOdpoved" };
  }
  const pocet = vstup.dalsi ? Math.max(vstup.pocet, 1) : vstup.pocet;
  return { stav: "platny", pocet };
}

/** Důvod selhání bez textu chyby, tokenu a adresy. */
export function duvodCteniZChyby(error: unknown): VysledekCteniTokenu {
  const typ = bezpecnyTyp(error);
  const duvod: DuvodCteni =
    typ === "PojistkaBlobChyba"
      ? "pojistka"
      : typ === "BlobAccessError"
        ? "zamitnuto"
        : typ === "BlobStoreNotFoundError"
          ? "nenalezeno"
          : typ === "BlobStoreSuspendedError"
            ? "pozastaveno"
            : "jine";

  if (duvod !== "jine") return { stav: "neplatny", duvod };

  const vysledek: Extract<VysledekCteniTokenu, { stav: "neplatny" }> = {
    stav: "neplatny",
    duvod,
  };
  if (jeSitovaChyba(error)) vysledek.sit = true;
  const http = bezpecnyHttp(error);
  if (http !== undefined) vysledek.http = http;
  if (typ) vysledek.typ = typ;
  return vysledek;
}

/** Čistá odpověď diagnostiky. Tokeny se do těla nedostanou. */
export function rozhodnoutKontroluUloziste(vstup: {
  testovaciBeh: boolean;
  prihlasen: boolean;
  galerie: string | null | undefined;
  brana: string | null | undefined;
  spravce: string | null | undefined;
}): RozhodnutiKontrolyUloziste {
  if (!vstup.testovaciBeh) {
    return { status: 404, telo: { chyba: "Nenalezeno." } };
  }
  if (!vstup.prihlasen) {
    return { status: 401, telo: { chyba: "Neautorizováno." } };
  }

  return {
    status: 200,
    telo: {
      uloziste: "brana-na-kole-test",
      tokeny: {
        BLOB_READ_WRITE_TOKEN: identitaTokenu(vstup.galerie),
        BLOB_BRANA_ADMIN_READ_WRITE_TOKEN: identitaTokenu(vstup.brana),
        TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN: identitaTokenu(vstup.spravce),
      },
    },
  };
}
