import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, put } from "@/lib/blob-sit";
import { validovatNaKoleDokument, type NaKoleDokument } from "@/lib/na-kole/model";
import {
  zaznamenatNaKoleHistorii,
  zaznamenatNaKoleHistoriiProSpravu,
} from "@/lib/na-kole/historie/blob";
import { jeNaKoleTestovaciBeh, volbySoukromehoUlozisteNaKole } from "@/lib/na-kole/pojistka-blob";
import { NA_KOLE_CESTA_DOKUMENTU } from "./cesta";
import { nacistSoukromyDokumentMist } from "./cteni-mist";
import { jeKonfliktZapisuNaKole, jeNejasnyZapisNaKole } from "./klasifikace";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "./smycka";
import type { NaKolePrikaz } from "./prikazy";
import type { NacteniNaKoleDokumentu, VysledekNaKoleZapisu } from "./vysledky";

/**
 * Napojení dokumentu NA KOLE na Blob.
 * Záloha a ověření odkazu zůstávají na testovacím čtení a zápisu.
 * Správa míst bere volby ze společné funkce. Veřejné čtení jen head a get.
 */

class UlozisteMimoTestError extends Error {
  constructor() {
    super("Úložiště NA KOLE je dostupné jen v testovacím běhu. Nic nebylo uloženo.");
    this.name = "UlozisteMimoTestError";
  }
}

function vyzadovatTestovaciBeh(): void {
  if (!jeNaKoleTestovaciBeh()) throw new UlozisteMimoTestError();
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function nacistZTestovacihoUloziste(): Promise<NacteniNaKoleDokumentu> {
  noStore();
  try {
    vyzadovatTestovaciBeh();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(NA_KOLE_CESTA_DOKUMENTU, {});
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") {
      return { stav: "nedostupne" };
    }
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(NA_KOLE_CESTA_DOKUMENTU, {
      access: "private",
      useCache: false,
    });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const validace = validovatNaKoleDokument(parsed);
    if (!validace.ok) return { stav: "neplatny", etag };
    return { stav: "platny", dokument: validace.dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitDoTestovacihoUloziste(
  dokument: NaKoleDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  vyzadovatTestovaciBeh();
  const vysledek = await put(NA_KOLE_CESTA_DOKUMENTU, JSON.stringify(dokument), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

export function vytvoritBlobUlozisteNaKole(): NaKoleUlozisteIo {
  return {
    nacist: nacistZTestovacihoUloziste,
    ulozit: ulozitDoTestovacihoUloziste,
  };
}

/** Načtení pro zálohu a ověření odkazu. Administrace míst ho nevolá. */
export async function nacistUlozenyNaKoleDokument(): Promise<NacteniNaKoleDokumentu> {
  return nacistZTestovacihoUloziste();
}

async function nacistDokumentMistDleProstredi(): Promise<NacteniNaKoleDokumentu> {
  noStore();
  return nacistSoukromyDokumentMist({
    volby: volbySoukromehoUlozisteNaKole,
    head: (cesta, volby) => head(cesta, volby),
    get: (cesta, volby) => get(cesta, volby),
    jeNenalezeno: (error) => error instanceof BlobNotFoundError,
  });
}

async function ulozitDokumentMistDleProstredi(
  dokument: NaKoleDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  const volby = volbySoukromehoUlozisteNaKole();
  const vysledek = await put(NA_KOLE_CESTA_DOKUMENTU, JSON.stringify(dokument), {
    ...volby,
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

/** Čtení a zápis dokumentu míst pro administraci. Záloha ho nevolá. */
export function vytvoritBlobUlozisteNaKoleProSpravu(): NaKoleUlozisteIo {
  return {
    nacist: nacistDokumentMistDleProstredi,
    ulozit: ulozitDokumentMistDleProstredi,
  };
}

/** Načtení dokumentu míst pro administraci. Nezapisuje. */
export async function nacistDokumentMistProSpravu(): Promise<NacteniNaKoleDokumentu> {
  return nacistDokumentMistDleProstredi();
}

/** Veřejné čtení dokumentu míst. Nezapisuje. */
export async function nacistDokumentMistProVerejneCteni(): Promise<NacteniNaKoleDokumentu> {
  noStore();
  return nacistSoukromyDokumentMist({
    volby: volbySoukromehoUlozisteNaKole,
    head: (cesta, volby) => head(cesta, volby),
    get: (cesta, volby) => get(cesta, volby),
    jeNenalezeno: (error) => error instanceof BlobNotFoundError,
  });
}

/** Zápis přes testovací úložiště. Administrace míst ho nevolá. */
export async function ulozitNaKolePrikaz(prikaz: NaKolePrikaz): Promise<VysledekNaKoleZapisu> {
  return provestNaKolePrikaz(
    vytvoritBlobUlozisteNaKole(),
    prikaz,
    {
      jeKonfliktZapisu: jeKonfliktZapisuNaKole,
      jeNejasnyZapis: jeNejasnyZapisNaKole,
    },
    { zaznamenat: zaznamenatNaKoleHistorii },
  );
}

/** Úprava místa a Výběru. Historii připisuje až po potvrzeném zápisu místa. */
export async function ulozitNaKolePrikazProSpravu(prikaz: NaKolePrikaz): Promise<VysledekNaKoleZapisu> {
  return provestNaKolePrikaz(
    vytvoritBlobUlozisteNaKoleProSpravu(),
    prikaz,
    {
      jeKonfliktZapisu: jeKonfliktZapisuNaKole,
      jeNejasnyZapis: jeNejasnyZapisNaKole,
    },
    { zaznamenat: zaznamenatNaKoleHistoriiProSpravu },
  );
}
