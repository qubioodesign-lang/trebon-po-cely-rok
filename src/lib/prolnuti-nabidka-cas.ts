/** O kolik ms dříve než fáze dokončení začne nabíhat sdílení. */
export const PREDSTIH_NABIDKY_SDILENI_MS = 2_000;

/**
 * Okamžik nabídky od startu posledního kroku.
 * Vrací čas před dokončením; samotnou prodlevu dokončení nemění.
 */
export function casNabidkyPredDokoncenimMs(prodlevaDoDokoncenoMs: number): number {
  return Math.max(0, prodlevaDoDokoncenoMs - PREDSTIH_NABIDKY_SDILENI_MS);
}

export function maZacitSdileniOkamziku(
  typ: string | undefined,
  ovladani: { nabidkaCasna?: boolean; faze?: string } | null
): boolean {
  return (
    typ === "prolnuti" &&
    (ovladani?.nabidkaCasna === true || ovladani?.faze === "dokonceno")
  );
}

export function maZacitReplay(
  ovladani: { nabidkaCasna?: boolean; zobrazitSipku?: boolean } | null
): boolean {
  return ovladani?.nabidkaCasna === true || ovladani?.zobrazitSipku === true;
}
