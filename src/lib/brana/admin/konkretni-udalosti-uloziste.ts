import "server-only";

import {
  BlobNotFoundError,
  BlobPreconditionFailedError,
  get,
  head,
  put,
} from "@/lib/blob-sit";
import { unstable_noStore as noStore } from "next/cache";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import {
  maBranaAdminBlobKonfiguraci,
  ziskatVolbyBranaAdminBlob,
} from "./env-blob-brana-admin";
import {
  zmenitDokumentAtomickySIo,
  type BranaDokumentMutace,
} from "./konkretni-udalosti-cas";
import {
  jeBranaStavSchvaleni,
  normalizovatStavSchvaleni,
  normalizovatVerejnaJazykovaPoleZBlobu,
  polePouzeDnesProUlozeni,
  poleZobrazitVeVyhleduProUlozeni,
  dnesIsoVPraze,
  jeUdalostCelaMinula,
  skrytAutomatickouKonkretniUdalostZeSeznamu,
  type BranaKonkretniUdalost,
} from "./konkretni-udalost";
import { duvodZamitnutiUdalostiProSchvalitKontrolu } from "./kontrolni-blok";
import { validovatRucniUdalostVstup, validovatAutomatickouCekaUpravuVstup } from "./rucni-udalost-validace";
import { aplikovatUpravuAutomatickeUdalosti, normalizovatRedakcneUpravenaPoleZBlobu } from "./redakcni-override";
import {
  aplikovatScanKandidatyNaUdalosti,
  type BranaScanAutomatickaUdalostVstup,
  type PridatCekajiciZeScanuVysledek,
} from "./scan-ceka-zapis";

export type {
  BranaScanAutomatickaUdalostVstup,
  PridatCekajiciZeScanuVysledek,
} from "./scan-ceka-zapis";

/**
 * Samostatný objekt v PRIVATE Blob store administrace BRÁNY.
 * Nesmí se míchat s data/brana-redakcni-poradi.json.
 * Obsahuje jen ručně uložené konkrétní události + stav posledního scanu.
 */
export const BRANA_KONKRETNI_UDALOSTI_BLOB_CESTA =
  "data/brana-konkretni-udalosti.json";

const VERZE_ULOZISTE = 1;

export const BRANA_KONKRETNI_UDALOSTI_CHYBA_CTENI =
  "Konkrétní události se nepodařilo načíst. Žádná data nebyla změněna.";

export type BranaKonkretniUdalostiDokument = {
  verzeUloziste: number;
  /** Odemyká výjimečný ruční zápis – nastaví skutečný scan Zdrojů */
  posledniScanDokoncen: boolean;
  /**
   * Persistované konkrétní události (ruční i budoucí automatické ze scanu).
   * Ukázková data sem nepatří.
   */
  udalosti: BranaKonkretniUdalost[];
};

export type NacistKonkretniUdalostiVysledek =
  | {
      ok: true;
      posledniScanDokoncen: boolean;
      udalosti: BranaKonkretniUdalost[];
    }
  | { ok: false };

type BlobCteniTextu =
  | { stav: "neexistuje" }
  | { stav: "ok"; text: string };

type BlobCteniProZapis =
  | { stav: "neexistuje" }
  | { stav: "ok"; dokument: BranaKonkretniUdalostiDokument; etag: string };

function zalogovatChybuCteni(duvod: string, error?: unknown): void {
  if (error === undefined) {
    console.error(`[brana-konkretni-udalosti] ${duvod}`);
    return;
  }
  console.error(`[brana-konkretni-udalosti] ${duvod}`, error);
}

function vychoziDokument(): BranaKonkretniUdalostiDokument {
  return {
    verzeUloziste: VERZE_ULOZISTE,
    posledniScanDokoncen: false,
    udalosti: [],
  };
}

/**
 * Persistovaná událost z Blobu.
 * - ruční: redakcniPolozkaId = null, rucniPoziceVDni >= 0
 * - automatická: redakcniPolozkaId neprázdný string, rucniPoziceVDni = null
 * Pole stavSchvaleni smí chybět (starší záznamy) – pak SCHVALENO.
 * Pole scanKlic smí chybět (starší / ruční záznamy).
 * Pole zdrojIdentita smí chybět (starší / ruční / parsery bez identity).
 * Pole typZdroje smí chybět (starší / ruční / DLOUHODOBÉ); přítomné jen `"RYCHLY"`.
 * Pole redakcneUpravenaPole smí chybět (starší / neupravené záznamy).
 * Pole zobrazitVeVyhledu smí chybět. Jen přesné true u ruční události se ponechá.
 * Pole pouzeDnes smí chybět. Jen přesné true u ruční události se ponechá.
 */
