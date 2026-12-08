import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, list, put } from "@/lib/blob-sit";
import {
  volbySoukromehoUlozisteNaKole,
  type VolbySoukromehoUlozisteNaKole,
} from "@/lib/na-kole/pojistka-blob";
import {
  PREFIX_VZKAZU_ZASTAVEK,
  cestaVzkazuZastavky,
  cteniZVysledkuGet,
  dokoncitZapisVzkazu,
  parsovatVzkazZastavky,
  serializovatVzkazZastavky,
  sestavitVzkaz,
  type CteniVzkazu,
  type IdentifikovanyVzkaz,
  type PokusZapisu,
  type VysledekZapisuVzkazu,
} from "@/lib/na-kole/vzkazy/zprava";

const NEJASNE_NAZVY = new Set([
  "AbortError",
  "BlobRequestAbortedError",
  "BlobServiceNotAvailable",
  "BlobServiceRateLimited",
  "TypeError",
]);

function volbyVzkazu(): VolbySoukromehoUlozisteNaKole | null {
  try {
    return volbySoukromehoUlozisteNaKole();
  } catch {
    return null;
  }
}

function klasifikovatZapis(error: unknown): PokusZapisu {
  if (error instanceof BlobPreconditionFailedError) return "uzJe";
  if (!(error instanceof Error)) return "selhalo";
  const text = error.message.toLowerCase();
  if (text.includes("already exists") || text.includes("precondition failed")) return "uzJe";
  if (NEJASNE_NAZVY.has(error.name)) return "nejasne";
  return "selhalo";
}

async function nacistJeden(id: string): Promise<CteniVzkazu> {
  const cesta = cestaVzkazuZastavky(id);
  const volby = cesta ? volbyVzkazu() : null;
  if (!cesta || !volby) return { stav: "nedostupne" };
  noStore();
  try {
    const vysledek = await get(cesta, { ...volby, access: "private", useCache: false });
    if (cteniZVysledkuGet(vysledek) === "chybi") return { stav: "chybi" };
    if (!vysledek?.stream) return { stav: "nedostupne" };
    const telo = await new Response(vysledek.stream).text();
    const vzkaz = parsovatVzkazZastavky(telo);
    if (!vzkaz || vzkaz.id !== id.toLowerCase()) return { stav: "cizi" };
    return { stav: "je", vzkaz };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "chybi" };
    return { stav: "nedostupne" };
  }
}

async function zalozit(vzkaz: IdentifikovanyVzkaz): Promise<PokusZapisu> {
  const cesta = cestaVzkazuZastavky(vzkaz.id);
  const volby = cesta ? volbyVzkazu() : null;
  if (!cesta || !volby) return "selhalo";
  noStore();
  try {
    await put(cesta, serializovatVzkazZastavky(vzkaz), {
      ...volby,
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/json",
      cacheControlMaxAge: 0,
    });
    return "zalozeno";
  } catch (error) {
    return klasifikovatZapis(error);
  }
}

/** Zapíše jen po ověřeném svázání. Bez soukromého úložiště NA KOLE síť nevolá. */
export async function ulozitPrijatyVzkaz(vstup: {
  id: string;
  text: string;
  mistoId: string;
  generace: string;
  nazev: string;
}): Promise<VysledekZapisuVzkazu> {
  const navrh = sestavitVzkaz({ ...vstup, vytvoreno: new Date().toISOString() });
  if (!navrh || !volbyVzkazu()) return { stav: "nepotvrzeno" };
  return dokoncitZapisVzkazu(navrh, { nacist: nacistJeden, zalozit });
}

export async function nacistIdentifikovaneVzkazy(): Promise<
  { stav: "nacteno"; vzkazy: IdentifikovanyVzkaz[]; uplne: boolean } | { stav: "nedostupne" }
> {
  const volby = volbyVzkazu();
  if (!volby) return { stav: "nedostupne" };
  noStore();
  const cesty: string[] = [];
  let cursor: string | undefined;
  let uplne = false;
  try {
    for (let strana = 0; strana < 20; strana += 1) {
      const vysledek = await list({
        ...volby,
        prefix: PREFIX_VZKAZU_ZASTAVEK,
        limit: 1000,
        ...(cursor ? { cursor } : {}),
      });
      for (const blob of vysledek.blobs) {
        if (blob.pathname.startsWith(PREFIX_VZKAZU_ZASTAVEK)) cesty.push(blob.pathname);
      }
      if (!vysledek.hasMore) {
        uplne = true;
        break;
      }
      if (!vysledek.cursor) break;
      cursor = vysledek.cursor;
    }
  } catch {
    return { stav: "nedostupne" };
  }

  const vzkazy: IdentifikovanyVzkaz[] = [];
  for (const cesta of cesty) {
    const id = cesta.slice(PREFIX_VZKAZU_ZASTAVEK.length).replace(/\.json$/, "");
    const cteni = await nacistJeden(id);
    if (cteni.stav === "nedostupne") return { stav: "nacteno", vzkazy, uplne: false };
    if (cteni.stav === "je") vzkazy.push(cteni.vzkaz);
  }
  return { stav: "nacteno", vzkazy, uplne };
}

export async function smazatIdentifikovanyVzkaz(
  id: string,
): Promise<"smazano" | "chybi" | "selhalo"> {
  const cesta = cestaVzkazuZastavky(id);
  const volby = cesta ? volbyVzkazu() : null;
  if (!cesta || !volby) return "selhalo";
  noStore();
  try {
    await del(cesta, volby);
    return "smazano";
  } catch (error) {
    if (error instanceof BlobNotFoundError) return "chybi";
    return "selhalo";
  }
}
