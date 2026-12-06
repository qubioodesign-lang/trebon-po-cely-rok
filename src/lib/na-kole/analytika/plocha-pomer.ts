/** Podíl klepnutí na Přidat k návštěvám téhož období. Klepnutí není instalace. */
export function podilKlikPlochyNaNavstevy(klik: number, navstevy: number): number | null {
  if (navstevy === 0) return null;
  return (100 * klik) / navstevy;
}

export function podilPlochyZaStejneObdobi(
  dny: readonly { navstevy: number; plochaKlik: number }[],
): number | null {
  let klik = 0;
  let navstevy = 0;
  for (const den of dny) {
    klik += den.plochaKlik;
    navstevy += den.navstevy;
  }
  return podilKlikPlochyNaNavstevy(klik, navstevy);
}

const formatPodilu = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

/** Nula návštěv nemá procento. Jinak stejný výpočet jako kulturní BRÁNA. */
export function textPodiluPlochy(podil: number | null): string {
  return podil === null ? "není" : `${formatPodilu.format(podil)} %`;
}