function jeUdalostZBlobu(hodnota: unknown): boolean {
  if (!hodnota || typeof hodnota !== "object") {
    return false;
  }
  const u = hodnota as Record<string, unknown>;
  if (
    !(
      typeof u.id === "string" &&
      u.id.length > 0 &&
      typeof u.datumOd === "string" &&
      typeof u.datumDo === "string" &&
      typeof u.cas === "string" &&
      typeof u.mistoNeboTyp === "string" &&
      typeof u.nazev === "string"
    )
  ) {
    return false;
  }

  if (u.redakcniPolozkaId === null) {
    if (
      typeof u.rucniPoziceVDni !== "number" ||
      !Number.isInteger(u.rucniPoziceVDni) ||
      u.rucniPoziceVDni < 0
    ) {
      return false;
    }
  } else if (typeof u.redakcniPolozkaId === "string") {
    if (u.redakcniPolozkaId.trim().length === 0) {
      return false;
    }
    if (u.rucniPoziceVDni !== null) {
      return false;
    }
  } else {
    return false;
  }

  if (u.stavSchvaleni !== undefined && !jeBranaStavSchvaleni(u.stavSchvaleni)) {
    return false;
  }

  if (
    u.scanKlic !== undefined &&
    u.scanKlic !== null &&
    (typeof u.scanKlic !== "string" || u.scanKlic.trim().length === 0)
  ) {
    return false;
  }

  if (
    u.zdrojIdentita !== undefined &&
    u.zdrojIdentita !== null &&
    (typeof u.zdrojIdentita !== "string" ||
      u.zdrojIdentita.trim().length === 0)
  ) {
    return false;
  }

  if (u.typZdroje !== undefined && u.typZdroje !== "RYCHLY") {
    return false;
  }

  if (u.redakcneUpravenaPole !== undefined) {
    if (!Array.isArray(u.redakcneUpravenaPole)) {
      return false;
    }
    if (!u.redakcneUpravenaPole.every((p) => typeof p === "string")) {
      return false;
    }
  }

  return true;
}

function normalizovatUdalostZBlobu(hodnota: unknown): BranaKonkretniUdalost {
  const u = hodnota as Record<string, unknown>;
  const redakcniPolozkaId =
    u.redakcniPolozkaId === null
      ? null
      : (u.redakcniPolozkaId as string).trim();
  const scanKlic =
    typeof u.scanKlic === "string" && u.scanKlic.trim().length > 0
      ? u.scanKlic.trim()
      : undefined;
  const zdrojIdentita =
    typeof u.zdrojIdentita === "string" && u.zdrojIdentita.trim().length > 0
      ? u.zdrojIdentita.trim()
      : undefined;
  const typZdroje = u.typZdroje === "RYCHLY" ? ("RYCHLY" as const) : undefined;
  const redakcneUpravenaPole = normalizovatRedakcneUpravenaPoleZBlobu(
    u.redakcneUpravenaPole,
  );
  const jazyk = normalizovatVerejnaJazykovaPoleZBlobu(u);
  const verejnaPole = jazyk.ok ? jazyk.pole : {};
  return {
    id: (u.id as string).trim(),
    redakcniPolozkaId,
    datumOd: u.datumOd as string,
    datumDo: u.datumDo as string,
    cas: u.cas as string,
    mistoNeboTyp: u.mistoNeboTyp as string,
    nazev: u.nazev as string,
    rucniPoziceVDni:
      redakcniPolozkaId === null ? (u.rucniPoziceVDni as number) : null,
    stavSchvaleni: normalizovatStavSchvaleni(u.stavSchvaleni),
    ...poleZobrazitVeVyhleduProUlozeni(redakcniPolozkaId, u.zobrazitVeVyhledu),
    ...polePouzeDnesProUlozeni(redakcniPolozkaId, u.pouzeDnes),
    ...(scanKlic !== undefined ? { scanKlic } : {}),
    ...(zdrojIdentita !== undefined ? { zdrojIdentita } : {}),
    ...(typZdroje !== undefined ? { typZdroje } : {}),
    ...verejnaPole,
    ...(redakcneUpravenaPole !== undefined
      ? { redakcneUpravenaPole }
      : {}),
  };
}

