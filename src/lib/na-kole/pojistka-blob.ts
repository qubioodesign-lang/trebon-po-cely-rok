/**
 * Pojistka Blobu pro Preview větve na-kole-etapa-1.
 * Mimo tento běh nic nemění.
 */

export const NA_KOLE_TESTOVACI_VETEV = "na-kole-etapa-1";

/** Úložiště brana-na-kole-test bez předpony store_. */
export const NA_KOLE_TESTOVACI_ULOZISTE = "aNXcTSnOsEWevAfz";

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
  presignedUrlPayload?: unknown;
};

/**
 * Mimo testovací větev vrátí volby beze změny.
 * Na větvi na-kole-etapa-1 zahodí každý statický token i cizí úložiště
 * a pustí dál jen OIDC do brana-na-kole-test.
 * Chybějící OIDC volání zastaví. Náhradní produkční token se nepoužije.
 */
export function uplatnitPojistkuVolby<T>(volby: T): T {
  if (!jeNaKoleTestovaciBeh()) return volby;

  const zdroj = (volby ?? {}) as VolbySTokenem;
  if (zdroj.presignedUrlPayload) {
    throw new PojistkaBlobChyba();
  }

  const oidc = ziskatPlatformniOidc();
  if (!oidc) {
    throw new PojistkaBlobChyba();
  }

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

export function vykonatAzPoPojistce<T>(
  volby: unknown,
  operace: (volby: unknown) => T,
): T {
  if (!jeNaKoleTestovaciBeh()) {
    return operace(volby);
  }
  const pripravene = uplatnitPojistkuVolby(volby ?? {});
  return operace(pripravene);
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
