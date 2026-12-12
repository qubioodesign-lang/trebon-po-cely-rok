/**
 * Klepnutí na srdíčko NA KOLE.
 * Stejné pravidlo jako v kulturní BRÁNĚ: první klepnutí otevření přičte jedničku,
 * další klepnutí téhož otevření už ne. Skrytý počet se nezapisuje.
 */

export type KlepnutiSrdce =
  | { zapis: false }
  | { zapis: true; pred: number; zobrazeny: number };

export function rozhodnoutKlepnutiSrdce(
  pocet: number | null,
  uzZapocitano: boolean,
): KlepnutiSrdce {
  if (pocet === null || uzZapocitano) return { zapis: false };
  return { zapis: true, pred: pocet, zobrazeny: pocet + 1 };
}

/** Neúspěšný zápis vrátí počet z doby před klepnutím. */
export function pocetPoChybeZapisuSrdce(pred: number): number {
  return pred;
}