function parsovatDokument(
  parsed: unknown,
): BranaKonkretniUdalostiDokument | null {
  if (!parsed || typeof parsed !== "object") {
    return null;
  }
  const data = parsed as Record<string, unknown>;
  if (data.verzeUloziste !== VERZE_ULOZISTE) {
    return null;
  }
  if (typeof data.posledniScanDokoncen !== "boolean") {
    return null;
  }
  if (!Array.isArray(data.udalosti)) {
    return null;
  }
  if (!data.udalosti.every(jeUdalostZBlobu)) {
    return null;
  }
  return {
    verzeUloziste: VERZE_ULOZISTE,
    posledniScanDokoncen: data.posledniScanDokoncen,
    udalosti: data.udalosti.map(normalizovatUdalostZBlobu),
  };
}

async function nacistTextZPrivateBlob(): Promise<BlobCteniTextu> {
  const volby = ziskatVolbyBranaAdminBlob();

  if (!volby.token) {
    throw new Error("Chybí BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.");
  }

  try {
    const vysledek = await get(BRANA_KONKRETNI_UDALOSTI_BLOB_CESTA, {
      access: "private",
      ...volby,
    });

    if (vysledek === null) {
      return { stav: "neexistuje" };
    }

    if (!vysledek.stream) {
      throw new Error("Blob get vrátil odpověď bez použitelného streamu.");
    }

    const text = await new Response(vysledek.stream).text();
    return { stav: "ok", text };
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return { stav: "neexistuje" };
    }
    throw error;
  }
}

async function nacistDokumentSEtagProZapis(): Promise<BlobCteniProZapis> {
  const volby = ziskatVolbyBranaAdminBlob();

  if (!volby.token) {
    throw new Error("Chybí BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.");
  }

  let etag: string;
  try {
    const meta = await head(BRANA_KONKRETNI_UDALOSTI_BLOB_CESTA, volby);
    if (typeof meta.etag !== "string" || meta.etag.length === 0) {
      throw new Error(
        "Nelze bezpečně uložit: Blob HEAD nevrátil etag. Nic nebylo změněno.",
      );
    }
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return { stav: "neexistuje" };
    }
    throw error;
  }

  try {
    const vysledek = await get(BRANA_KONKRETNI_UDALOSTI_BLOB_CESTA, {
      access: "private",
      useCache: false,
      ...volby,
    });

    if (vysledek === null || !vysledek.stream) {
      throw new Error("Blob zmizel mezi HEAD a GET. Nic nebylo uloženo.");
    }

    const text = await new Response(vysledek.stream).text();

    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch (error) {
      zalogovatChybuCteni("neplatný JSON při zápisu", error);
      throw new Error(BRANA_KONKRETNI_UDALOSTI_CHYBA_CTENI);
    }

    const dokument = parsovatDokument(parsed);
    if (!dokument) {
      throw new Error(BRANA_KONKRETNI_UDALOSTI_CHYBA_CTENI);
    }

    return { stav: "ok", dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      throw new Error("Blob zmizel mezi HEAD a GET. Nic nebylo uloženo.");
    }
    throw error;
  }
}

