import { maSePocitatNabidkaPlochy, smiOdeslatZobrazeniPlochy } from "@/lib/brana/analytika/odeslani-navstevy";

export const PLOCHA_NA_KOLE = ["plochaZobrazeni", "plochaKlik", "plochaZavreni"] as const;

export type PlochaNaKole = (typeof PLOCHA_NA_KOLE)[number];

export type RozhodnutiPlochyNaKole = {
  typ: PlochaNaKole;
  typCesty: string;
  facebookNaAndroidu: boolean;
  zobrazeniUzOdeslano: boolean;
};

/**
 * Společná nabídka na veřejném NA KOLE ještě není.
 * Měření je připravené a nezakládá náhradní výzvu.
 */
export const ZBYVAJICI_INTEGRACE_PLOCHY_NA_KOLE = [
  "Společná nabídka Přidat na plochu není na veřejném NA KOLE zapojená a dál hlásí jen kulturní BRÁNU. Až se zapojí, každé započítané rozhodnutí zavolá zaznamenatPlochuNaKole a na výsledek se nečeká před instalačním krokem.",
  "Zápis vede jen zaznamenatPlochuNaKole. Přímé zaznamenatAkciNaKole by obešlo jedno zobrazení na načtení a vynechání facebookového prohlížeče na Androidu i přechodu do Chromu.",
  "Manifest, service worker, ikona, start_url, scope a instalační mechanismus se tímto měřením nemění. Praktické ověření čeká na zapojení společné nabídky.",
] as const;

/**
 * Stejná pravidla jako kulturní BRÁNA.
 * Zobrazení nejvýš jednou za načtení. Facebook na Androidu a přechod do Chromu se nepočítají.
 * Klepnutí ani zavření nejsou instalace.
 */
export function rozhodnoutZapisPlochyNaKole(
  vstup: RozhodnutiPlochyNaKole,
): { zapsat: boolean; zobrazeniUzOdeslano: boolean } {
  const pocitat = maSePocitatNabidkaPlochy(vstup.facebookNaAndroidu, vstup.typCesty);
  if (vstup.typ === "plochaZobrazeni") {
    const zapsat = smiOdeslatZobrazeniPlochy(vstup.zobrazeniUzOdeslano, pocitat);
    return { zapsat, zobrazeniUzOdeslano: vstup.zobrazeniUzOdeslano || zapsat };
  }
  return { zapsat: pocitat, zobrazeniUzOdeslano: vstup.zobrazeniUzOdeslano };
}
