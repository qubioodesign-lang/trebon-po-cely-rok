/**
 * Výpočet Pozornosti z už uložených zastávek a spolupráce.
 * Nic nezapisuje a veřejné vyhodnocení provozu nemění.
 *
 * Předstih Platnosti je 7 kalendářních dní k poslednímu krytému dni.
 * Automatická mezera začíná až další den, proto se hledá do dneška + 8.
 * Konec za 7 dní důvod je. Konec za 8 dní důvod není.
 */

import { pridatDny, type BranaDatum } from "@/lib/brana/cas";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { isoZDatumu, stavDne } from "@/lib/na-kole/vyhodnoceni";

export const PREDSTIH_PLATNOSTI_DNU = 7;

export const VYCHOZI_TERMIN_KONTAKTU = { mesic: 3, den: 1 } as const;

export const TEXT_KONTROLA_BEZ_TERMINU = "Kontrola \u2013 nestanoven termín";

export type TerminKontaktu = { mesic: number; den: number };

export type DuvodPozornosti =
  | { typ: "platnost" }
  | { typ: "kontrola"; termin: "stanoven" | "nestanoven" }
  | { typ: "kontakt" };

export type PolozkaPozornosti = {
  id: string;
  nazev: string;
  duvody: readonly DuvodPozornosti[];
};

/** Údaje spolupráce, které výpočet Kontaktu čte. Celý záznam sem patří. */
export type PodkladSpolupracePozornosti = {
  mistoId: string;
  generace: string;
  telefon: string | null;
  overeniKontaktu: string | null;
  odkazy: readonly { generace: string; stav: "platny" | "neplatny" }[];
};

const VZOR_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function textDuvoduPozornosti(duvod: DuvodPozornosti): string {
  if (duvod.typ === "platnost") return "Platnost";
  if (duvod.typ === "kontakt") return "Kontakt";
  if (duvod.termin === "nestanoven") return TEXT_KONTROLA_BEZ_TERMINU;
  return "Kontrola";
}

function jeVRozsahu(iso: string, od: string, konec: string): boolean {
  return iso >= od && iso <= konec;
}

/**
 * Den bez výjimky, sezony i platného běžného týdne.
 * Stejné pořadí jako stavDne. Vědomé Nezjištěno mezera není.
 */
function jeAutomatickaMezera(misto: NaKoleMisto, datum: BranaDatum): boolean {
  const iso = isoZDatumu(datum);
  for (const vyjimka of misto.vyjimky) {
    if (jeVRozsahu(iso, vyjimka.od, vyjimka.do)) return false;
  }
  for (const sezona of misto.sezony) {
    if (jeVRozsahu(iso, sezona.od, sezona.do)) return false;
  }
  const platnost = misto.bezny.platnost;
  if (platnost.typ === "neomezena") return false;
  return !jeVRozsahu(iso, platnost.od, platnost.do);
}

function maDuvodPlatnosti(misto: NaKoleMisto, dnes: BranaDatum): boolean {
  if (!misto.verejne) return false;
  for (let offset = 0; offset <= PREDSTIH_PLATNOSTI_DNU + 1; offset += 1) {
    if (jeAutomatickaMezera(misto, pridatDny(dnes, offset))) return true;
  }
  return false;
}

function duvodKontroly(misto: NaKoleMisto, dnes: BranaDatum): DuvodPozornosti | null {
  const termin = misto.kontrola.nejblizsiKontrola;
  if (termin === null || !VZOR_DATA.test(termin)) {
    return { typ: "kontrola", termin: "nestanoven" };
  }
  if (isoZDatumu(dnes) >= termin) return { typ: "kontrola", termin: "stanoven" };
  return null;
}

function maPlatnyOdkaz(zaznam: PodkladSpolupracePozornosti): boolean {
  return zaznam.odkazy.some(
    (odkaz) => odkaz.stav === "platny" && odkaz.generace === zaznam.generace,
  );
}

function maUlozenyTelefon(zaznam: PodkladSpolupracePozornosti | undefined): boolean {
  return typeof zaznam?.telefon === "string" && zaznam.telefon.trim() !== "";
}

function terminUzNastal(dnes: BranaDatum, termin: TerminKontaktu): boolean {
  if (dnes.mesic !== termin.mesic) return dnes.mesic > termin.mesic;
  return dnes.den >= termin.den;
}

