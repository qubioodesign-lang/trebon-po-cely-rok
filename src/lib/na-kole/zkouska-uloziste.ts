import { del, get, list, put } from "@/lib/blob-sit";
import { duvodCteniZChyby } from "@/lib/na-kole/pojistka-blob";

/** Jednoznačně označený soubor. Po zkoušce v úložišti nezůstává. */
export const NA_KOLE_ZKOUSKA_CESTA = "data/na-kole-zkouska-oidc.txt";
export const NA_KOLE_ZKOUSKA_OBSAH = "na-kole-zkouska-oidc e9f76de";

export type VysledekZkousky = {
  zapis: "ok" | "stop";
  cteni: "shoda" | "neshoda" | "neprovedeno";
  smazani: "ok" | "stop" | "neprovedeno";
  prazdne: "ano" | "ne" | "neprovedeno";
  duvod?: string;
};

type OperaceZkousky = {
  seznam: () => Promise<{ pocet: number; dalsi: boolean } | null>;
  zapis: (cesta: string, obsah: string) => Promise<{ cesta: string }>;
  cist: (cesta: string) => Promise<string>;
  smazat: (cesta: string) => Promise<void>;
};

function duvodSelhani(chyba: unknown): string {
  const vysledek = duvodCteniZChyby(chyba);
  return vysledek.stav === "neplatny" ? vysledek.duvod : "jine";
}

function zastavit(
  duvod: string,
  cast: Partial<VysledekZkousky> = {},
): VysledekZkousky {
  return {
    zapis: "stop",
    cteni: "neprovedeno",
    smazani: "neprovedeno",
    prazdne: "neprovedeno",
    duvod,
    ...cast,
  };
}

/**
 * Zapíše jeden označený soubor, ověří obsah a smaže jen ten soubor.
 * Když čtení nesedí, soubor nemaže a postup skončí.
 */
export async function vyhodnotitZkousku(
  operace: OperaceZkousky,
): Promise<VysledekZkousky> {
  let pred: { pocet: number; dalsi: boolean } | null;
  try {
    pred = await operace.seznam();
  } catch (chyba) {
    return zastavit(duvodSelhani(chyba));
  }
  if (!pred || pred.pocet !== 0 || pred.dalsi) {
    return zastavit("obsazeno");
  }

  let ulozenaCesta: string;
  try {
    const ulozeno = await operace.zapis(NA_KOLE_ZKOUSKA_CESTA, NA_KOLE_ZKOUSKA_OBSAH);
    ulozenaCesta = ulozeno.cesta;
  } catch (chyba) {
    return zastavit(duvodSelhani(chyba));
  }
  if (ulozenaCesta !== NA_KOLE_ZKOUSKA_CESTA) {
    return zastavit("jina-cesta");
  }

  let text: string;
  try {
    text = await operace.cist(NA_KOLE_ZKOUSKA_CESTA);
  } catch (chyba) {
    return zastavit(duvodSelhani(chyba), { zapis: "ok" });
  }
  if (text !== NA_KOLE_ZKOUSKA_OBSAH) {
    return zastavit("neshoda", { zapis: "ok", cteni: "neshoda" });
  }

  try {
    await operace.smazat(NA_KOLE_ZKOUSKA_CESTA);
  } catch (chyba) {
    return zastavit(duvodSelhani(chyba), {
      zapis: "ok",
      cteni: "shoda",
      smazani: "stop",
    });
  }

  let po: { pocet: number; dalsi: boolean } | null;
  try {
    po = await operace.seznam();
  } catch (chyba) {
    return zastavit(duvodSelhani(chyba), {
      zapis: "ok",
      cteni: "shoda",
      smazani: "ok",
    });
  }
  if (!po || po.pocet !== 0 || po.dalsi) {
    return {
      zapis: "ok",
      cteni: "shoda",
      smazani: "ok",
      prazdne: "ne",
      duvod: "obsazeno",
    };
  }

  return { zapis: "ok", cteni: "shoda", smazani: "ok", prazdne: "ano" };
}

/** Skutečná cesta aplikace: put, get, del a list jdou přes pojistku. */
export async function provestZkouskuUloziste(): Promise<VysledekZkousky> {
  return vyhodnotitZkousku({
    seznam: async () => {
      const seznam = await list({ limit: 1 });
      if (!seznam || !Array.isArray(seznam.blobs) || typeof seznam.hasMore !== "boolean") {
        return null;
      }
      return { pocet: seznam.blobs.length, dalsi: seznam.hasMore };
    },
    zapis: async (cesta, obsah) => {
      const vysledek = await put(cesta, obsah, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "text/plain; charset=utf-8",
        cacheControlMaxAge: 0,
      });
      return { cesta: vysledek.pathname };
    },
    cist: async (cesta) => {
      const vysledek = await get(cesta, {
        access: "private",
        useCache: false,
      });
      if (!vysledek?.stream) {
        throw new Error("prazdne");
      }
      return new Response(vysledek.stream).text();
    },
    smazat: async (cesta) => {
      await del(cesta);
    },
  });
}
