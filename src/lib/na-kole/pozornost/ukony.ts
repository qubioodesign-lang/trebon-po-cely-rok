/**
 * Úzká změna kontroly z Pozornosti.
 * Provoz, platnost, zdroje, Výběr ani spolupráci nemění.
 * Výpočet důvodů se nepoužívá a nepřepisuje.
 */

import { pridatDny, type BranaDatum } from "@/lib/brana/cas";
import { isoDatum } from "@/lib/na-kole/admin/provoz";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { isoZDatumu } from "@/lib/na-kole/vyhodnoceni";

const HLASKA_DATA = "U termínu příští kontroly zadejte platné datum.";
const HLASKA_BUDOUCNOST = "Nový termín kontroly musí být až po dnešku.";

export type PripravaKontroly =
  | { stav: "hotovo"; misto: NaKoleMisto }
  | { stav: "chce-datum" }
  | { stav: "neplatne"; hlaska: string };

export type VysledekRychleKontroly =
  | { stav: "ulozeno"; id: string; upozorneni: string | null }
  | { stav: "neulozeno"; hlaska: string };

function kopie(misto: NaKoleMisto): NaKoleMisto {
  return JSON.parse(JSON.stringify(misto)) as NaKoleMisto;
}

function jePravidelnyInterval(hodnota: NaKoleMisto["kontrola"]["pravidelnost"]): hodnota is 7 | 14 | 30 | 90 {
  return hodnota === 7 || hodnota === 14 || hodnota === 30 || hodnota === 90;
}

/** Číselný interval datum nevyžaduje. Individuální ani neznámý interval ano. */
export function vyzadujeDatumOvereni(misto: NaKoleMisto): boolean {
  return !jePravidelnyInterval(misto.kontrola.pravidelnost);
}

function budouciDen(zapis: string, dnes: BranaDatum): { ok: true; iso: string } | { ok: false; hlaska: string } {
  const iso = isoDatum(zapis);
  if (!iso) return { ok: false, hlaska: HLASKA_DATA };
  if (iso <= isoZDatumu(dnes)) return { ok: false, hlaska: HLASKA_BUDOUCNOST };
  return { ok: true, iso };
}

/**
 * Poslední ověření je dnešek. Další kontrola je o 7, 14, 30 nebo 90
 * kalendářních dní později. Jinak musí přijít nové datum.
 */
export function pripravitOvereni(
  misto: NaKoleMisto,
  dnes: BranaDatum,
  datum: string | null,
): PripravaKontroly {
  const dalsi = kopie(misto);
  dalsi.kontrola.posledniOvereni = isoZDatumu(dnes);
  if (jePravidelnyInterval(misto.kontrola.pravidelnost)) {
    dalsi.kontrola.nejblizsiKontrola = isoZDatumu(pridatDny(dnes, misto.kontrola.pravidelnost));
    return { stav: "hotovo", misto: dalsi };
  }
  if (datum === null || datum.trim() === "") return { stav: "chce-datum" };
  const den = budouciDen(datum, dnes);
  if (!den.ok) return { stav: "neplatne", hlaska: den.hlaska };
  dalsi.kontrola.nejblizsiKontrola = den.iso;
  return { stav: "hotovo", misto: dalsi };
}

/** Posune jen termín další kontroly. Ověření ani interval nemění. */
export function pripravitOdklad(
  misto: NaKoleMisto,
  dnes: BranaDatum,
  datum: string,
): PripravaKontroly {
  const den = budouciDen(datum, dnes);
  if (!den.ok) return { stav: "neplatne", hlaska: den.hlaska };
  const dalsi = kopie(misto);
  dalsi.kontrola.nejblizsiKontrola = den.iso;
  return { stav: "hotovo", misto: dalsi };
}

/** Zrušení vrátí zadání a připravenou změnu vůbec nesestaví. */
export function poZruseniZadani<T>(zrusit: boolean, pripravit: () => T): { stav: "zruseno" } | T {
  if (zrusit) return { stav: "zruseno" };
  return pripravit();
}
