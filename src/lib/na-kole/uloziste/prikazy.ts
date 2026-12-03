import {
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleValidacniChyba,
} from "@/lib/na-kole/model";
import { aplikovatVyber, type NaKoleAkceVyberu } from "@/lib/na-kole/vyber";

/**
 * Operace nad dokumentem, nezávislé na formuláři.
 * Založení, úprava provozu, sezony, výjimky, zdrojů, kontroly,
 * viditelnosti jsou náhrada místa. Odstranění je samostatný příkaz.
 * Výběr mění pořadí v jednom zápisu, protože se týká víc míst najednou.
 * Jednotkou souběhu u náhrady je celé místo: úprava jiného místa se zachová,
 * odlišná úprava téhož místa se nepřeplácne.
 */
export type NaKolePrikaz =
  | { typ: "zalozitDokument" }
  | { typ: "zalozitMisto"; misto: unknown }
  | { typ: "nahraditMisto"; id: string; puvodni: unknown; nove: unknown }
  | { typ: "odebratMisto"; id: string; puvodni: unknown }
  | { typ: "zmenitVyber"; id: string; akce: NaKoleAkceVyberu };

export function prikazZmenitVyber(id: string, akce: NaKoleAkceVyberu): NaKolePrikaz {
  return { typ: "zmenitVyber", id, akce };
}

export type RozhodnutiNaKolePrikazu =
  | { typ: "hotovo"; dokument: NaKoleDokument }
  | { typ: "zapsat"; dokument: NaKoleDokument }
  | { typ: "konflikt" }
  | { typ: "neplatne"; chyby: readonly NaKoleValidacniChyba[] };

export function prikazZalozitDokument(): NaKolePrikaz {
  return { typ: "zalozitDokument" };
}

export function prikazZalozitMisto(misto: unknown): NaKolePrikaz {
  return { typ: "zalozitMisto", misto };
}

export function prikazNahraditMisto(
  id: string,
  puvodni: unknown,
  nove: unknown,
): NaKolePrikaz {
  return { typ: "nahraditMisto", id, puvodni, nove };
}

export function prikazOdebratMisto(id: string, puvodni: unknown): NaKolePrikaz {
  return { typ: "odebratMisto", id, puvodni };
}

export function stejnyNaKoleDokument(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function prazdnyDokument(): NaKoleDokument {
  return { verze: NA_KOLE_VERZE_DOKUMENTU, mista: [] };
}

function dokumentZMist(
  mista: readonly NaKoleMisto[],
):
  | { ok: true; dokument: NaKoleDokument }
  | { ok: false; chyby: readonly NaKoleValidacniChyba[] } {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista,
  });
  if (!vysledek.ok) return { ok: false, chyby: vysledek.chyby };
  return { ok: true, dokument: vysledek.dokument };
}

function kanonizovatMisto(
  misto: unknown,
):
  | { ok: true; misto: NaKoleMisto }
  | { ok: false; chyby: readonly NaKoleValidacniChyba[] } {
  const vysledek = dokumentZMist([misto as NaKoleMisto]);
  if (!vysledek.ok) return vysledek;
  const ulozene = vysledek.dokument.mista[0];
  if (!ulozene) {
    return {
      ok: false,
      chyby: [{ cesta: "mista", zprava: "Místo se nepodařilo ověřit." }],
    };
  }
  return { ok: true, misto: ulozene };
}

function stejneMisto(a: NaKoleMisto, b: NaKoleMisto): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function najitMisto(dokument: NaKoleDokument, id: string): NaKoleMisto | null {
  return dokument.mista.find((misto) => misto.id === id) ?? null;
}

/**
 * Vyhodnotí příkaz nad právě načteným dokumentem.
 * `null` znamená prokazatelně chybějící dokument, ne chybu čtení.
 * Stejný příkaz podruhé nezaloží druhé místo.
 */
