/**
 * Řádky seznamu Pozornosti. Důvody bere ze schváleného výpočtu a nic nezapisuje.
 */

import type { BranaDatum } from "@/lib/brana/cas";
import { odkazZdrojeKOtevreni } from "@/lib/na-kole/admin/mista";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import {
  sestavitPozornost,
  VYCHOZI_TERMIN_KONTAKTU,
  textRadkuPozornosti,
  type PodkladSpolupracePozornosti,
  type TerminKontaktu,
} from "@/lib/na-kole/pozornost/vypocet";

export type RadekPozornosti = {
  id: string;
  nazev: string;
  verejne: boolean;
  interniLokalita: string | null;
  kategorieNarocnosti: NaKoleMisto["kategorieNarocnosti"];
  veVyberu: boolean;
  duvody: readonly string[];
  typy: readonly ("platnost" | "kontrola" | "kontakt")[];
  misto: NaKoleMisto;
  zdroje: readonly { id: string; nazev: string; odkaz: string }[];
};

function otevreneZdroje(misto: NaKoleMisto): RadekPozornosti["zdroje"] {
  const vysledek: { id: string; nazev: string; odkaz: string }[] = [];
  for (const zdroj of misto.zdroje) {
    if (zdroj.odkaz === null) continue;
    const odkaz = odkazZdrojeKOtevreni(zdroj.odkaz);
    if (odkaz === null) continue;
    const nazev = zdroj.nazev.trim();
    if (nazev === "") continue;
    vysledek.push({ id: zdroj.id, nazev, odkaz });
  }
  return vysledek;
}

export function sestavitRadkyPozornosti(
  mista: readonly NaKoleMisto[],
  spoluprace: readonly PodkladSpolupracePozornosti[],
  dnes: BranaDatum,
  terminKontaktu: TerminKontaktu = VYCHOZI_TERMIN_KONTAKTU,
): RadekPozornosti[] {
  const podleId = new Map(mista.map((misto) => [misto.id, misto]));
  const radky: RadekPozornosti[] = [];
  for (const polozka of sestavitPozornost(mista, spoluprace, dnes, terminKontaktu)) {
    const misto = podleId.get(polozka.id);
    if (!misto) continue;
    radky.push({
      id: misto.id,
      nazev: misto.nazev,
      verejne: misto.verejne,
      interniLokalita: misto.interniLokalita,
      kategorieNarocnosti: misto.kategorieNarocnosti,
      veVyberu: misto.vyber.zarazeno,
      duvody: polozka.duvody.map((duvod) => textRadkuPozornosti(misto, duvod, dnes)),
      typy: polozka.duvody.map((duvod) => duvod.typ),
      misto,
      zdroje: otevreneZdroje(misto),
    });
  }
  return radky;
}
