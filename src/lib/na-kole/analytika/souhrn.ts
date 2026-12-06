import { ANALYTIKA_POHLEDY, type DenAnalytiky, type PohledAnalytiky } from "./typy";

export type RadekSouhrnu = {
  nazev: string;
  hodnota: number | string;
};

const NAZVY_POHLEDU: Record<PohledAnalytiky, string> = {
  dnes: "Dnes",
  zitra: "Zítra",
  vikend: "Víkend",
  tyden: "Týden",
};

export type SkupinaSouhrnu = {
  nazev: string;
  radky: RadekSouhrnu[];
};

/** Pohledy, scrollování a doba. Průměr je celočíselný podíl a při nule se nepočítá. */
export function skupinyDnesnihoChovani(den: DenAnalytiky): SkupinaSouhrnu[] {
  return [
    {
      nazev: "Pohledy",
      radky: ANALYTIKA_POHLEDY.flatMap((pohled) => [
        { nazev: `${NAZVY_POHLEDU[pohled]}, první`, hodnota: den.pohledy[pohled].prvni },
        { nazev: `${NAZVY_POHLEDU[pohled]}, další`, hodnota: den.pohledy[pohled].dalsi },
      ]),
    },
    {
      nazev: "Scrollování",
      radky: ANALYTIKA_POHLEDY.flatMap((pohled) => [
        { nazev: `${NAZVY_POHLEDU[pohled]}, delší seznam`, hodnota: den.prochazeni[pohled].delsi },
        { nazev: `${NAZVY_POHLEDU[pohled]}, dosažený konec`, hodnota: den.prochazeni[pohled].konec },
      ]),
    },
    {
      nazev: "Doba setrvání",
      radky: [
        { nazev: "Součet (ms)", hodnota: den.dobaSetrvaniSoucetMs },
        { nazev: "Návštěvy s dobou", hodnota: den.dobaSetrvaniPocet },
        {
          nazev: "Průměr (ms)",
          hodnota: den.dobaSetrvaniPocet > 0 ? Math.trunc(den.dobaSetrvaniSoucetMs / den.dobaSetrvaniPocet) : "není",
        },
      ],
    },
  ];
}

/** Jen počítadla, která tato etapa skutečně zapisuje. */
export function radkyDnesnihoSouhrnu(den: DenAnalytiky): RadekSouhrnu[] {
  return [
    { nazev: "Návštěvy", hodnota: den.navstevy },
    { nazev: "Noví", hodnota: den.novi },
    { nazev: "Vracející se", hodnota: den.vracejici },
    { nazev: "Ikona", hodnota: den.spusteni.ikona },
    { nazev: "Prohlížeč", hodnota: den.spusteni.prohlizec },
    { nazev: "Android", hodnota: den.zarizeni.android },
    { nazev: "iOS", hodnota: den.zarizeni.ios },
    { nazev: "Počítač", hodnota: den.zarizeni.pocitac },
    { nazev: "Ostatní zařízení", hodnota: den.zarizeni.ostatni },
    { nazev: "Třeboňsko", hodnota: den.oblast.trebonsko },
    { nazev: "Mimo Třeboňsko", hodnota: den.oblast.mimo_trebonsko },
    { nazev: "Neurčeno", hodnota: den.oblast.neurceno },
  ];
}
