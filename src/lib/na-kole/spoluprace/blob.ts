import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, put } from "@/lib/blob-sit";
import { jeNaKoleTestovaciBeh, volbySoukromehoUlozisteNaKole } from "@/lib/na-kole/pojistka-blob";
import type { SpolupraceIo } from "./smycka";
import type { CteniSpoluprace } from "./smycka";
import { SPOLUPRACE_CESTA } from "./typy";
import type { SpolupraceDokument } from "./typy";
import { validovatSpolupraci } from "./validace";

/**
 * Napojení dokumentu spolupráce na soukromé úložiště NA KOLE.
 * Kontakty, odkazy a zálohy zůstávají na testovacím vstupu.
 * Životní cyklus místa pro správu bere volby ze společné funkce.
 */

class UlozisteMimoTestError extends Error {
  constructor() {
    super("Úložiště spolupráce je dostupné jen v testovacím běhu. Nic nebylo uloženo.");
    this.name = "UlozisteMimoTestError";
  }
}

function vyzadovatTestovaciBeh(): void {
  if (!jeNaKoleTestovaciBeh()) throw new UlozisteMimoTestError();
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function nacistZTestovacihoUloziste(): Promise<CteniSpoluprace> {
  noStore();
  try {
    vyzadovatTestovaciBeh();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(SPOLUPRACE_CESTA, {});
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(SPOLUPRACE_CESTA, { access: "private", useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const validace = validovatSpolupraci(parsed);
    if (!validace.ok) return { stav: "neplatny", etag };
    return { stav: "platny", dokument: validace.dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitDoTestovacihoUloziste(
  dokument: SpolupraceDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  vyzadovatTestovaciBeh();
  const vysledek = await put(SPOLUPRACE_CESTA, JSON.stringify(dokument), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

export function vytvoritBlobSpoluprace(): SpolupraceIo {
  return {
    nacist: nacistZTestovacihoUloziste,
    ulozit: ulozitDoTestovacihoUloziste,
  };
}

/** Správa podle společných voleb. */
async function nacistSpolupraciDleProstredi(): Promise<CteniSpoluprace> {
  noStore();
  let volby: ReturnType<typeof volbySoukromehoUlozisteNaKole>;
  try {
    volby = volbySoukromehoUlozisteNaKole();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(SPOLUPRACE_CESTA, volby);
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(SPOLUPRACE_CESTA, { ...volby, useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const validace = validovatSpolupraci(parsed);
    if (!validace.ok) return { stav: "neplatny", etag };
    return { stav: "platny", dokument: validace.dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitSpolupraciDleProstredi(
  dokument: SpolupraceDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  const volby = volbySoukromehoUlozisteNaKole();
  const vysledek = await put(SPOLUPRACE_CESTA, JSON.stringify(dokument), {
    ...volby,
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

/** Životní cyklus místa. Kontakty, odkazy a zálohy ho nevolají. */
export function vytvoritBlobSpolupraceProSpravu(): SpolupraceIo {
  return {
    nacist: nacistSpolupraciDleProstredi,
    ulozit: ulozitSpolupraciDleProstredi,
  };
}
