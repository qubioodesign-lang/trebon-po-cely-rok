import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, list, put } from "@/lib/blob-sit";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { vytvoritBlobSpoluprace } from "@/lib/na-kole/spoluprace/blob";
import { nacistUlozenyNaKoleDokument } from "@/lib/na-kole/uloziste/blob";
import { vyhodnotitTeloGetPriPotvrzeniSmazani } from "@/lib/na-kole/zaloha/potvrzeni-smazani";
import {
  cestaZalohySpoluprace,
  idZCestyZalohySpoluprace,
  PREFIX_ZALOH_SPOLUPRACE,
  ZALOHA_SPOLUPRACE_HLASKY,
} from "./obalka";
import {
  nacistSeznamZalohSpoluprace,
  obnovitSpolupraciZeSouboru,
  obnovitSpolupraciZeZalohy,
  pripravitObnovuSpolupraceZeSouboru,
  pripravitObnovuZalohySpoluprace,
  smazatZalohuSpoluprace,
  stahnoutZalohuSpoluprace,
  vytvoritZalohuSpoluprace,
  type VysledekCteniZalohySpoluprace,
  type VysledekZapisuZalohySpoluprace,
  type VysledekZapisuZiveSpoluprace,
  type ZalohaSpolupraceIo,
} from "./operace";
import { vyhradneProSpravceSpoluprace } from "./pristup";

/**
 * Jediné síťové napojení záloh spolupráce.
 * Mimo přihlášení a testovací běh se Blob nevolá.
 * Pojistka dál pouští jen testovací úložiště této větve. Přístupový údaj se sem nepředává.
 * Živý dokument spolupráce se jen čte.
 */

const NEJASNE_NAZVY = new Set([
  "AbortError",
  "BlobRequestAbortedError",
  "BlobServiceNotAvailable",
  "BlobServiceRateLimited",
  "TypeError",
]);

function jeKonfliktZapisu(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

function jeNejasnyZapis(error: unknown): boolean {
  if (jeKonfliktZapisu(error)) return false;
  return error instanceof Error && NEJASNE_NAZVY.has(error.name);
}

function nahodneId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 8);
}

async function precistText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

function vytvoritSit(): ZalohaSpolupraceIo {
  return {
    nacistZivy: async () => {
      noStore();
      if (!jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
      const cteni = await vytvoritBlobSpoluprace().nacist();
      if (cteni.stav === "platny" && cteni.etag.trim() !== "") {
        return { stav: "platny", dokument: cteni.dokument, etag: cteni.etag };
      }
      if (cteni.stav === "neexistuje") return { stav: "neexistuje" };
      if (cteni.stav === "neplatny") return { stav: "neplatny" };
      return { stav: "nedostupne" };
    },
    nacistMista: async () => {
      noStore();
      if (!jeNaKoleTestovaciBeh()) return { stav: "nedostupne" };
      const cteni = await nacistUlozenyNaKoleDokument();
      if (cteni.stav === "platny" && cteni.etag.trim() !== "") {
        return { stav: "platny", id: cteni.dokument.mista.map((misto) => misto.id), etag: cteni.etag };
      }
      if (cteni.stav === "neexistuje") return { stav: "neexistuje" };
      if (cteni.stav === "neplatny") return { stav: "neplatny" };
      return { stav: "nedostupne" };
    },
    ulozitZivy: async (dokument, etag): Promise<VysledekZapisuZiveSpoluprace> => {
      noStore();
      if (!jeNaKoleTestovaciBeh() || etag.trim() === "") return { stav: "selhalo" };
      try {
        const vysledek = await vytvoritBlobSpoluprace().ulozit(dokument, etag);
        if (typeof vysledek.etag !== "string" || vysledek.etag.trim() === "") return { stav: "nejiste" };
        return { stav: "ulozeno", etag: vysledek.etag };
      } catch (error) {
        if (jeKonfliktZapisu(error)) return { stav: "konflikt" };
        if (jeNejasnyZapis(error)) return { stav: "nejiste" };
        return { stav: "selhalo" };
      }
    },
    nacistZalohu: async (id): Promise<VysledekCteniZalohySpoluprace> => {
      noStore();
      const cesta = cestaZalohySpoluprace(id);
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
    ulozitZalohu: async (id, text): Promise<VysledekZapisuZalohySpoluprace> => {
      noStore();
      const cesta = cestaZalohySpoluprace(id);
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
        if (jeKonfliktZapisu(error)) return { stav: "obsazeno" };
        if (jeNejasnyZapis(error)) return { stav: "nejiste" };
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
          const stranka = await list({ prefix: PREFIX_ZALOH_SPOLUPRACE, cursor });
          for (const blob of stranka.blobs) {
            const nalezene = idZCestyZalohySpoluprace(blob.pathname);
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
      const cesta = cestaZalohySpoluprace(id);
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
  return vyhradneProSpravceSpoluprace(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh()) {
      return { stav: "nedostupne" as const, hlaska: ZALOHA_SPOLUPRACE_HLASKY.mimoTest };
    }
    return operace();
  });
}

export function vytvoritSouborZalohySpoluprace() {
  return sPrihlasenim(() =>
    vytvoritZalohuSpoluprace(vytvoritSit(), { cas: () => new Date(), nahoda: nahodneId }),
  );
}

export function nacistSeznamSouboruZalohySpoluprace() {
  return sPrihlasenim(() => nacistSeznamZalohSpoluprace(vytvoritSit()));
}

export function stahnoutSouborZalohySpoluprace(id: string) {
  return sPrihlasenim(() => stahnoutZalohuSpoluprace(vytvoritSit(), id));
}

/**
 * Čtení jen pro potvrzení smazání.
 * null z get znamená, že soubor neexistuje.
 * Prázdné tělo a chyba čtení absenci neznamenají.
 */
async function cistZalohuProPotvrzeniSmazani(id: string): Promise<VysledekCteniZalohySpoluprace> {
  noStore();
  const cesta = cestaZalohySpoluprace(id);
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

function zdrojeSit() {
  return { cas: () => new Date(), nahoda: nahodneId };
}

export function pripravitSouborZalohySpoluprace(id: string) {
  return sPrihlasenim(() => pripravitObnovuZalohySpoluprace(vytvoritSit(), id));
}

export function pripravitSouborZalohySpolupraceZeSouboru(text: string) {
  return sPrihlasenim(() => pripravitObnovuSpolupraceZeSouboru(vytvoritSit(), text));
}

export function obnovitSouborZalohySpoluprace(vstup: {
  id: string;
  potvrzeni: boolean;
  ocekavanaZnacka: string;
  ocekavanaZnackaMist: string;
  otisk: string;
}) {
  return sPrihlasenim(() => obnovitSpolupraciZeZalohy(vytvoritSit(), vstup, zdrojeSit()));
}

export function obnovitSouborZalohySpolupraceZeSouboru(vstup: {
  text: string;
  potvrzeni: boolean;
  ocekavanaZnacka: string;
  ocekavanaZnackaMist: string;
  otisk: string;
}) {
  return sPrihlasenim(() => obnovitSpolupraciZeSouboru(vytvoritSit(), vstup, zdrojeSit()));
}

export function smazatJednuZalohuSpoluprace(id: string) {
  return sPrihlasenim(() => {
    const sit = vytvoritSit();
    return smazatZalohuSpoluprace({ ...sit, nacistZalohu: cistZalohuProPotvrzeniSmazani }, id);
  });
}
