import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, get, head, list, put } from "@/lib/blob-sit";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { cistRozsah } from "./cteni";
import { cestaMesice, mesiceZNazvu } from "./prirazeni";
import type { MesicAnalytiky } from "./typy";
import { cistMesic } from "./validace";
import { sestavitZalohuZCteni, type VysledekZalohy } from "./zaloha";
import type { AnalytikaIo, CteniMesice } from "./zapis";

/**
 * Napojení měsíční analytiky na testovací úložiště NA KOLE.
 * Mimo testovací běh větve na-kole-etapa-1 síť nevolá.
 * Kulturní soubor analytiky se touto cestou neotevře.
 */

class UlozisteMimoTestError extends Error {
  constructor() {
    super("Analytika NA KOLE se mimo testovací běh nezapisuje. Nic nebylo uloženo.");
    this.name = "UlozisteMimoTestError";
  }
}

function vyzadovatTestovaciBeh(): void {
  if (!jeNaKoleTestovaciBeh()) throw new UlozisteMimoTestError();
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function nacistMesic(mesic: string): Promise<CteniMesice> {
  noStore();
  const cesta = cestaMesice(mesic);
  if (!cesta) return { stav: "nedostupne" };
  try {
    vyzadovatTestovaciBeh();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(cesta, {});
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(cesta, { access: "private", useCache: false });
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
  vyzadovatTestovaciBeh();
  const cesta = cestaMesice(mesic);
  const overeny = cistMesic(dokument, mesic);
  if (!cesta || !overeny) {
    throw new Error("Neplatný měsíc analytiky NA KOLE. Nic nebylo uloženo.");
  }

  const vysledek = await put(cesta, JSON.stringify(overeny), {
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
  if (!jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
  try {
    const cesty: string[] = [];
    let cursor: string | undefined;
    do {
      const stranka = await list({ prefix: "na-kole/analytika/", cursor });
      for (const blob of stranka.blobs) cesty.push(blob.pathname);
      cursor = stranka.hasMore ? stranka.cursor : undefined;
    } while (cursor);
    return { stav: "nacteno", cesty };
  } catch {
    return { stav: "nedostupne" };
  }
}

/**
 * Připraví JSON kompletní historie. Tlačítko ve správě přijde později.
 * Mimo testovací běh se úložiště neotevírá a nic se nezakládá.
 */
export async function pripravitZalohuAnalytiky(
  ted: Date = new Date(),
): Promise<VysledekPripravyZalohy> {
  if (!jeNaKoleTestovaciBeh()) return { stav: "mimoTest" };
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
