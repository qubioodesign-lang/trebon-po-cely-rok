import type { DenAnalytiky } from "./typy";

export type RadekSouhrnu = {
  nazev: string;
  hodnota: number;
};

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