async function ulozitDokumentSIfMatch(
  dokument: BranaKonkretniUdalostiDokument,
  etag: string | null,
): Promise<void> {
  const volby = ziskatVolbyBranaAdminBlob();

  if (!volby.token) {
    throw new Error(
      "Nelze uložit konkrétní události: chybí BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  await put(
    BRANA_KONKRETNI_UDALOSTI_BLOB_CESTA,
    JSON.stringify(dokument, null, 2),
    {
      ...volby,
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 0,
      ...(etag !== null ? { ifMatch: etag } : {}),
    },
  );
}

async function zmenitDokumentAtomicky<T>(
  mutator: (
    dokument: BranaKonkretniUdalostiDokument,
  ) => BranaDokumentMutace<BranaKonkretniUdalostiDokument, T>,
): Promise<T> {
  return zmenitDokumentAtomickySIo(
    {
      nacist: nacistDokumentSEtagProZapis,
      vychoziDokument,
      validovat: (dokument) => parsovatDokument(dokument),
      ulozit: ulozitDokumentSIfMatch,
      jePreconditionChyba: (error) =>
        error instanceof BlobPreconditionFailedError,
    },
    mutator,
  );
}

/**
 * Načte ruční konkrétní události a stav posledního scanu.
 * - Objekt neexistuje → prázdný seznam, scan nedokončen (Blob se nevytváří).
 * - Jiná chyba → ok: false.
 */
export async function nacistKonkretniUdalosti(): Promise<NacistKonkretniUdalostiVysledek> {
  noStore();

  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    zalogovatChybuCteni(
      "chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN",
    );
    return { ok: false };
  }

  try {
    const cteni = await nacistTextZPrivateBlob();

    if (cteni.stav === "neexistuje") {
      const prazdny = vychoziDokument();
      return {
        ok: true,
        posledniScanDokoncen: prazdny.posledniScanDokoncen,
        udalosti: prazdny.udalosti,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(cteni.text) as unknown;
    } catch (error) {
      zalogovatChybuCteni("neplatný JSON v Blob dokumentu", error);
      return { ok: false };
    }

    const dokument = parsovatDokument(parsed);
    if (!dokument) {
      zalogovatChybuCteni("Blob dokument neprošel validací");
      return { ok: false };
    }

    return {
      ok: true,
      posledniScanDokoncen: dokument.posledniScanDokoncen,
      udalosti: dokument.udalosti,
    };
  } catch (error) {
    zalogovatChybuCteni("selhání čtení PRIVATE Blobu", error);
    return { ok: false };
  }
}

/** Nastaví stav „poslední scan dokončen“ – bez falešného scanu Zdrojů. */
export async function nastavitPosledniScanDokoncen(
  dokoncen: boolean,
): Promise<void> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uložit stav scanu: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  await zmenitDokumentAtomicky((dokument) => {
    dokument.posledniScanDokoncen = dokoncen;
    return { typ: "zapsat", dokument, vysledek: undefined };
  });
}

/** Přidá jednu ruční konkrétní událost. Ukázková data se nezapisují. */
export async function pridatRucniKonkretniUdalost(
  vstup: unknown,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uložit událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const validace = validovatRucniUdalostVstup(vstup);
  if (!validace.ok) {
    throw new Error(validace.chyba);
  }

  return zmenitDokumentAtomicky((dokument) => {
    if (!dokument.posledniScanDokoncen) {
      throw new Error(
        "Ruční zápis je dostupný až po dokončení posledního scanu.",
      );
    }

    const nova: BranaKonkretniUdalost = {
      id: `rucni-${crypto.randomUUID()}`,
      ...validace.udalost,
    };

    dokument.udalosti = [...dokument.udalosti, nova];
    return { typ: "zapsat", dokument, vysledek: nova };
  });
}

/**
 * Aktualizuje jednu existující ruční událost podle id.
 * Při chybě čtení nic nezapisuje. Ukázková data a Redakční pořadí nemění.
 */
export async function upravitRucniKonkretniUdalost(
  id: string,
  vstup: unknown,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uložit událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const idTrim = typeof id === "string" ? id.trim() : "";
  if (!idTrim) {
    throw new Error("Chybí id události.");
  }

  const validace = validovatRucniUdalostVstup(vstup);
  if (!validace.ok) {
    throw new Error(validace.chyba);
  }

  return zmenitDokumentAtomicky((dokument) => {
    if (!dokument.posledniScanDokoncen) {
      throw new Error(
        "Ruční zápis je dostupný až po dokončení posledního scanu.",
      );
    }

    const index = dokument.udalosti.findIndex((u) => u.id === idTrim);
    if (index < 0) {
      throw new Error("Ruční událost nebyla nalezena.");
    }

    const aktualizovana: BranaKonkretniUdalost = {
      id: idTrim,
      ...validace.udalost,
    };

    const noveUdalosti = dokument.udalosti.slice();
    noveUdalosti[index] = aktualizovana;
    dokument.udalosti = noveUdalosti;

    return { typ: "zapsat", dokument, vysledek: aktualizovana };
  });
}

/**
 * Odstraní jednu ruční událost podle id.
 * Při chybě čtení nic nezapisuje.
 */
