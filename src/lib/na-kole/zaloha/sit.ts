import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, del, get, list, put } from "@/lib/blob-sit";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "@/lib/na-kole/uloziste/klasifikace";
import {
  nacistUlozenyNaKoleDokument,
  vytvoritBlobUlozisteNaKole,
} from "@/lib/na-kole/uloziste/blob";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import {
  cestaZalohyNaKole,
  idZCestyZalohy,
  jeIdZalohyNaKole,
  NA_KOLE_PREFIX_ZALOH,
  NA_KOLE_ZALOHA_HLASKY,
} from "./obalka";
import {
  nacistSeznamZalohNaKole,
  obnovitNaKoleZeZalohy,
  smazatZalohuNaKole,
  stahnoutZalohuNaKole,
  vytvoritZalohuNaKole,
  type VysledekCteniZalohy,
  type VysledekZapisuZalohy,
  type VysledekZapisuZiveho,
  type ZalohaIo,
} from "./operace";
import { vyhradneProSpravce } from "./pristup";
import { vyhodnotitTeloGetPriPotvrzeniSmazani } from "./potvrzeni-smazani";
import {
  ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY,
  popisZivehoDokumentu,
  sestavitPrehledZalohZkousky,
  type PrehledZalohZkousky,
  type VstupZalohyPrehledu,
} from "./prehled";

/**
 * Jediné síťové napojení záloh NA KOLE.
 * Mimo přihlášení a testovací běh se Blob nevolá.
 * Pojistka dál pouští jen testovací úložiště této větve. Přístupový údaj se sem nepředává.
 */

function nahodneId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 8);
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

function vytvoritSit(): ZalohaIo {
  return {
    nacistZivy: async () => {
      noStore();
      return nacistUlozenyNaKoleDokument();
    },
    ulozitZivy: async (dokument, etag): Promise<VysledekZapisuZiveho> => {
      noStore();
      if (!jeNaKoleTestovaciBeh() || etag.trim() === "") return { stav: "selhalo" };
      try {
        const vysledek = await vytvoritBlobUlozisteNaKole().ulozit(dokument, etag);
        if (typeof vysledek.etag !== "string" || vysledek.etag.trim() === "") {
          return { stav: "nejiste" };
        }
        return { stav: "ulozeno", etag: vysledek.etag };
      } catch (error) {
        if (jeKonfliktZapisuNaKole(error)) return { stav: "konflikt" };
        if (jeNejasnyZapisNaKole(error)) return { stav: "nejiste" };
        return { stav: "selhalo" };
      }
    },
    nacistZalohu: async (id): Promise<VysledekCteniZalohy> => {
      noStore();
      const cesta = cestaZalohyNaKole(id);
      if (!cesta || !jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
      try {
        const vysledek = await get(cesta, { access: "private", useCache: false });
        if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
        return { stav: "nacteno", text: await precistText(vysledek.stream) };
      } catch (error) {
        if (error instanceof BlobNotFoundError) return { stav: "chybi" };
        return { stav: "nedostupne" };
      }
    },
    ulozitZalohu: async (id, text): Promise<VysledekZapisuZalohy> => {
      noStore();
      const cesta = cestaZalohyNaKole(id);
      if (!cesta || !jeNaKoleTestovaciBeh()) return { stav: "selhalo" };
      try {
        await put(cesta, text, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: false,
          contentType: "application/json",
          cacheControlMaxAge: 60,
        });
        return { stav: "ulozeno" };
      } catch (error) {
        if (jeKonfliktZapisuNaKole(error)) return { stav: "obsazeno" };
        if (jeNejasnyZapisNaKole(error)) return { stav: "nejiste" };
        return { stav: "selhalo" };
      }
    },
    seznamId: async () => {
      noStore();
      if (!jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
      try {
        const id: string[] = [];
        let cursor: string | undefined;
        do {
          const stranka = await list({ prefix: NA_KOLE_PREFIX_ZALOH, cursor });
          for (const blob of stranka.blobs) {
            const nalezene = idZCestyZalohy(blob.pathname);
            if (nalezene) id.push(nalezene);
          }
          cursor = stranka.hasMore ? stranka.cursor : undefined;
        } while (cursor);
        return { stav: "nacteno", id };
      } catch {
        return { stav: "nedostupne" };
      }
    },
    smazatZalohu: async (id) => {
      noStore();
      const cesta = cestaZalohyNaKole(id);
      if (!cesta || !jeNaKoleTestovaciBeh()) return { stav: "selhalo" };
      try {
        await del(cesta, {});
        return { stav: "smazano" };
      } catch (error) {
        if (error instanceof BlobNotFoundError) return { stav: "chybi" };
        return { stav: "selhalo" };
      }
    },
  };
}

async function sPrihlasenim<T>(operace: () => Promise<T>) {
  return vyhradneProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh()) {
      return { stav: "nedostupne" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.mimoTest };
    }
    return operace();
  });
}

export function vytvoritZalohuDokumentuNaKole() {
  return sPrihlasenim(() =>
    vytvoritZalohuNaKole(vytvoritSit(), { cas: () => new Date(), nahoda: nahodneId }),
  );
}

export function nacistSeznamZalohDokumentuNaKole() {
  return sPrihlasenim(() => nacistSeznamZalohNaKole(vytvoritSit()));
}

export function stahnoutSouborZalohyNaKole(id: string) {
  return sPrihlasenim(() => stahnoutZalohuNaKole(vytvoritSit(), id));
}

