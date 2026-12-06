import { BlobPreconditionFailedError } from "@/lib/blob-sit";
import { VYCHOZI_TERMIN_KONTAKTU, type TerminKontaktu } from "@/lib/na-kole/pozornost/vypocet";
import {
  HLASKA_TERMIN_KONFLIKT,
  HLASKA_TERMIN_NEDOSTUPNE,
  HLASKA_TERMIN_NENACTENO,
  HLASKA_TERMIN_NEPLATNY,
  HLASKA_TERMIN_NEPOTVRZENO,
  HLASKA_TERMIN_POSKOZENY,
  type UpozorneniDokument,
} from "./typy";
import { dokumentTerminu, jePlatnyTerminKontaktu, stejnyTermin, validovatUpozorneni } from "./validace";

/**
 * Čtyři výsledky čtení. Chybějící dokument zůstane chybějící.
 * Poškozený obsah ani výpadek se nenahrazují výchozím zápisem.
 */
export type CteniUpozorneni =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: UpozorneniDokument; etag: string }
  | { stav: "neplatny"; etag: string | null }
  | { stav: "nedostupne" };

export type VysledekUlozeniTerminu =
  | { stav: "ulozeno"; dokument: UpozorneniDokument; etag: string; bezeZmeny: boolean }
  | { stav: "neplatne"; hlaska: string }
  | { stav: "konflikt"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string }
  | { stav: "nepotvrzeno"; hlaska: string }
  | { stav: "neplatnyDokument"; hlaska: string };

export type UpozorneniIo = {
  nacist: () => Promise<CteniUpozorneni>;
  ulozit: (dokument: UpozorneniDokument, etag: string | null) => Promise<{ etag: string }>;
};

export type TerminProVypocet =
  | { ok: true; termin: TerminKontaktu; etag: string | null }
  | { ok: false; hlaska: string };

/** Chybějící dokument je 1. březen. Čtení nic nezapisuje. */
export function terminProVypocet(cteni: CteniUpozorneni): TerminProVypocet {
  if (cteni.stav === "neexistuje") {
    return { ok: true, termin: { mesic: VYCHOZI_TERMIN_KONTAKTU.mesic, den: VYCHOZI_TERMIN_KONTAKTU.den }, etag: null };
  }
  if (cteni.stav === "platny") {
    return { ok: true, termin: cteni.dokument.terminKontaktu, etag: cteni.etag };
  }
  if (cteni.stav === "neplatny") return { ok: false, hlaska: HLASKA_TERMIN_POSKOZENY };
  return { ok: false, hlaska: HLASKA_TERMIN_NENACTENO };
}

async function bezpecneNacist(io: UpozorneniIo): Promise<CteniUpozorneni> {
  try {
    const cteni = await io.nacist();
    if (cteni.stav === "platny" && cteni.etag.trim() === "") return { stav: "nedostupne" };
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

function jeKonflikt(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

/**
 * Jedna podmíněná výměna termínu. Poškozený dokument se nepřepisuje.
 * Jiná značka než ta, kterou redaktor viděl, zápis zastaví.
 */
export async function ulozitTermin(
  io: UpozorneniIo,
  mesic: number,
  den: number,
  ocekavanyEtag: string | null,
): Promise<VysledekUlozeniTerminu> {
  if (!jePlatnyTerminKontaktu(mesic, den)) {
    return { stav: "neplatne", hlaska: HLASKA_TERMIN_NEPLATNY };
  }
  const cteni = await bezpecneNacist(io);
  if (cteni.stav === "nedostupne") return { stav: "nedostupne", hlaska: HLASKA_TERMIN_NEDOSTUPNE };
  if (cteni.stav === "neplatny") return { stav: "neplatnyDokument", hlaska: HLASKA_TERMIN_POSKOZENY };

  const cil = dokumentTerminu(mesic, den);
  const overeno = validovatUpozorneni(cil);
  if (!overeno.ok) return { stav: "neplatne", hlaska: HLASKA_TERMIN_NEPLATNY };

  if (cteni.stav === "platny" && stejnyTermin(cteni.dokument, cil)) {
    return { stav: "ulozeno", dokument: cteni.dokument, etag: cteni.etag, bezeZmeny: true };
  }
  if (cteni.stav === "neexistuje" && ocekavanyEtag !== null) {
    return { stav: "konflikt", hlaska: HLASKA_TERMIN_KONFLIKT };
  }
  if (cteni.stav === "platny" && cteni.etag !== ocekavanyEtag) {
    return { stav: "konflikt", hlaska: HLASKA_TERMIN_KONFLIKT };
  }

  const etagZapisu = cteni.stav === "platny" ? cteni.etag : null;
  try {
    const zapsano = await io.ulozit(overeno.dokument, etagZapisu);
    if (typeof zapsano.etag === "string" && zapsano.etag.trim() !== "") {
      return { stav: "ulozeno", dokument: overeno.dokument, etag: zapsano.etag, bezeZmeny: false };
    }
    return potvrditNebo(io, overeno.dokument, { stav: "nepotvrzeno", hlaska: HLASKA_TERMIN_NEPOTVRZENO });
  } catch (error) {
    const poChybe = await potvrditNebo(io, overeno.dokument, {
      stav: "nedostupne",
      hlaska: HLASKA_TERMIN_NEDOSTUPNE,
    });
    if (poChybe.stav === "ulozeno" || poChybe.stav === "neplatnyDokument") return poChybe;
    if (jeKonflikt(error)) return { stav: "konflikt", hlaska: HLASKA_TERMIN_KONFLIKT };
    return { stav: "nedostupne", hlaska: HLASKA_TERMIN_NEDOSTUPNE };
  }
}

async function potvrditNebo(
  io: UpozorneniIo,
  cil: UpozorneniDokument,
  jinak: VysledekUlozeniTerminu,
): Promise<VysledekUlozeniTerminu> {
  const kontrola = await bezpecneNacist(io);
  if (kontrola.stav === "platny" && stejnyTermin(kontrola.dokument, cil)) {
    return { stav: "ulozeno", dokument: kontrola.dokument, etag: kontrola.etag, bezeZmeny: false };
  }
  if (kontrola.stav === "neplatny") return { stav: "neplatnyDokument", hlaska: HLASKA_TERMIN_POSKOZENY };
  return jinak;
}