export async function smazatRucniKonkretniUdalost(id: string): Promise<void> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze smazat událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const idTrim = typeof id === "string" ? id.trim() : "";
  if (!idTrim) {
    throw new Error("Chybí id události.");
  }

  await zmenitDokumentAtomicky((dokument) => {
    if (!dokument.posledniScanDokoncen) {
      throw new Error(
        "Ruční zápis je dostupný až po dokončení posledního scanu.",
      );
    }

    const pred = dokument.udalosti.length;
    const noveUdalosti = dokument.udalosti.filter((u) => u.id !== idTrim);
    if (noveUdalosti.length === pred) {
      throw new Error("Ruční událost nebyla nalezena.");
    }

    dokument.udalosti = noveUdalosti;
    return { typ: "zapsat", dokument, vysledek: undefined };
  });
}

/**
 * Schválí jednu persistovanou konkrétní událost:
 * CEKA_NA_SCHVALENI → SCHVALENO.
 * Mění pouze stavSchvaleni. Ukázková data neřeší (nejsou v Blobu).
 * Již SCHVALENO → bez zápisu, vrátí stávající záznam.
 */
export async function schvalitKonkretniUdalost(
  id: string,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze schválit událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const idTrim = typeof id === "string" ? id.trim() : "";
  if (!idTrim) {
    throw new Error("Chybí id události.");
  }

  return zmenitDokumentAtomicky((dokument) => {
    const index = dokument.udalosti.findIndex((u) => u.id === idTrim);
    if (index < 0) {
      throw new Error("Událost nebyla nalezena.");
    }

    const existujici = dokument.udalosti[index];
    if (existujici.stavSchvaleni === "SCHVALENO") {
      return { typ: "bezZmeny", vysledek: existujici };
    }
    if (existujici.stavSchvaleni !== "CEKA_NA_SCHVALENI") {
      throw new Error("Událost nelze schválit.");
    }

    const schvalena: BranaKonkretniUdalost = {
      ...existujici,
      stavSchvaleni: "SCHVALENO",
    };

    const noveUdalosti = dokument.udalosti.slice();
    noveUdalosti[index] = schvalena;
    dokument.udalosti = noveUdalosti;

    return { typ: "zapsat", dokument, vysledek: schvalena };
  });
}

/**
 * Hromadně schválí explicitní seznam ID: CEKA_NA_SCHVALENI → SCHVALENO.
 * Fail-closed: jakékoli neplatné ID → žádný zápis.
 * scanKlic není podmínkou. Nemění +21 ani jiná stavová pole.
 */
export async function schvalitKontroluKonkretnichUdalosti(
  ids: readonly string[],
): Promise<{ pocetSchvalenych: number }> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze schválit kontrolu: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const unikani: string[] = [];
  const videna = new Set<string>();
  for (const surove of ids) {
    if (typeof surove !== "string") {
      throw new Error("Neplatné id v dávce. Nic nebylo uloženo.");
    }
    const idTrim = surove.trim();
    if (!idTrim) {
      throw new Error("Neplatné id v dávce. Nic nebylo uloženo.");
    }
    if (videna.has(idTrim)) {
      continue;
    }
    videna.add(idTrim);
    unikani.push(idTrim);
  }

  if (unikani.length === 0) {
    throw new Error("Chybí id událostí ke schválení.");
  }

  return zmenitDokumentAtomicky((dokument) => {
    const podleId = new Map(dokument.udalosti.map((u) => [u.id, u] as const));
    const indexyKeSchvaleni: number[] = [];

    for (const id of unikani) {
      const existujici = podleId.get(id);
      if (!existujici) {
        throw new Error(
          "Kontrolu nelze schválit: některá událost nebyla nalezena. Nic nebylo uloženo.",
        );
      }
      const duvod = duvodZamitnutiUdalostiProSchvalitKontrolu(existujici);
      if (duvod) {
        throw new Error(duvod);
      }
      const index = dokument.udalosti.findIndex((u) => u.id === id);
      if (index < 0) {
        throw new Error(
          "Kontrolu nelze schválit: některá událost nebyla nalezena. Nic nebylo uloženo.",
        );
      }
      indexyKeSchvaleni.push(index);
    }

    const noveUdalosti = dokument.udalosti.slice();
    for (const index of indexyKeSchvaleni) {
      noveUdalosti[index] = {
        ...noveUdalosti[index],
        stavSchvaleni: "SCHVALENO",
      };
    }
    dokument.udalosti = noveUdalosti;

    return {
      typ: "zapsat",
      dokument,
      vysledek: { pocetSchvalenych: indexyKeSchvaleni.length },
    };
  });
}

