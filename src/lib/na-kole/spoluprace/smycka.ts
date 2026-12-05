import {
  rozhodnoutSpolupraci,
  SPOLUPRACE_HLASKY,
  stejnaSpoluprace,
  type PrikazSpoluprace,
} from "./prikazy";
import type { SpolupraceDokument } from "./typy";
import { validovatSpolupraci } from "./validace";

/**
 * Čtyři výsledky čtení. Jen prokazatelná neexistence smí vést k prvnímu založení.
 * Chyba, neplatný obsah ani výpadek úložiště nejsou prázdný dokument.
 */
export type CteniSpoluprace =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: SpolupraceDokument; etag: string }
  | { stav: "neplatny"; etag: string | null }
  | { stav: "nedostupne" };

export type VysledekSpoluprace =
  | { stav: "ulozeno"; dokument: SpolupraceDokument; etag: string | null; bezeZmeny: boolean }
  | { stav: "neplatne"; hlaska: string }
  | { stav: "konflikt"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string }
  | { stav: "nepotvrzeno"; hlaska: string }
  | { stav: "neplatnyDokument"; hlaska: string };

/** Stejný strop jako ověřený zápis míst. Další pokus už se nekoná. */
export const SPOLUPRACE_MAX_POKUSU_ZAPISU = 8;

export type SpolupraceKlasifikaceChyb = {
  jeKonfliktZapisu: (error: unknown) => boolean;
  jeNejasnyZapis: (error: unknown) => boolean;
};

export type SpolupraceIo = {
  nacist: () => Promise<CteniSpoluprace>;
  /**
   * `etag` null je první založení a nesmí přepsat už existující dokument.
   * Při úpravě je to značka z HEAD, ne z těla odpovědi.
   */
  ulozit: (dokument: SpolupraceDokument, etag: string | null) => Promise<{ etag: string }>;
};

type Potvrzeni =
  | { typ: "shoda"; dokument: SpolupraceDokument; etag: string }
  | { typ: "jiny" }
  | { typ: "chybi" }
  | { typ: "neplatny" }
  | { typ: "nelzePrect" };

export async function nacistSpolupraci(io: Pick<SpolupraceIo, "nacist">): Promise<CteniSpoluprace> {
  return bezpecneNacist(io as SpolupraceIo);
}

async function bezpecneNacist(io: SpolupraceIo): Promise<CteniSpoluprace> {
  try {
    const cteni = await io.nacist();
    if (cteni.stav === "platny" && cteni.etag.trim() === "") return { stav: "nedostupne" };
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

async function potvrdit(io: SpolupraceIo, ocekavany: SpolupraceDokument): Promise<Potvrzeni> {
  const cteni = await bezpecneNacist(io);
  if (cteni.stav === "nedostupne") return { typ: "nelzePrect" };
  if (cteni.stav === "neplatny") return { typ: "neplatny" };
  if (cteni.stav === "neexistuje") return { typ: "chybi" };
  if (stejnaSpoluprace(cteni.dokument, ocekavany)) {
    return { typ: "shoda", dokument: cteni.dokument, etag: cteni.etag };
  }
  return { typ: "jiny" };
}

/**
 * Čerstvé načtení, změna na kopii, validace a podmíněný zápis.
 * Úspěch vrací až po potvrzení zápisu. Neplatný dokument ani chyba čtení se nepřepisují.
 */
export async function provestPrikazSpoluprace(
  io: SpolupraceIo,
  prikaz: PrikazSpoluprace,
  klasifikace: SpolupraceKlasifikaceChyb,
): Promise<VysledekSpoluprace> {
  let posledniBylKonflikt = false;

  for (let pokus = 1; pokus <= SPOLUPRACE_MAX_POKUSU_ZAPISU; pokus += 1) {
    const cteni = await bezpecneNacist(io);
    if (cteni.stav === "nedostupne") {
      return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
    }
    if (cteni.stav === "neplatny") {
      return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
    }

    const zaklad = cteni.stav === "platny" ? cteni.dokument : null;
    const etag = cteni.stav === "platny" ? cteni.etag : null;
    const rozhodnuti = rozhodnoutSpolupraci(zaklad, prikaz);
    if (rozhodnuti.typ === "hotovo") {
      return { stav: "ulozeno", dokument: rozhodnuti.dokument, etag, bezeZmeny: true };
    }
    if (rozhodnuti.typ === "neplatne") {
      return { stav: "neplatne", hlaska: rozhodnuti.hlaska };
    }

    const znovu = validovatSpolupraci(rozhodnuti.dokument);
    if (!znovu.ok) return { stav: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };

    try {
      const zapsano = await io.ulozit(znovu.dokument, etag);
      if (typeof zapsano.etag === "string" && zapsano.etag.trim() !== "") {
        return { stav: "ulozeno", dokument: znovu.dokument, etag: zapsano.etag, bezeZmeny: false };
      }
      const kontrola = await potvrdit(io, znovu.dokument);
      if (kontrola.typ === "shoda") {
        return { stav: "ulozeno", dokument: kontrola.dokument, etag: kontrola.etag, bezeZmeny: false };
      }
      return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
    } catch (error) {
      const kontrola = await potvrdit(io, znovu.dokument);
      if (kontrola.typ === "shoda") {
        return { stav: "ulozeno", dokument: kontrola.dokument, etag: kontrola.etag, bezeZmeny: false };
      }
      if (kontrola.typ === "neplatny") {
        return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
      }
      if (kontrola.typ === "nelzePrect") {
        return klasifikace.jeNejasnyZapis(error)
          ? { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno }
          : { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
      }
      if (klasifikace.jeKonfliktZapisu(error) || (etag === null && kontrola.typ === "jiny")) {
        posledniBylKonflikt = true;
        continue;
      }
      if (klasifikace.jeNejasnyZapis(error)) {
        posledniBylKonflikt = false;
        continue;
      }
      return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
    }
  }

  if (posledniBylKonflikt) return { stav: "konflikt", hlaska: SPOLUPRACE_HLASKY.vycerpano };
  return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
}
