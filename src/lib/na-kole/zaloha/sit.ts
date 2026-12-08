import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, del, get, list, put } from "@/lib/blob-sit";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "@/lib/na-kole/uloziste/klasifikace";
import {
  nacistDokumentMistProSpravu,
  vytvoritBlobUlozisteNaKoleProSpravu,
} from "@/lib/na-kole/uloziste/blob";
import {
  jeNaKoleTestovaciBeh,
  prostrediNaKole,
  volbySoukromehoUlozisteNaKole,
} from "@/lib/na-kole/pojistka-blob";
import {
  cestaZalohyNaKole,
  idZCestyZalohy,
  NA_KOLE_PREFIX_ZALOH,
  NA_KOLE_ZALOHA_HLASKY,
} from "./obalka";
import {
  nacistSeznamZalohNaKole,
  obnovitNaKoleZeSouboru,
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

/**
 * Jediné síťové napojení záloh NA KOLE.
 * Mimo přihlášení, testovací náhled a produkci se Blob nevolá.
 * Chybějící nebo nesprávné volby se zastaví před sítí. Kulturní token se nepoužije.
 */

function jePovolenyBehZalohy(): boolean {
  if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") return false;
  return true;
}

function volbySoukromychZaloh(): ReturnType<typeof volbySoukromehoUlozisteNaKole> | null {
  if (!jePovolenyBehZalohy()) return null;
  try {
    return volbySoukromehoUlozisteNaKole();
  } catch {
    return null;
  }
}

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
      if (!jePovolenyBehZalohy()) return { stav: "nedostupne" };
      return nacistDokumentMistProSpravu();
    },
    ulozitZivy: async (dokument, etag): Promise<VysledekZapisuZiveho> => {
      noStore();
      if (!jePovolenyBehZalohy() || etag.trim() === "") return { stav: "selhalo" };
      try {
        const vysledek = await vytvoritBlobUlozisteNaKoleProSpravu().ulozit(dokument, etag);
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
      const volby = volbySoukromychZaloh();
      if (!cesta || !volby) return { stav: "nedostupne" };
      try {
        const vysledek = await get(cesta, { ...volby, access: "private", useCache: false });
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
      const volby = volbySoukromychZaloh();
      if (!cesta || !volby) return { stav: "selhalo" };
      try {
        await put(cesta, text, {
          ...volby,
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
      const volby = volbySoukromychZaloh();
      if (!volby) return { stav: "nedostupne" };
      try {
        const id: string[] = [];
        let cursor: string | undefined;
        do {
          const stranka = await list({ ...volby, prefix: NA_KOLE_PREFIX_ZALOH, cursor });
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
      const volby = volbySoukromychZaloh();
      if (!cesta || !volby) return { stav: "selhalo" };
      try {
        await del(cesta, volby);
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
    if (!jePovolenyBehZalohy()) {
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
  otisk?: string;
}) {
  return sPrihlasenim(() =>
    obnovitNaKoleZeZalohy(vytvoritSit(), vstup, {
      cas: () => new Date(),
      nahoda: nahodneId,
    }),
  );
}

/** Místní soubor se neukládá. Obnova dál běží stejným mechanismem jako online záloha. */
export function obnovitDokumentNaKoleZeSouboru(vstup: {
  text: string;
  potvrzeni: boolean;
  ocekavanaZnacka: string;
  otisk: string;
}) {
  return sPrihlasenim(() =>
    obnovitNaKoleZeSouboru(vytvoritSit(), vstup, {
      cas: () => new Date(),
      nahoda: nahodneId,
    }),
  );
}

export function nacistZnackuZivehoDokumentuNaKole() {
  return sPrihlasenim(async () => {
    if (!jePovolenyBehZalohy()) {
      return { stav: "nedostupne" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.mimoTest };
    }
    const cteni = await nacistDokumentMistProSpravu();
    if (cteni.stav === "platny") return { stav: "platny" as const, znacka: cteni.etag };
    if (cteni.stav === "neexistuje") {
      return { stav: "chybi" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.zivyChybi };
    }
    if (cteni.stav === "neplatny") {
      return { stav: "neplatny" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.zivyNeplatny };
    }
    return { stav: "nedostupne" as const, hlaska: NA_KOLE_ZALOHA_HLASKY.zivyNedostupny };
  });
}

/**
 * Čtení jen pro potvrzení smazání.
 * null z get znamená, že soubor neexistuje.
 * Prázdné tělo a chyba čtení absenci neznamenají.
 * Vytváření, stahování a obnova dál používají původní nacistZalohu.
 */
async function cistZalohuPodleSdk(id: string): Promise<VysledekCteniZalohy> {
  noStore();
  const cesta = cestaZalohyNaKole(id);
  const volby = volbySoukromychZaloh();
  if (!cesta || !volby) return { stav: "nedostupne" };
  try {
    const vysledek = await get(cesta, { ...volby, access: "private", useCache: false });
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

export function smazatJednuZalohuNaKole(id: string) {
  return sPrihlasenim(() => {
    const sit = vytvoritSit();
    return smazatZalohuNaKole({ ...sit, nacistZalohu: cistZalohuProPotvrzeniSmazani }, id);
  });
}