/**
 * Upraví obsah automatické CEKA nebo SCHVALENO události se stabilním scanKlic.
 * Zachová id, redakcniPolozkaId, scanKlic, rucniPoziceVDni=null a stávající stavSchvaleni.
 * Bez scanKlic → fail-closed (úprava by rozbila obsahový fallback dedup).
 */
export async function upravitAutomatickouCekaUdalost(
  id: string,
  vstup: unknown,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uložit událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const idTrim = typeof id === "string" ? id.trim() : "";
  if (!idTrim) {
    throw new Error("Chybí id události.");
  }

  const validace = validovatAutomatickouCekaUpravuVstup(vstup);
  if (!validace.ok) {
    throw new Error(validace.chyba);
  }

  return zmenitDokumentAtomicky((dokument) => {
    const index = dokument.udalosti.findIndex((u) => u.id === idTrim);
    if (index < 0) {
      throw new Error("Událost nebyla nalezena.");
    }

    const existujici = dokument.udalosti[index];
    if (existujici.redakcniPolozkaId === null) {
      throw new Error("Ruční událost nelze upravit touto cestou.");
    }
    if (
      existujici.stavSchvaleni !== "CEKA_NA_SCHVALENI" &&
      existujici.stavSchvaleni !== "SCHVALENO"
    ) {
      throw new Error(
        "Upravit lze pouze čekající nebo schválenou automatickou událost.",
      );
    }
    if (
      typeof existujici.scanKlic !== "string" ||
      existujici.scanKlic.length === 0
    ) {
      throw new Error(
        "Tuto starší automatickou událost nelze bezpečně upravit (chybí scanKlic).",
      );
    }

    const upravena = aplikovatUpravuAutomatickeUdalosti(
      existujici,
      validace.uprava,
    );

    const noveUdalosti = dokument.udalosti.slice();
    noveUdalosti[index] = upravena;
    dokument.udalosti = noveUdalosti;

    return { typ: "zapsat", dokument, vysledek: upravena };
  });
}

/**
 * Vyřadí automatickou CEKA nebo SCHVALENO událost → VYRAZENO.
 * Zachová id, redakcniPolozkaId, scanKlic (pokud je) a obsah.
 * Záznam zůstává v Blobu kvůli dedupu.
 */
export async function vyrazitAutomatickouCekaUdalost(
  id: string,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze vyřadit událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const idTrim = typeof id === "string" ? id.trim() : "";
  if (!idTrim) {
    throw new Error("Chybí id události.");
  }

  return zmenitDokumentAtomicky((dokument) => {
    const index = dokument.udalosti.findIndex((u) => u.id === idTrim);
    if (index < 0) {
      throw new Error("Událost nebyla nalezena.");
    }

    const existujici = dokument.udalosti[index];
    if (existujici.redakcniPolozkaId === null) {
      throw new Error("Ruční událost nelze vyřadit touto cestou.");
    }
    if (
      existujici.stavSchvaleni !== "CEKA_NA_SCHVALENI" &&
      existujici.stavSchvaleni !== "SCHVALENO"
    ) {
      throw new Error(
        "Vyřadit lze pouze čekající nebo schválenou automatickou událost.",
      );
    }

    const vyrazena: BranaKonkretniUdalost = {
      ...existujici,
      rucniPoziceVDni: null,
      stavSchvaleni: "VYRAZENO",
    };

    const noveUdalosti = dokument.udalosti.slice();
    noveUdalosti[index] = vyrazena;
    dokument.udalosti = noveUdalosti;

    return { typ: "zapsat", dokument, vysledek: vyrazena };
  });
}

/**
 * Jednorázově fyzicky odstraní automatickou CEKA/SCHVALENO událost podle id.
 * Nezůstane VYRAZENO ani jiný otisk. Nemění schvalenoDoIso ani scan razítka.
 */
