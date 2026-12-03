import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, put } from "@/lib/blob-sit";
import { validovatNaKoleDokument, type NaKoleDokument } from "@/lib/na-kole/model";
import { zaznamenatNaKoleHistorii } from "@/lib/na-kole/historie/blob";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { NA_KOLE_CESTA_DOKUMENTU } from "./cesta";
import { jeKonfliktZapisuNaKole, jeNejasnyZapisNaKole } from "./klasifikace";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "./smycka";
import type { NaKolePrikaz } from "./prikazy";
import type { NacteniNaKoleDokumentu, VysledekNaKoleZapisu } from "./vysledky";

/**
 * Jediné napojení dokumentu NA KOLE na Blob.
 * Mimo testovací běh větve na-kole-etapa-1 síť nevolá.
 * V testovacím běhu jde volání přes pojistku, která pustí jen brana-na-kole-test.
 * Token se sem nepředává.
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

/** Načtení, které později použije administrace. Veřejné API to nevolá. */
export async function nacistUlozenyNaKoleDokument(): Promise<NacteniNaKoleDokumentu> {
  return nacistZTestovacihoUloziste();
}

/** Zápis, který později použije administrace. Veřejný endpoint to nevolá. */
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