function overenoVAktualnimRoce(datum: string | null, rok: number): boolean {
  if (datum === null || !VZOR_DATA.test(datum)) return false;
  return Number(datum.slice(0, 4)) === rok;
}

function maDuvodKontaktu(
  misto: NaKoleMisto,
  spoluprace: readonly PodkladSpolupracePozornosti[],
  dnes: BranaDatum,
  termin: TerminKontaktu,
): boolean {
  if (!terminUzNastal(dnes, termin)) return false;
  const zaznam = spoluprace.find((polozka) => polozka.mistoId === misto.id);
  if (!zaznam) return false;
  if (!maUlozenyTelefon(zaznam) && !maPlatnyOdkaz(zaznam)) return false;
  return !overenoVAktualnimRoce(zaznam.overeniKontaktu, dnes.rok);
}

export function sestavitPozornost(
  mista: readonly NaKoleMisto[],
  spoluprace: readonly PodkladSpolupracePozornosti[],
  dnes: BranaDatum,
  terminKontaktu: TerminKontaktu = VYCHOZI_TERMIN_KONTAKTU,
): PolozkaPozornosti[] {
  const polozky: PolozkaPozornosti[] = [];
  for (const misto of mista) {
    const duvody: DuvodPozornosti[] = [];
    if (maDuvodPlatnosti(misto, dnes)) duvody.push({ typ: "platnost" });
    const kontrola = duvodKontroly(misto, dnes);
    if (kontrola) duvody.push(kontrola);
    if (maDuvodKontaktu(misto, spoluprace, dnes, terminKontaktu)) {
      duvody.push({ typ: "kontakt" });
    }
    if (duvody.length === 0) continue;
    polozky.push({ id: misto.id, nazev: misto.nazev, duvody });
  }
  polozky.sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
  return polozky;
}

/**
 * Datum posledního krytého dne před první automatickou mezerou v předstihu.
 * Stejné hledání mezery jako důvod Platnost. Sestavení seznamu nemění.
 */
function konecSouvislePlatnosti(
  misto: NaKoleMisto,
  dnes: BranaDatum,
): { iso: string; uzSkoncila: boolean } | "bez-predchoziho-kryti" | null {
  let mezera: BranaDatum | null = null;
  for (let offset = 0; offset <= PREDSTIH_PLATNOSTI_DNU + 1; offset += 1) {
    const den = pridatDny(dnes, offset);
    if (jeAutomatickaMezera(misto, den)) {
      mezera = den;
      break;
    }
  }
  if (mezera === null) return null;
  let den = pridatDny(mezera, -1);
  for (let i = 0; i < 366 * 8; i += 1) {
    if (!jeAutomatickaMezera(misto, den)) {
      const iso = isoZDatumu(den);
      return { iso, uzSkoncila: iso < isoZDatumu(dnes) };
    }
    den = pridatDny(den, -1);
  }
  return "bez-predchoziho-kryti";
}

export function textKratkehoData(iso: string): string {
  return `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}.`;
}

/** Srozumitelný řádek už zjištěného důvodu. Nový důvod nepřidává. */
export function textRadkuPozornosti(
  misto: NaKoleMisto,
  duvod: DuvodPozornosti,
  dnes: BranaDatum,
): string {
  if (duvod.typ === "platnost") {
    const konec = konecSouvislePlatnosti(misto, dnes);
    if (konec === null) return "Platnost";
    if (konec === "bez-predchoziho-kryti") return "Platnost není pokrytá";
    const datum = textKratkehoData(konec.iso);
    return konec.uzSkoncila ? `Platnost skončila ${datum}` : `Platnost končí ${datum}`;
  }
  if (duvod.typ === "kontakt") return "Ověřit kontakt";
  if (duvod.termin === "nestanoven") return TEXT_KONTROLA_BEZ_TERMINU;
  const termin = misto.kontrola.nejblizsiKontrola;
  if (termin === null || !VZOR_DATA.test(termin)) return TEXT_KONTROLA_BEZ_TERMINU;
  return `Kontrola od ${textKratkehoData(termin)}`;
}

/** Zveřejněné zastávky, jejichž dnešní provoz je Nezjištěno. Pohled administrace nečte. */
export function pocetNezjistenoDnes(
  mista: readonly NaKoleMisto[],
  dnes: BranaDatum,
): number {
  return mista.filter(
    (misto) => misto.verejne && stavDne(misto, dnes).stav === "nezjisteno",
  ).length;
}