export async function skrytAutomatickouKonkretniUdalost(
  id: string,
): Promise<BranaKonkretniUdalost> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze skrýt událost: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  return zmenitDokumentAtomicky((dokument) => {
    const vysledek = skrytAutomatickouKonkretniUdalostZeSeznamu(
      dokument.udalosti,
      id,
    );
    if (!vysledek.ok) {
      throw new Error(vysledek.chyba);
    }

    dokument.udalosti = vysledek.udalosti;
    return { typ: "zapsat", dokument, vysledek: vysledek.skryta };
  });
}

/**
 * Append / in-place update automatických událostí ze scanu ve stavu CEKA_NA_SCHVALENI.
 * Jedno načtení → zdrojIdentita match / scanKlic fallback → jeden put.
 * Nemění posledniScanDokoncen.
 * Při chybě čtení nebo žádné změně nic nezapisuje.
 */
async function pridatCekajiciAutomatickeUdalostiZeScanuJadro(
  kandidati: readonly BranaScanAutomatickaUdalostVstup[],
): Promise<PridatCekajiciZeScanuVysledek> {
  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uložit výsledek scanu: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  return zmenitDokumentAtomicky((dokument) => {
    const dnesIso = dnesIsoVPraze();
    const { udalosti, vysledek, zmena } = aplikovatScanKandidatyNaUdalosti(
      dokument.udalosti,
      kandidati,
      dnesIso,
      jeUdalostCelaMinula,
    );

    if (!zmena) {
      return { typ: "bezZmeny", vysledek };
    }

    dokument.udalosti = udalosti;
    return { typ: "zapsat", dokument, vysledek };
  });
}

/**
 * Append automatických událostí ze scanu ve stavu CEKA_NA_SCHVALENI.
 * Jedno načtení → deduplikace → validace → jeden put.
 * Nemění posledniScanDokoncen (ruční scan jednoho zdroje ≠ konec redakční fáze).
 * Při chybě čtení nebo žádné nové události nic nezapisuje.
 */
export async function pridatCekajiciAutomatickeUdalostiZeScanu(
  kandidati: readonly BranaScanAutomatickaUdalostVstup[],
): Promise<PridatCekajiciZeScanuVysledek> {
  if (!(await jeAdminPrihlasen())) {
    throw new Error("Nejste přihlášeni.");
  }

  return pridatCekajiciAutomatickeUdalostiZeScanuJadro(kandidati);
}

/**
 * Stejný append CEKA_NA_SCHVALENI pro důvěryhodný scheduler (po ověření CRON_SECRET).
 * Bez admin session. Nemění posledniScanDokoncen. Žádný push.
 */
export async function pridatCekajiciAutomatickeUdalostiZeScanuProScheduler(
  kandidati: readonly BranaScanAutomatickaUdalostVstup[],
): Promise<PridatCekajiciZeScanuVysledek> {
  return pridatCekajiciAutomatickeUdalostiZeScanuJadro(kandidati);
}

export type BranaUklidMinulychUdalostiVysledek = {
  odstraneno: number;
  zustalo: number;
};

/**
 * Denní úklid: odstraní z udalosti[] všechny záznamy s posledním platným dnem
 * před dneškem (Europe/Prague). Stav schválení nerozhoduje.
 * PUT jen při skutečné změně. Idempotentní. Pro scheduler (CRON_SECRET).
 */
export async function uklidMinulychKonkretnichUdalostiProScheduler(
  okamzik: Date = new Date(),
): Promise<BranaUklidMinulychUdalostiVysledek> {
  if (!maBranaAdminBlobKonfiguraci()) {
    throw new Error(
      "Nelze uklidit události: chybí BLOB_BRANA_ADMIN_STORE_ID nebo BLOB_BRANA_ADMIN_READ_WRITE_TOKEN.",
    );
  }

  const dnesIso = dnesIsoVPraze(okamzik);

  return zmenitDokumentAtomicky((dokument) => {
    const pred = dokument.udalosti.length;
    const zachovane = dokument.udalosti.filter(
      (u) => !jeUdalostCelaMinula(u, dnesIso),
    );

    if (zachovane.length === pred) {
      return {
        typ: "bezZmeny",
        vysledek: { odstraneno: 0, zustalo: pred },
      };
    }

    dokument.udalosti = zachovane;
    return {
      typ: "zapsat",
      dokument,
      vysledek: {
        odstraneno: pred - zachovane.length,
        zustalo: zachovane.length,
      },
    };
  });
}
