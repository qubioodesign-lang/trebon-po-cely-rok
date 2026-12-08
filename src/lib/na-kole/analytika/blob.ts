import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, list, put } from "@/lib/blob-sit";
import {
  jeNaKoleProdukcniBeh,
  jeNaKoleTestovaciBeh,
  volbySoukromehoUlozisteNaKole,
  type VolbySoukromehoUlozisteNaKole,
} from "@/lib/na-kole/pojistka-blob";
import { cistRozsah } from "./cteni";
import { cestaMesice, mesiceZNazvu } from "./prirazeni";
import type { MesicAnalytiky } from "./typy";
import { cistMesic } from "./validace";
import { sestavitZalohuZCteni, type VysledekZalohy } from "./zaloha";
import type { AnalytikaIo, CteniMesice } from "./zapis";

/**
 * Měsíční analytika v soukromém úložišti NA KOLE.
 * Náhled pojistka připne na testovací úložiště. Produkce dostane jen soukromé produkční volby.
 * Chybná konfigurace se zastaví. Kulturní úložiště se jako náhrada nevolá.
 */

class UlozisteMimoBehError extends Error {
  constructor() {
    super("Analytika NA KOLE se v tomto běhu neotevírá. Nic nebylo uloženo.");
    this.name = "UlozisteMimoBehError";
  }
}

function volbyAnalytiky(): VolbySoukromehoUlozisteNaKole {
  if (!jeNaKoleTestovaciBeh() && !jeNaKoleProdukcniBeh()) throw new UlozisteMimoBehError();
  return volbySoukromehoUlozisteNaKole();
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function nacistMesic(mesic: string): Promise<CteniMesice> {
  noStore();
  const cesta = cestaMesice(mesic);
  if (!cesta) return { stav: "nedostupne" };
  let volby: VolbySoukromehoUlozisteNaKole;
  try {
    volby = volbyAnalytiky();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(cesta, volby);
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(cesta, { ...volby, access: "private", useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await precistText(vysledek.stream);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny", etag };
    }
    const dokument = cistMesic(parsed, mesic);
    if (!dokument) return { stav: "neplatny", etag };
    return { stav: "platny", dokument, etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitMesic(
  mesic: string,
  dokument: MesicAnalytiky,
  etag: string | null,
): Promise<{ etag: string }> {
  noStore();
  const volby = volbyAnalytiky();
  const cesta = cestaMesice(mesic);
  const overeny = cistMesic(dokument, mesic);
  if (!cesta || !overeny) {
    throw new Error("Neplatný měsíc analytiky NA KOLE. Nic nebylo uloženo.");
  }

  const vysledek = await put(cesta, JSON.stringify(overeny), {
    ...volby,
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 0,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
  return { etag: vysledek.etag };
}

export function vytvoritBlobAnalytiky(): AnalytikaIo {
  return {
    nacist: nacistMesic,
    ulozit: ulozitMesic,
  };
}

export type VysledekPripravyZalohy =
  | { stav: "pripraveno"; zaloha: Extract<VysledekZalohy, { ok: true }>["zaloha"] }
  | { stav: "neuplna"; mesice: string[] }
  | { stav: "nedostupne" }
  | { stav: "mimoTest" };

async function nacistNazvy(): Promise<{ stav: "nacteno"; cesty: string[] } | { stav: "nedostupne" }> {
  noStore();
  let volby: VolbySoukromehoUlozisteNaKole;
  try {
    volby = volbyAnalytiky();
  } catch {
    return { stav: "nedostupne" };
  }
  try {
    const cesty: string[] = [];
    let cursor: string | undefined;
    do {
      const stranka = await list({ ...volby, prefix: "na-kole/analytika/", cursor });
      for (const blob of stranka.blobs) cesty.push(blob.pathname);
      cursor = stranka.hasMore ? stranka.cursor : undefined;
    } while (cursor);
    return { stav: "nacteno", cesty };
  } catch {
    return { stav: "nedostupne" };
  }
}

/**
 * Připraví JSON historie. Mimo náhled a produkci se úložiště neotevírá.
 * Chybná konfigurace nic nezaloží a kulturní úložiště nevolá.
 */
export async function pripravitZalohuAnalytiky(
  ted: Date = new Date(),
): Promise<VysledekPripravyZalohy> {
  if (!jeNaKoleTestovaciBeh() && !jeNaKoleProdukcniBeh()) return { stav: "mimoTest" };
  const nazvy = await nacistNazvy();
  if (nazvy.stav !== "nacteno") return { stav: "nedostupne" };

  const mesice = mesiceZNazvu(nazvy.cesty);
  const io = vytvoritBlobAnalytiky();
  if (mesice.length === 0) {
    const prazdna = sestavitZalohuZCteni([], ted);
    return prazdna.ok ? { stav: "pripraveno", zaloha: prazdna.zaloha } : { stav: "nedostupne" };
  }

  const prvni = mesice[0];
  const posledni = mesice[mesice.length - 1];
  if (!prvni || !posledni) return { stav: "nedostupne" };
  const rozsah = await cistRozsah(io, prvni, posledni);
  if (!rozsah.ok) return { stav: "nedostupne" };
  const zaloha = sestavitZalohuZCteni(rozsah.polozky, ted);
  if (!zaloha.ok) return { stav: "neuplna", mesice: zaloha.mesice };
  return { stav: "pripraveno", zaloha: zaloha.zaloha };
}