export function obnovitDokumentNaKoleZeZalohy(vstup: {
  id: string;
  potvrzeni: boolean;
  ocekavanaZnacka: string;
}) {
  return sPrihlasenim(() =>
    obnovitNaKoleZeZalohy(vytvoritSit(), vstup, {
      cas: () => new Date(),
      nahoda: nahodneId,
    }),
  );
}

/**
 * Čtení jen pro potvrzení smazání a pro přehled stavu.
 * null z get znamená, že soubor neexistuje.
 * Prázdné tělo a chyba čtení absenci neznamenají.
 * Vytváření, stahování a obnova dál používají původní nacistZalohu.
 */
async function cistZalohuPodleSdk(id: string): Promise<VysledekCteniZalohy> {
  noStore();
  const cesta = cestaZalohyNaKole(id);
  if (!cesta || !jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
  try {
    const vysledek = await get(cesta, { access: "private", useCache: false });
    const telo = vyhodnotitTeloGetPriPotvrzeniSmazani(vysledek);
    if (telo === "chybi") return { stav: "chybi" };
    if (telo === "nedostupne" || vysledek === null || !vysledek.stream) {
      return { stav: "nedostupne" };
    }
    return { stav: "nacteno", text: await precistText(vysledek.stream) };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "chybi" };
    return { stav: "nedostupne" };
  }
}

async function cistZalohuProPotvrzeniSmazani(id: string): Promise<VysledekCteniZalohy> {
  return cistZalohuPodleSdk(id);
}

async function cistZalohuProPrehled(id: string): Promise<VysledekCteniZalohy> {
  return cistZalohuPodleSdk(id);
}

function casSouboru(hodnota: unknown): string | null {
  if (hodnota instanceof Date && !Number.isNaN(hodnota.getTime())) return hodnota.toISOString();
  return null;
}

export function smazatJednuZalohuNaKole(id: string) {
  return sPrihlasenim(() => {
    const sit = vytvoritSit();
    return smazatZalohuNaKole({ ...sit, nacistZalohu: cistZalohuProPotvrzeniSmazani }, id);
  });
}

export function nacistZivyDokumentNaKole() {
  return sPrihlasenim(async () => {
    noStore();
    return nacistUlozenyNaKoleDokument();
  });
}

/** Čtení po smazání. null z get znamená, že záloha neexistuje. Prázdné tělo a chyba absenci neznamenají. */
export function overitAbsenciZalohyNaKole(id: string) {
  return sPrihlasenim(async () => {
    noStore();
    if (!jeIdZalohyNaKole(id)) {
      return { stav: "neplatneId" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.neplatneId };
    }
    const cteni = await cistZalohuPodleSdk(id);
    if (cteni.stav === "chybi") {
      return { stav: "chybi" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
    }
    if (cteni.stav === "nacteno") {
      return { stav: "existuje" as const, hlaska: "Záloha je pořád v úložišti." };
    }
    return {
      stav: "nedostupne" as const,
      hlaska: "Čtení zálohy se nepodařilo. Není tím potvrzeno, že soubor chybí.",
    };
  });
}

export type VysledekPrehleduZalohNaKole =
  | { stav: "neprihlaseno"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string }
  | {
      stav: "nacteno";
      dokument: string;
      seznamKompletni: boolean;
      prehled: PrehledZalohZkousky;
    };

/** Jen čtení. Živý dokument ani zálohy nemění. */
export function nacistPrehledZalohNaKole() {
  return sPrihlasenim(async (): Promise<VysledekPrehleduZalohNaKole> => {
    noStore();
    let dokument = "Živý dokument se nepodařilo načíst.";
    try {
      dokument = popisZivehoDokumentu(await nacistUlozenyNaKoleDokument());
    } catch {
      dokument = "Živý dokument se nepodařilo načíst.";
    }

    const nalezene = new Map<string, string | null>();
    let seznamKompletni = true;
    try {
      let cursor: string | undefined;
      do {
        const stranka = await list({ prefix: NA_KOLE_PREFIX_ZALOH, cursor });
        for (const blob of stranka.blobs) {
          const id = idZCestyZalohy(blob.pathname);
          if (id && !nalezene.has(id)) nalezene.set(id, casSouboru(blob.uploadedAt));
        }
        if (!stranka.hasMore) {
          cursor = undefined;
        } else if (!stranka.cursor) {
          seznamKompletni = false;
          cursor = undefined;
        } else {
          cursor = stranka.cursor;
        }
      } while (cursor);
    } catch {
      seznamKompletni = false;
    }

    const cile = new Map(nalezene);
    if (!cile.has(ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY)) {
      cile.set(ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY, null);
    }

    const vstupy: VstupZalohyPrehledu[] = [];
    for (const [id, cas] of cile) {
      let cteni: VstupZalohyPrehledu["cteni"] = { stav: "nedostupne" };
      try {
        const nacteno = await cistZalohuProPrehled(id);
        cteni =
          nacteno.stav === "nacteno"
            ? { stav: "nacteno", text: nacteno.text }
            : { stav: nacteno.stav };
      } catch {
        cteni = { stav: "nedostupne" };
      }
      vstupy.push({
        id,
        vSeznamu: nalezene.has(id),
        casSouboru: nalezene.has(id) ? cas : null,
        cteni,
      });
    }

    return {
      stav: "nacteno",
      dokument,
      seznamKompletni,
      prehled: sestavitPrehledZalohZkousky(vstupy, seznamKompletni),
    };
  });
}
