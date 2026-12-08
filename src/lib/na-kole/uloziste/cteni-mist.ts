import { validovatNaKoleDokument } from "@/lib/na-kole/model";
import { NA_KOLE_CESTA_DOKUMENTU } from "./cesta";
import type { NacteniNaKoleDokumentu } from "./vysledky";

/**
 * Čisté čtení soukromého dokumentu míst.
 * Volby dostane zvenčí. Samo síť nevolá a zápis nemá.
 */

export type VolbyCteniMist = {
  access: "private";
  token?: string;
  storeId?: string;
};

export type HlavickaDokumentuMist = {
  etag?: unknown;
};

export type TeloDokumentuMist = {
  stream?: ReadableStream<Uint8Array> | null;
} | null;

export type CteniMistZavislosti = {
  volby: () => VolbyCteniMist;
  head: (cesta: string, volby: VolbyCteniMist) => Promise<HlavickaDokumentuMist>;
  get: (
    cesta: string,
    volby: VolbyCteniMist & { useCache: false },
  ) => Promise<TeloDokumentuMist>;
  jeNenalezeno: (error: unknown) => boolean;
};

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

export async function nacistSoukromyDokumentMist(
  zavislosti: CteniMistZavislosti,
): Promise<NacteniNaKoleDokumentu> {
  let volby: VolbyCteniMist;
  try {
    volby = zavislosti.volby();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await zavislosti.head(NA_KOLE_CESTA_DOKUMENTU, volby);
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") {
      return { stav: "nedostupne" };
    }
    etag = meta.etag;
  } catch (error) {
    if (zavislosti.jeNenalezeno(error)) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await zavislosti.get(NA_KOLE_CESTA_DOKUMENTU, {
      ...volby,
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
    if (zavislosti.jeNenalezeno(error)) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}