export function rozhodnoutNaKolePrikaz(
  zaklad: NaKoleDokument | null,
  prikaz: NaKolePrikaz,
): RozhodnutiNaKolePrikazu {
  if (prikaz.typ === "zalozitDokument") {
    if (zaklad) return { typ: "hotovo", dokument: zaklad };
    const vysledek = dokumentZMist([]);
    if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
    return { typ: "zapsat", dokument: vysledek.dokument };
  }

  if (prikaz.typ === "zalozitMisto") {
    const misto = kanonizovatMisto(prikaz.misto);
    if (!misto.ok) return { typ: "neplatne", chyby: misto.chyby };
    if (!zaklad) {
      const vysledek = dokumentZMist([misto.misto]);
      if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
      return { typ: "zapsat", dokument: vysledek.dokument };
    }
    const soucasne = najitMisto(zaklad, misto.misto.id);
    if (soucasne) {
      if (stejneMisto(soucasne, misto.misto)) return { typ: "hotovo", dokument: zaklad };
      return { typ: "konflikt" };
    }
    const vysledek = dokumentZMist([...zaklad.mista, misto.misto]);
    if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
    return { typ: "zapsat", dokument: vysledek.dokument };
  }

  if (prikaz.typ === "odebratMisto") {
    if (!zaklad || !najitMisto(zaklad, prikaz.id)) {
      return { typ: "hotovo", dokument: zaklad ?? prazdnyDokument() };
    }
    const puvodni = kanonizovatMisto(prikaz.puvodni);
    if (!puvodni.ok) return { typ: "neplatne", chyby: puvodni.chyby };
    if (puvodni.misto.id !== prikaz.id) {
      return {
        typ: "neplatne",
        chyby: [{ cesta: "id", zprava: "Odstraňované místo nemá očekávané id." }],
      };
    }
    const soucasne = najitMisto(zaklad, prikaz.id);
    if (!soucasne || !stejneMisto(soucasne, puvodni.misto)) return { typ: "konflikt" };
    const vysledek = dokumentZMist(zaklad.mista.filter((misto) => misto.id !== prikaz.id));
    if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
    return { typ: "zapsat", dokument: vysledek.dokument };
  }

  if (prikaz.typ === "zmenitVyber") {
    if (!zaklad) return { typ: "konflikt" };
    const vyber = aplikovatVyber(zaklad.mista, prikaz.id, prikaz.akce);
    if (!vyber.ok) return { typ: "neplatne", chyby: [{ cesta: "vyber", zprava: vyber.hlaska }] };
    if (vyber.bezeZmeny) return { typ: "hotovo", dokument: zaklad };
    const vysledek = dokumentZMist(vyber.mista);
    if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
    return { typ: "zapsat", dokument: vysledek.dokument };
  }

  const nove = kanonizovatMisto(prikaz.nove);
  if (!nove.ok) return { typ: "neplatne", chyby: nove.chyby };
  if (nove.misto.id !== prikaz.id) {
    return {
      typ: "neplatne",
      chyby: [{ cesta: "id", zprava: "Id místa se změnou nemění. Nic nebylo uloženo." }],
    };
  }
  if (!zaklad) return { typ: "konflikt" };
  const soucasne = najitMisto(zaklad, prikaz.id);
  if (!soucasne) return { typ: "konflikt" };
  if (stejneMisto(soucasne, nove.misto)) return { typ: "hotovo", dokument: zaklad };

  const puvodni = kanonizovatMisto(prikaz.puvodni);
  if (!puvodni.ok) return { typ: "neplatne", chyby: puvodni.chyby };
  if (puvodni.misto.id !== prikaz.id || !stejneMisto(soucasne, puvodni.misto)) {
    return { typ: "konflikt" };
  }
  const vysledek = dokumentZMist(
    zaklad.mista.map((misto) => (misto.id === prikaz.id ? nove.misto : misto)),
  );
  if (!vysledek.ok) return { typ: "neplatne", chyby: vysledek.chyby };
  return { typ: "zapsat", dokument: vysledek.dokument };
}
