import "server-only";

import { get, head, put } from "@/lib/blob-sit";
import { unstable_noStore as noStore } from "next/cache";
import type { UlozisteDat } from "./uloziste-dat";
import { normalizovatUloziste } from "./uloziste-normalizace";
import { ziskatBlobStoreId, ziskatVolbyBlobAsync } from "./env-blob";
import {
  jePreruseni,
  volbyFetchSSignalem,
  volbyGetSSignalem,
  vyzadovatPokracovani,
} from "./signal-cteni";

/** Cesta k metadata JSON v Blob úložišti */
export const BLOB_CESTA_METADATA = "data/uloziste.json";

const PRAZDNA_DATA: UlozisteDat = {
  polozky: [],
  metriky: [],
  pushOdbery: [],
};

export interface VolbyCteniBlob {
  /** Po zápisu – obejde CDN cache pro spolehlivé ověření */
  bypassCache?: boolean;
  /**
   * Čtení pro ověření zápisu.
   * Nejdřív `get({ useCache: false })`. Veřejná CDN URL se nepoužije.
   * U veřejného blobu knihovna tento příznak může ignorovat; potvrzení
   * zápisu proto stojí na etagu z `put` a `head`, ne na tomto těle.
   */
  bezVerejneCache?: boolean;
  /** Přeruší get() i veřejný fetch. Bez signálu zůstává dosavadní volání. */
  signal?: AbortSignal;
}

/** Veřejná URL metadat – čtení bez autentizovaného Blob get() */
function sestavitVerejneUrlMetadata(): string {
  const storeId = ziskatBlobStoreId();
  if (!storeId) {
    throw new Error(
      "Chybí BLOB_STORE_ID – nelze načíst metadata z Blob. Nastavte ji ve Vercel → Storage → Blob."
    );
  }

  return `https://${storeId}.public.blob.vercel-storage.com/${BLOB_CESTA_METADATA}`;
}

async function nacistTextZBlobGet(
  pathname: string,
  volby: { storeId?: string; token?: string; oidcToken?: string },
  useCache?: boolean,
  signal?: AbortSignal,
): Promise<string | null> {
  vyzadovatPokracovani(signal);
  const vysledek = await get(
    pathname,
    volbyGetSSignalem(
      {
        access: "public" as const,
        ...volby,
        ...(useCache === false ? { useCache: false as const } : {}),
      },
      signal,
    ),
  );

  if (!vysledek?.stream) {
    return null;
  }

  return new Response(vysledek.stream).text();
}

/** Stáhne metadata přes veřejnou URL (bez Bearer tokenu) */
async function stahnoutMetadataVerejne(
  url: string,
  bypassCache: boolean,
  signal?: AbortSignal,
): Promise<string | null> {
  vyzadovatPokracovani(signal);
  const fetchUrl = bypassCache
    ? `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    : url;

  const odpoved = await fetch(
    fetchUrl,
    volbyFetchSSignalem(
      {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      },
      signal,
    ),
  );

  if (odpoved.status === 404) {
    return null;
  }

  if (!odpoved.ok) {
    throw new Error(
      `Metadata Blob se nepodařilo načíst (HTTP ${odpoved.status})`
    );
  }

  return odpoved.text();
}

function parsovatMetadata(text: string | null): UlozisteDat {
  if (!text?.trim()) {
    return structuredClone(PRAZDNA_DATA);
  }

  try {
    return normalizovatUloziste(JSON.parse(text) as UlozisteDat);
  } catch {
    throw new Error(
      "Metadata v Blob jsou poškozená (neplatný JSON). Obnovte zálohu nebo opravte soubor data/uloziste.json."
    );
  }
}

/** Načte data z Vercel Blob – autentizované get() nebo veřejný fetch bez CDN cache */
export async function nacistDataBlob(
  oidcZHeaderu?: string | null,
  volbyCteni?: VolbyCteniBlob
): Promise<UlozisteDat> {
  noStore();

  const bypassCache = volbyCteni?.bypassCache ?? true;
  const bezVerejneCache = volbyCteni?.bezVerejneCache === true;
  const signal = volbyCteni?.signal;
  const volby = await ziskatVolbyBlobAsync(oidcZHeaderu);
  vyzadovatPokracovani(signal);

  if (bezVerejneCache) {
    if (!volby.token && !volby.oidcToken) {
      throw new Error(
        "Aktuální metadata vyžadují autentizaci k Blobu. Veřejná cache se pro ověření zápisu nepoužije."
      );
    }

    try {
      const cerstvy = await nacistTextZBlobGet(
        BLOB_CESTA_METADATA,
        volby,
        false,
        signal,
      );
      if (cerstvy !== null) return parsovatMetadata(cerstvy);
    } catch (error) {
      if (jePreruseni(error, signal)) throw error;
      // useCache: false u veřejného blobu nemusí projít – běžné get() stále bez veřejné URL
    }

    const text = await nacistTextZBlobGet(BLOB_CESTA_METADATA, volby, undefined, signal);
    if (text === null) {
      throw new Error("Metadata v Blob nebyla nalezena.");
    }
    return parsovatMetadata(text);
  }

  if (volby.token || volby.oidcToken) {
    try {
      const text = await nacistTextZBlobGet(
        BLOB_CESTA_METADATA,
        volby,
        undefined,
        signal,
      );
      if (text !== null) {
        return parsovatMetadata(text);
      }
    } catch (error) {
      if (jePreruseni(error, signal)) throw error;
      // Fallback na veřejný fetch níže
    }
  }

  try {
    const url = sestavitVerejneUrlMetadata();
    const text = await stahnoutMetadataVerejne(url, bypassCache, signal);
    return parsovatMetadata(text);
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("Nepodařilo se načíst data z Blob úložiště");
  }
}

/** Uloží data do Vercel Blob (autentizovaný put) a vrátí etag tohoto zápisu */
export async function ulozitDataBlob(
  data: UlozisteDat,
  oidcZHeaderu?: string | null
): Promise<string> {
  const volby = await ziskatVolbyBlobAsync(oidcZHeaderu);

  if (!volby.token && !volby.oidcToken) {
    throw new Error(
      "Nelze uložit do Blob: chybí autentizace. Nastavte BLOB_READ_WRITE_TOKEN ve Vercel → Storage → Blob → Tokens."
    );
  }

  const vysledek = await put(BLOB_CESTA_METADATA, JSON.stringify(data, null, 2), {
    ...volby,
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
  });

  if (!vysledek.etag) {
    throw new Error("Blob nevrátil etag zápisu metadat.");
  }

  return vysledek.etag;
}

/**
 * Aktuální etag metadat přes Blob API (`head`), ne přes veřejnou CDN.
 * Platí pro veřejný i soukromý blob v @vercel/blob 2.4.
 */
export async function etagMetadatJeAktualni(
  etag: string,
  oidcZHeaderu?: string | null
): Promise<boolean> {
  const volby = await ziskatVolbyBlobAsync(oidcZHeaderu);
  const hlavicka = await head(BLOB_CESTA_METADATA, volby);
  return hlavicka.etag === etag;
}

/** Stáhne metadata tak, jak je vidí veřejný web (veřejná URL, bez CDN cache) */
export async function nacistMetadataVerejne(): Promise<UlozisteDat> {
  noStore();
  const url = sestavitVerejneUrlMetadata();
  const text = await stahnoutMetadataVerejne(url, true);
  return parsovatMetadata(text);
}
