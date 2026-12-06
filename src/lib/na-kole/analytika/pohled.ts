import { ANALYTIKA_POHLEDY, type PohledAnalytiky } from "./typy";
import type { UlozisteNavstevy } from "./navsteva";

/** Poslední započítaný pohled této návštěvy. Není to historie navigace. */
export const KLIC_POHLEDU_NA_KOLE = "na_kole_analytika_pohled";

export type RazPohledu = "prvni" | "dalsi";

export type OtevreniPohledu = {
  pohled: PohledAnalytiky;
  raz: RazPohledu;
  predchozi: string | null;
};

function jePohled(hodnota: string): hodnota is PohledAnalytiky {
  return (ANALYTIKA_POHLEDY as readonly string[]).includes(hodnota);
}

/**
 * První pohled návštěvy, nebo další skutečné otevření jiného pohledu.
 * Obnovení stejného pohledu se nepočítá. Změna pohledu nezakládá návštěvu.
 */
export function rozhodnoutOtevreniPohleduNaKole(
  uloziste: UlozisteNavstevy | null,
  pohled: string,
  novaNavsteva: boolean,
): OtevreniPohledu | null {
  if (!uloziste || !jePohled(pohled)) return null;
  try {
    const ulozeny = uloziste.getItem(KLIC_POHLEDU_NA_KOLE);
    if (!novaNavsteva && ulozeny === pohled) return null;
    const raz: RazPohledu = novaNavsteva || ulozeny === null ? "prvni" : "dalsi";
    uloziste.setItem(KLIC_POHLEDU_NA_KOLE, pohled);
    if (uloziste.getItem(KLIC_POHLEDU_NA_KOLE) !== pohled) return null;
    return { pohled, raz, predchozi: ulozeny };
  } catch {
    return null;
  }
}

/** Vrátí značku pohledu po odpovědi 401, aby obnovení mohlo otevření poslat znovu. */
export function vratitPohledNaKole(uloziste: UlozisteNavstevy | null, predchozi: string | null): void {
  if (!uloziste) return;
  try {
    if (predchozi === null) uloziste.removeItem(KLIC_POHLEDU_NA_KOLE);
    else uloziste.setItem(KLIC_POHLEDU_NA_KOLE, predchozi);
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}
