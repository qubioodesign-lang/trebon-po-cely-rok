import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, put } from "@/lib/blob-sit";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import type { SpolupraceIo } from "./smycka";
import type { CteniSpoluprace } from "./smycka";
import { SPOLUPRACE_CESTA } from "./typy";
import type { SpolupraceDokument } from "./typy";
import { validovatSpolupraci } from "./validace";

/**
 * Napojení dokumentu spolupráce na stejné testovací úložiště NA KOLE.
 * Mimo testovací běh větve na-kole-etapa-1 síť nevolá.
 * V testovacím běhu jde volání přes pojistku, která pustí jen brana-na-kole-test.
 * Token se sem nepředává. Soubor je soukromý.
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
