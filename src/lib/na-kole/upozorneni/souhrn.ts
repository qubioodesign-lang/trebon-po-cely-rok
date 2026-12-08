import { BlobPreconditionFailedError } from "@/lib/blob-sit";
import { okamzikVPraze } from "@/lib/brana/cas";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import {
  sestavitPozornost,
  VYCHOZI_TERMIN_KONTAKTU,
  type PodkladSpolupracePozornosti,
  type TerminKontaktu,
} from "@/lib/na-kole/pozornost/vypocet";
import type { CteniUpozorneni, UpozorneniIo } from "./smycka";
import type { PosledniSouhrn, UpozorneniDokument } from "./typy";
import { sestavitDokumentUpozorneni, stejnyDokument, validovatUpozorneni } from "./validace";

export const TITULEK_SOUHRNU = "BRÁNA · NA KOLE";

export type ZpravaSouhrnu = {
  title: typeof TITULEK_SOUHRNU;
  body: string;
};

export type PodkladySouhrnu =
  | { ok: true; mista: readonly NaKoleMisto[]; spoluprace: readonly PodkladSpolupracePozornosti[] }
  | { ok: false };

export type VysledekSouhrnu =
  | { stav: "mimoTermin" }
  | { stav: "bezPodkladu" }
  | { stav: "bezPozornosti" }
  | { stav: "jizObsadeno" }
  | { stav: "odeslano"; pocet: number }
  | { stav: "doruceniSelhalo" }
  | { stav: "doruceniNejiste" }
  | { stav: "zapisPoDoruceniSelhal" }
  | { stav: "nepodariloSe" };

/** Návrat stávajícího kulturního odesílače. Samotný odesílač se nemění. */
export type VysledekKulturnihoOdeslani =
  | { uspech: true }
  | { uspech: false; chyba: string; statusCode?: number };

export type VysledekDoruceni = true | false | "nejiste";

/** Přesná věta odesílače pro chybu, která vznikne ještě před síťovým pokusem. */
export const CHYBA_VAPID_PRED_ODESLANIM = "VAPID klíče nejsou nakonfigurované.";

/**
 * Chybějící, vypnutý nebo neplatný odběr znamená, že odesílač se nevolá.
 * To je jisté neodeslání.
 */
export function jeJisteNeodeslanoPredPokusem(odber: {
  nacteno: boolean;
  aktivni: boolean;
  platnaSubscription: boolean;
}): boolean {
  return !odber.nacteno || !odber.aktivni || !odber.platnaSubscription;
}

/**
 * Kulturní odesílač umí odlišit chybějící klíč a odmítnutou subscription 404/410.
 * Každý jiný neúspěch po pokusu o doručení je nejistý.
 */
export function klasifikovatVysledekKulturnihoOdeslani(
  vysledek: VysledekKulturnihoOdeslani,
): VysledekDoruceni {
  if (vysledek.uspech) return true;
  if (vysledek.chyba === CHYBA_VAPID_PRED_ODESLANIM && vysledek.statusCode === undefined) return false;
  if (vysledek.statusCode === 404 || vysledek.statusCode === 410) return false;
  return "nejiste";
}

const MAX_POKUSU = 4;

function pad2(cislo: number): string {
  return String(cislo).padStart(2, "0");
}

/** Pondělí nebo čtvrtek, celá hodina 9 v Europe/Prague. Mimo okno nic nevrací. */
export function slotSouhrnu(okamzik: Date): string | null {
  const praha = okamzikVPraze(okamzik);
  if (praha.hodina !== 9) return null;
  if (praha.denVTydnu !== 1 && praha.denVTydnu !== 4) return null;
  return `${praha.rok}-${pad2(praha.mesic)}-${pad2(praha.den)}`;
}

/** Počet je počet zastávek. Nula nemá zprávu. Od pěti platí tvar pro více. */
export function textSouhrnu(pocet: number): ZpravaSouhrnu | null {
  if (!Number.isInteger(pocet) || pocet <= 0) return null;
  if (pocet === 1) return { title: TITULEK_SOUHRNU, body: "Pozornost vyžaduje 1 zastávka." };
  if (pocet <= 4) return { title: TITULEK_SOUHRNU, body: `Pozornost vyžadují ${pocet} zastávky.` };
  return { title: TITULEK_SOUHRNU, body: `Pozornost vyžaduje ${pocet} zastávek.` };
}

