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
  }
}

function cistEnv(nazev: string): string | undefined {
  const hodnota = process.env[nazev];
  if (typeof hodnota !== "string") return undefined;
  const orezana = hodnota.trim();
  return orezana.length > 0 ? orezana : undefined;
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
 * V testovací větvi pustí dál jen token brana-na-kole-test a zahodí OIDC.
 */
export function uplatnitPojistkuVolby<T>(volby: T): T {
  if (!jeNaKoleTestovaciBeh()) return volby;

  const zdroj = (volby ?? {}) as VolbySTokenem;
  if (zdroj.presignedUrlPayload) {
    throw new PojistkaBlobChyba();
  }

  const token = overitTokenTestovaciVetve(zdroj.token);
  const {
    oidcToken: _oidc,
    storeId: _store,
    presignedUrlPayload: _podpis,
    token: _stary,
    ...zbytek
  } = zdroj;

  return { ...zbytek, token } as T;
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

export type VysledekCteniTokenu = {
  stav: "platny" | "neplatny";
  pocet: number;
};

/**
 * Z počtu souborů vráceného čtením složí odpověď.
 * Neplatné nebo neúplné čtení je neplatný token s nulou.
 * Adresy a názvy souborů se sem nedostanou.
 */
export function vysledekCteniSeznamu(
  vstup: { pocet: number; dalsi: boolean } | null,
): VysledekCteniTokenu {
  if (!vstup || !Number.isInteger(vstup.pocet) || vstup.pocet < 0) {
    return { stav: "neplatny", pocet: 0 };
  }
  const pocet = vstup.dalsi ? Math.max(vstup.pocet, 1) : vstup.pocet;
  return { stav: "platny", pocet };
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
