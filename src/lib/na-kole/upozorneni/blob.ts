import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, put } from "@/lib/blob-sit";
import { jeNaKoleTestovaciBeh, volbySoukromehoUlozisteNaKole } from "@/lib/na-kole/pojistka-blob";
import type { CteniUpozorneni, UpozorneniIo } from "./smycka";
import { UPOZORNENI_CESTA, type UpozorneniDokument } from "./typy";
import { validovatUpozorneni } from "./validace";

/**
 * Napojení nastavení upozornění na stejné testovací úložiště NA KOLE.
 * Mimo testovací běh větve na-kole-etapa-1 síť nevolá.
 * Soubor je soukromý. Token se sem nepředává.
 */

class UlozisteMimoTestError extends Error {
  constructor() {
    super("Nastavení upozornění NA KOLE je dostupné jen v testovacím běhu. Nic nebylo uloženo.");
    this.name = "UlozisteMimoTestError";
  }
}

function vyzadovatTestovaciBeh(): void {
  if (!jeNaKoleTestovaciBeh()) throw new UlozisteMimoTestError();
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function nacistZTestovacihoUloziste(): Promise<CteniUpozorneni> {
  noStore();
  try {
    vyzadovatTestovaciBeh();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(UPOZORNENI_CESTA, {});
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(UPOZORNENI_CESTA, { access: "private", useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const validace = validovatUpozorneni(parsed);
    if (!validace.ok) return { stav: "neplatny", etag };
    return { stav: "platny", dokument: validace.dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitDoTestovacihoUloziste(
  dokument: UpozorneniDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  vyzadovatTestovaciBeh();
  const vysledek = await put(UPOZORNENI_CESTA, JSON.stringify(dokument), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

export function vytvoritBlobUpozorneni(): UpozorneniIo {
  return {
    nacist: nacistZTestovacihoUloziste,
    ulozit: ulozitDoTestovacihoUloziste,
  };
}

/** Správa podle společných voleb. */
async function nacistDleProstredi(): Promise<CteniUpozorneni> {
  noStore();
  let volby: ReturnType<typeof volbySoukromehoUlozisteNaKole>;
  try {
    volby = volbySoukromehoUlozisteNaKole();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(UPOZORNENI_CESTA, volby);
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(UPOZORNENI_CESTA, { ...volby, useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const validace = validovatUpozorneni(parsed);
    if (!validace.ok) return { stav: "neplatny", etag };
    return { stav: "platny", dokument: validace.dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitDleProstredi(
  dokument: UpozorneniDokument,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  const volby = volbySoukromehoUlozisteNaKole();
  const vysledek = await put(UPOZORNENI_CESTA, JSON.stringify(dokument), {
    ...volby,
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 60,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

/** Roční termín pro přihlášenou správu. Automatický souhrn ho nevolá. */
export function vytvoritBlobUpozorneniProSpravu(): UpozorneniIo {
  return {
    nacist: nacistDleProstredi,
    ulozit: ulozitDleProstredi,
  };
}