function jeKonflikt(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

async function nacist(io: UpozorneniIo): Promise<CteniUpozorneni> {
  try {
    const cteni = await io.nacist();
    if (cteni.stav === "platny" && cteni.etag.trim() === "") return { stav: "nedostupne" };
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

function terminZCteni(cteni: CteniUpozorneni): TerminKontaktu | null {
  if (cteni.stav === "neexistuje") return { mesic: VYCHOZI_TERMIN_KONTAKTU.mesic, den: VYCHOZI_TERMIN_KONTAKTU.den };
  if (cteni.stav === "platny") return cteni.dokument.terminKontaktu;
  return null;
}

function slotObsazen(dokument: UpozorneniDokument, slot: string): boolean {
  const souhrn = dokument.posledniSouhrn;
  return souhrn?.slot === slot && (souhrn.stav === "rezervovano" || souhrn.stav === "odeslano");
}

async function zapsat(
  io: UpozorneniIo,
  dokument: UpozorneniDokument,
  etag: string | null,
): Promise<{ ok: true; etag: string } | { ok: false; konflikt: boolean }> {
  const overeno = validovatUpozorneni(dokument);
  if (!overeno.ok) return { ok: false, konflikt: false };
  try {
    const zapsano = await io.ulozit(overeno.dokument, etag);
    if (typeof zapsano.etag === "string" && zapsano.etag.trim() !== "") return { ok: true, etag: zapsano.etag };
    const kontrola = await nacist(io);
    if (kontrola.stav === "platny" && stejnyDokument(kontrola.dokument, overeno.dokument)) {
      return { ok: true, etag: kontrola.etag };
    }
    return { ok: false, konflikt: false };
  } catch (error) {
    const kontrola = await nacist(io);
    if (kontrola.stav === "platny" && stejnyDokument(kontrola.dokument, overeno.dokument)) {
      return { ok: true, etag: kontrola.etag };
    }
    return { ok: false, konflikt: jeKonflikt(error) };
  }
}

function rozhodnoutDoruceni(vysledek: VysledekDoruceni): "odeslano" | "uvolnit" | "podrzet" {
  if (vysledek === true) return "odeslano";
  if (vysledek === false) return "uvolnit";
  return "podrzet";
}

/**
 * Rezervuje dnešní slot, předá zprávu náhradnímu doručení a teprve potom zapíše odeslání.
 * Nula, okno mimo termín a poškozené podklady se nezapisují.
 * Jisté neodeslání rezervaci uvolní. Nejistý výsledek i výjimka po pokusu ji ponechá.
 * Neúspěšný zápis stavu odesláno rezervaci také ponechá, takže stejný slot znovu neodešle.
 * Starší rezervace další pondělí nebo čtvrtek neblokuje.
 */
export async function vyhodnotitSouhrn(
  io: UpozorneniIo,
  podklady: PodkladySouhrnu,
  okamzik: Date,
  dorucit: (zprava: ZpravaSouhrnu) => Promise<VysledekDoruceni>,
): Promise<VysledekSouhrnu> {
  const slot = slotSouhrnu(okamzik);
  if (slot === null) return { stav: "mimoTermin" };
  if (!podklady.ok) return { stav: "bezPodkladu" };

  const prvni = await nacist(io);
  if (prvni.stav === "nedostupne" || prvni.stav === "neplatny") return { stav: "bezPodkladu" };
  const termin = terminZCteni(prvni);
  if (!termin) return { stav: "bezPodkladu" };
  if (prvni.stav === "platny" && slotObsazen(prvni.dokument, slot)) return { stav: "jizObsadeno" };

  const praha = okamzikVPraze(okamzik);
  const pocetPred = sestavitPozornost(podklady.mista, podklady.spoluprace, praha, termin).length;
  if (pocetPred === 0) return { stav: "bezPozornosti" };

  const rezervace = await rezervovat(io, slot);
  if (rezervace.stav === "obsazeno") return { stav: "jizObsadeno" };
  if (rezervace.stav !== "rezervovano") return { stav: "nepodariloSe" };

  const poRezervaci = await nacist(io);
  if (poRezervaci.stav !== "platny") {
    await vratitSouhrn(io, slot, rezervace.predchozi);
    return { stav: "nepodariloSe" };
  }
  const pocet = sestavitPozornost(podklady.mista, podklady.spoluprace, praha, poRezervaci.dokument.terminKontaktu).length;
  const zprava = textSouhrnu(pocet);
  if (!zprava) {
    await vratitSouhrn(io, slot, rezervace.predchozi);
    return { stav: "bezPozornosti" };
  }

  let rozhodnuti: "odeslano" | "uvolnit" | "podrzet";
  try {
    rozhodnuti = rozhodnoutDoruceni(await dorucit(zprava));
  } catch {
    rozhodnuti = "podrzet";
  }

  if (rozhodnuti === "podrzet") return { stav: "doruceniNejiste" };
  if (rozhodnuti === "uvolnit") {
    await vratitSouhrn(io, slot, rezervace.predchozi);
    return { stav: "doruceniSelhalo" };
  }

  const potvrzeno = await potvrditOdeslani(io, slot);
  if (!potvrzeno) return { stav: "zapisPoDoruceniSelhal" };
  return { stav: "odeslano", pocet };
}

async function rezervovat(
  io: UpozorneniIo,
  slot: string,
): Promise<{ stav: "rezervovano"; predchozi: PosledniSouhrn | undefined } | { stav: "obsazeno" } | { stav: "selhalo" }> {
  for (let pokus = 1; pokus <= MAX_POKUSU; pokus += 1) {
    const cteni = await nacist(io);
    if (cteni.stav === "nedostupne" || cteni.stav === "neplatny") return { stav: "selhalo" };
    const termin = terminZCteni(cteni);
    if (!termin) return { stav: "selhalo" };
    if (cteni.stav === "platny" && slotObsazen(cteni.dokument, slot)) return { stav: "obsazeno" };
    const predchozi = cteni.stav === "platny" ? cteni.dokument.posledniSouhrn : undefined;
    const cil = sestavitDokumentUpozorneni(termin.mesic, termin.den, { slot, stav: "rezervovano" });
    const zapis = await zapsat(io, cil, cteni.stav === "platny" ? cteni.etag : null);
    if (zapis.ok) return { stav: "rezervovano", predchozi };
    if (!zapis.konflikt) return { stav: "selhalo" };
  }
  return { stav: "selhalo" };
}

async function potvrditOdeslani(io: UpozorneniIo, slot: string): Promise<boolean> {
  for (let pokus = 1; pokus <= MAX_POKUSU; pokus += 1) {
    const cteni = await nacist(io);
    if (cteni.stav !== "platny") return false;
    if (cteni.dokument.posledniSouhrn?.slot === slot && cteni.dokument.posledniSouhrn.stav === "odeslano") return true;
    const cil = sestavitDokumentUpozorneni(cteni.dokument.terminKontaktu.mesic, cteni.dokument.terminKontaktu.den, {
      slot,
      stav: "odeslano",
    });
    const zapis = await zapsat(io, cil, cteni.etag);
    if (zapis.ok) return true;
    if (!zapis.konflikt) return false;
  }
  return false;
}

async function vratitSouhrn(io: UpozorneniIo, slot: string, predchozi: PosledniSouhrn | undefined): Promise<boolean> {
  for (let pokus = 1; pokus <= MAX_POKUSU; pokus += 1) {
    const cteni = await nacist(io);
    if (cteni.stav !== "platny") return false;
    const souhrn = cteni.dokument.posledniSouhrn;
    if (souhrn?.slot !== slot || souhrn.stav !== "rezervovano") return false;
    const cil = sestavitDokumentUpozorneni(cteni.dokument.terminKontaktu.mesic, cteni.dokument.terminKontaktu.den, predchozi);
    const zapis = await zapsat(io, cil, cteni.etag);
    if (zapis.ok) return true;
    if (!zapis.konflikt) return false;
  }
  return false;
}
