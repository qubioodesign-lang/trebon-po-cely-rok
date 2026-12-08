import { BRANA_NAVSTEVA_MIN_ODCHOD_MS } from "@/lib/brana/analytika/navsteva-klient";

/**
 * Rozhodnutí o jedné společné návštěvě.
 * Nic neukládá, nikoho neidentifikuje a kulturní historii neotevírá.
 * Značka vracejícího se návštěvníka přichází zvenčí a zůstává „1“.
 */

export type CastSpolecneNavstevy = "mesto" | "kolo";

export type SmerPrechodu = "mesto-kolo" | "kolo-mesto";

export type StavSpolecneNavstevy = {
  bezi: boolean;
  skryto: number | null;
  casti: Record<CastSpolecneNavstevy, boolean>;
  posledni: CastSpolecneNavstevy | null;
};

export type RozhodnutiSpolecneNavstevy = {
  stav: StavSpolecneNavstevy;
  celkem: boolean;
  cast: boolean;
  prechod: SmerPrechodu | null;
  /** Jen u nové společné návštěvy. Jinak null, značka se tu nezapisuje. */
  navstevnik: "novy" | "vracejici" | null;
  /** Zdroj adresy se čte jen spolu s novou společnou návštěvou. */
  zdroj: boolean;
};

export function prazdnyStavSpolecneNavstevy(): StavSpolecneNavstevy {
  return {
    bezi: false,
    skryto: null,
    casti: { mesto: false, kolo: false },
    posledni: null,
  };
}

function kopie(stav: StavSpolecneNavstevy): StavSpolecneNavstevy {
  return {
    bezi: stav.bezi,
    skryto: stav.skryto,
    posledni: stav.posledni,
    casti: { mesto: stav.casti.mesto, kolo: stav.casti.kolo },
  };
}

/** První odchod do pozadí podrží čas. Další signál téhož odchodu ho neposouvá. */
export function oznacitOdchodSpolecneNavstevy(
  stav: StavSpolecneNavstevy,
  ted: number,
): StavSpolecneNavstevy {
  const dalsi = kopie(stav);
  if (!dalsi.bezi || dalsi.skryto !== null || !Number.isFinite(ted)) return dalsi;
  dalsi.skryto = ted;
  return dalsi;
}

/**
 * Přechod je jen skutečná změna části.
 * Návrat do části, která už v návštěvě byla, nezaloží druhou návštěvu této části.
 * Duplikovaná záložka s kopií stavu se chová jako obnovení, ne jako nový vstup.
 */
export function rozhodnoutSpolecnouNavstevu(vstup: {
  stav: StavSpolecneNavstevy;
  cast: CastSpolecneNavstevy;
  ted: number;
  /** Dosavadní přijatá návštěva. Hodnota odpovídá uložené značce „1“. */
  uzNavstivil?: boolean;
  minOdchodMs?: number;
}): RozhodnutiSpolecneNavstevy {
  const minOdchod = vstup.minOdchodMs ?? BRANA_NAVSTEVA_MIN_ODCHOD_MS;
  const puvodni = kopie(vstup.stav);
  const nic: RozhodnutiSpolecneNavstevy = {
    stav: puvodni,
    celkem: false,
    cast: false,
    prechod: null,
    navstevnik: null,
    zdroj: false,
  };
  if (!Number.isFinite(vstup.ted)) return nic;

  const skryto = puvodni.skryto;
  const dlouhyOdchod = skryto !== null && vstup.ted - skryto >= minOdchod;
  const bezi = puvodni.bezi && !dlouhyOdchod;
  const stav = bezi
    ? { ...puvodni, skryto: null }
    : prazdnyStavSpolecneNavstevy();

  if (!bezi) {
    stav.bezi = true;
    stav.casti[vstup.cast] = true;
    stav.posledni = vstup.cast;
    return {
      stav,
      celkem: true,
      cast: true,
      prechod: null,
      navstevnik: vstup.uzNavstivil ? "vracejici" : "novy",
      zdroj: true,
    };
  }

  if (stav.posledni === vstup.cast) {
    return { ...nic, stav };
  }

  const prechod: SmerPrechodu | null =
    stav.posledni === "mesto" ? "mesto-kolo" : stav.posledni === "kolo" ? "kolo-mesto" : null;
  const poprve = !stav.casti[vstup.cast];
  stav.casti[vstup.cast] = true;
  stav.posledni = vstup.cast;
  return {
    stav,
    celkem: false,
    cast: poprve,
    prechod,
    navstevnik: null,
    zdroj: false,
  };
}
