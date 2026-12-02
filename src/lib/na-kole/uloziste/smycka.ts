import { validovatNaKoleDokument, type NaKoleDokument } from "@/lib/na-kole/model";
import {
  rozhodnoutNaKolePrikaz,
  stejnyNaKoleDokument,
  type NaKolePrikaz,
} from "./prikazy";
import {
  NA_KOLE_HLASKY,
  type NacteniNaKoleDokumentu,
  type VysledekNaKoleZapisu,
} from "./vysledky";

/** Stejný strop jako ověřený zápis kulturní BRÁNY. Další pokus už se nekoná. */
export const NA_KOLE_MAX_POKUSU_ZAPISU = 8;

export type NaKoleUlozisteIo = {
  nacist: () => Promise<NacteniNaKoleDokumentu>;
  /**
   * `etag` null je první založení a nesmí přepsat už existující dokument.
   * Při úpravě je to značka z HEAD, ne z těla odpovědi.
   */
  ulozit: (dokument: NaKoleDokument, etag: string | null) => Promise<{ etag: string }>;
};

export type NaKoleKlasifikaceChyb = {
  jeKonfliktZapisu: (error: unknown) => boolean;
  jeNejasnyZapis: (error: unknown) => boolean;
};

type PotvrzeniZapisu =
  | { typ: "shoda"; dokument: NaKoleDokument; etag: string }
  | { typ: "jiny" }
  | { typ: "chybi" }
  | { typ: "neplatny" }
  | { typ: "nelzePrect" };

function ulozeno(dokument: NaKoleDokument, etag: string | null): VysledekNaKoleZapisu {
  return { stav: "ulozeno", dokument, etag, hlaska: NA_KOLE_HLASKY.ulozeno };
}

async function bezpecneNacist(io: NaKoleUlozisteIo): Promise<NacteniNaKoleDokumentu> {
  try {
    const cteni = await io.nacist();
    if (cteni.stav === "platny" && cteni.etag.trim() === "") {
      return { stav: "nedostupne" };
    }
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

async function potvrditZapis(
  io: NaKoleUlozisteIo,
  ocekavany: NaKoleDokument,
): Promise<PotvrzeniZapisu> {
  const cteni = await bezpecneNacist(io);
  if (cteni.stav === "nedostupne") return { typ: "nelzePrect" };
  if (cteni.stav === "neplatny") return { typ: "neplatny" };
  if (cteni.stav === "neexistuje") return { typ: "chybi" };
  if (stejnyNaKoleDokument(cteni.dokument, ocekavany)) {
    return { typ: "shoda", dokument: cteni.dokument, etag: cteni.etag };
  }
  return { typ: "jiny" };
}

/**
 * Čerstvé načtení, změna na kopii, validace a podmíněný zápis.
 * Úspěch vrací až po potvrzení zápisu. Neplatný dokument ani chyba čtení se nepřepisují.
 */
export async function provestNaKolePrikaz(
  io: NaKoleUlozisteIo,
  prikaz: NaKolePrikaz,
  klasifikace: NaKoleKlasifikaceChyb,
): Promise<VysledekNaKoleZapisu> {
  let posledniBylKonflikt = false;

  for (let pokus = 1; pokus <= NA_KOLE_MAX_POKUSU_ZAPISU; pokus += 1) {
    const cteni = await bezpecneNacist(io);
    if (cteni.stav === "nedostupne") {
      return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
    }
    if (cteni.stav === "neplatny") {
      return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
    }

    const zaklad = cteni.stav === "platny" ? cteni.dokument : null;
    const etag = cteni.stav === "platny" ? cteni.etag : null;
    const rozhodnuti = rozhodnoutNaKolePrikaz(zaklad, prikaz);

    if (rozhodnuti.typ === "hotovo") return ulozeno(rozhodnuti.dokument, etag);
    if (rozhodnuti.typ === "konflikt") {
      return {
        stav: "konflikt",
        duvod: "udaj",
        hlaska: NA_KOLE_HLASKY.konflikt,
      };
    }
    if (rozhodnuti.typ === "neplatne") {
      return { stav: "neplatne", chyby: rozhodnuti.chyby, hlaska: NA_KOLE_HLASKY.neplatne };
    }

    const znovu = validovatNaKoleDokument(rozhodnuti.dokument);
    if (!znovu.ok) {
      return { stav: "neplatne", chyby: znovu.chyby, hlaska: NA_KOLE_HLASKY.neplatne };
    }

    try {
      const zapsano = await io.ulozit(znovu.dokument, etag);
      if (typeof zapsano.etag === "string" && zapsano.etag.trim() !== "") {
        return ulozeno(znovu.dokument, zapsano.etag);
      }
      const potvrzeni = await potvrditZapis(io, znovu.dokument);
      if (potvrzeni.typ === "shoda") return ulozeno(potvrzeni.dokument, potvrzeni.etag);
      return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
    } catch (error) {
      const potvrzeni = await potvrditZapis(io, znovu.dokument);
      if (potvrzeni.typ === "shoda") return ulozeno(potvrzeni.dokument, potvrzeni.etag);
      if (potvrzeni.typ === "neplatny") {
        return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
      }
      if (potvrzeni.typ === "nelzePrect") {
        return klasifikace.jeNejasnyZapis(error)
          ? { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno }
          : { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
      }
      if (
        klasifikace.jeKonfliktZapisu(error) ||
        (etag === null && potvrzeni.typ === "jiny")
      ) {
        posledniBylKonflikt = true;
        continue;
      }
      if (klasifikace.jeNejasnyZapis(error)) {
        posledniBylKonflikt = false;
        continue;
      }
      return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
    }
  }

  if (posledniBylKonflikt) {
    return {
      stav: "konflikt",
      duvod: "vycerpano",
      hlaska: NA_KOLE_HLASKY.vycerpano,
    };
  }
  return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
}

/** Načtení pro budoucí administraci. Hodí-li čtení výjimku, není to prázdný dokument. */
export async function nacistNaKoleDokument(
  io: Pick<NaKoleUlozisteIo, "nacist">,
): Promise<NacteniNaKoleDokumentu> {
  return bezpecneNacist(io as NaKoleUlozisteIo);
}
