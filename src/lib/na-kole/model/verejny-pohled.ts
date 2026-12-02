/**
 * Veřejný výřez redakčního dokumentu.
 * Obsahuje jen údaje potřebné pro pozdější zobrazení provozu.
 * Neobsahuje náročnost správy, zdroje, poznámku ani plán kontrol.
 * Skryté místo v něm není. Vyhodnocení data tato funkce nedělá.
 */

import {
  NA_KOLE_VERZE_DOKUMENTU,
  type NaKoleBeznyProvoz,
  type NaKoleDokument,
  type NaKoleInterval,
  type NaKoleSezona,
  type NaKoleStavDne,
  type NaKoleTyden,
  type NaKoleVyber,
  type NaKoleVyjimka,
} from "./typy";

export type NaKoleVerejneMisto = {
  id: string;
  nazev: string;
  mistopis: string | null;
  odkazMapy: string | null;
  vyber: NaKoleVyber;
  bezny: NaKoleBeznyProvoz;
  sezony: readonly NaKoleSezona[];
  vyjimky: readonly NaKoleVyjimka[];
};

export type NaKoleVerejnyDokument = {
  verze: typeof NA_KOLE_VERZE_DOKUMENTU;
  mista: readonly NaKoleVerejneMisto[];
};

function kopirovatInterval(interval: NaKoleInterval): NaKoleInterval {
  return { od: interval.od, do: interval.do };
}

function kopirovatStav(stav: NaKoleStavDne): NaKoleStavDne {
  if (stav.stav === "otevreno") {
    return { stav: "otevreno", intervaly: stav.intervaly.map(kopirovatInterval) };
  }
  if (stav.stav === "od") return { stav: "od", od: stav.od };
  if (stav.stav === "zavreno") return { stav: "zavreno" };
  return { stav: "nezjisteno" };
}

function kopirovatTyden(tyden: NaKoleTyden): NaKoleTyden {
  return {
    pondeli: kopirovatStav(tyden.pondeli),
    utery: kopirovatStav(tyden.utery),
    streda: kopirovatStav(tyden.streda),
    ctvrtek: kopirovatStav(tyden.ctvrtek),
    patek: kopirovatStav(tyden.patek),
    sobota: kopirovatStav(tyden.sobota),
    nedele: kopirovatStav(tyden.nedele),
  };
}

function kopirovatBezny(bezny: NaKoleBeznyProvoz): NaKoleBeznyProvoz {
  if (bezny.platnost.typ === "neomezena") {
    return { platnost: { typ: "neomezena" }, tyden: kopirovatTyden(bezny.tyden) };
  }
  return {
    platnost: { typ: "omezena", od: bezny.platnost.od, do: bezny.platnost.do },
    tyden: kopirovatTyden(bezny.tyden),
  };
}

function kopirovatSezonu(sezona: NaKoleSezona): NaKoleSezona {
  return {
    id: sezona.id,
    od: sezona.od,
    do: sezona.do,
    tyden: kopirovatTyden(sezona.tyden),
  };
}

function kopirovatVyjimku(vyjimka: NaKoleVyjimka): NaKoleVyjimka {
  return {
    id: vyjimka.id,
    od: vyjimka.od,
    do: vyjimka.do,
    udaj: kopirovatStav(vyjimka.udaj),
  };
}

function kopirovatVyber(vyber: NaKoleVyber): NaKoleVyber {
  if (!vyber.zarazeno) return { zarazeno: false };
  return { zarazeno: true, poradi: vyber.poradi };
}

export function verejnyPohledNaKole(dokument: NaKoleDokument): NaKoleVerejnyDokument {
  return {
    verze: dokument.verze,
    mista: dokument.mista
      .filter((misto) => misto.verejne)
      .map((misto) => ({
        id: misto.id,
        nazev: misto.nazev,
        mistopis: misto.mistopis,
        odkazMapy: misto.odkazMapy,
        vyber: kopirovatVyber(misto.vyber),
        bezny: kopirovatBezny(misto.bezny),
        sezony: misto.sezony.map(kopirovatSezonu),
        vyjimky: misto.vyjimky.map(kopirovatVyjimku),
      })),
  };
}
