import { podilPlochyZaStejneObdobi, textPodiluPlochy } from "./plocha-pomer";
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

function podil(citatel: number, jmenovatel: number): number | string {
  return jmenovatel > 0 ? Math.trunc(citatel / jmenovatel) : "není";
}

/** Pohledy, scrollování, doba a akce. Průměr je celočíselný podíl a při nule se nepočítá. */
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
          hodnota: podil(den.dobaSetrvaniSoucetMs, den.dobaSetrvaniPocet),
        },
      ],
    },
    {
      nazev: "Špendlíky",
      radky: [
        { nazev: "Kliknutí", hodnota: den.spendlikKlik },
        { nazev: "Průměr na návštěvu", hodnota: podil(den.spendlikKlik, den.navstevy) },
      ],
    },
    {
      nazev: "Nakouknout do Třeboně",
      radky: [
        { nazev: "Prokliky", hodnota: den.nakouknout },
        { nazev: "Podíl k návštěvám", hodnota: podil(den.nakouknout, den.navstevy) },
      ],
    },
    {
      nazev: "Sdílení",
      radky: [{ nazev: "Stisknutí tlačítka", hodnota: den.sdileniKlik }],
    },
    {
      nazev: "Přidat na plochu",
      radky: [
        { nazev: "Zobrazení nabídky", hodnota: den.plochaZobrazeni },
        { nazev: "Klepnutí na Přidat", hodnota: den.plochaKlik },
        { nazev: "Zavření nabídky", hodnota: den.plochaZavreni },
        {
          nazev: "Kliknutí / návštěvy",
          hodnota: textPodiluPlochy(podilPlochyZaStejneObdobi([den])),
        },
      ],
    },
    {
      nazev: "Zdroje návštěv",
      radky: [
        { nazev: "QR", hodnota: den.zdroje.qr },
        { nazev: "Desktopový QR", hodnota: den.qrDesktop },
        { nazev: "Sdílený odkaz", hodnota: den.zdroje.sdileni },
        { nazev: "trebondnes.cz", hodnota: den.zdroje.trebondnes },
        { nazev: "Jiný rozpoznaný zdroj", hodnota: den.zdroje.ostatni },
        { nazev: "Nerozpoznáno", hodnota: den.zdroje.nerozpoznano },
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
