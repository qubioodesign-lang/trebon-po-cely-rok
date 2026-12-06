import { zjistitSpusteni } from "@/lib/brana/analytika/navsteva-klient";
import { NAVSTEVA_MIN_ODCHOD_MS } from "./typy";

/**
 * Značky návštěvy NA KOLE. Nejsou to značky kulturní BRÁNY.
 * Na společném testovacím původu by společná značka spletla obě části
 * dřív, než bude domluvený společný celek. Definice doby a popředí je stejná.
 */
export const KLIC_NAVSTEVY_NA_KOLE = "na_kole_analytika_navsteva";
export const KLIC_SKRYTI_NA_KOLE = "na_kole_analytika_skryto";
export const KLIC_NAVSTEVNIKA_NA_KOLE = "na_kole_analytika_uz_navstivil";
export const KLIC_DOKLADU_NA_KOLE = "na_kole_analytika_doklad";

export type UlozisteNavstevy = {
  getItem(klic: string): string | null;
  setItem(klic: string, hodnota: string): void;
  removeItem(klic: string): void;
};

export type DruhNavstevnika = "novy" | "vracejici";

export type SpusteniNavstevy = "ikona" | "prohlizec";

export type RozhodnutiNavstevy =
  | { zaznamenat: false; duvod: "stejna-navsteva" | "uloziste-nedostupne" }
  | { zaznamenat: true; spusteni: SpusteniNavstevy; doklad: string };

export { zjistitSpusteni };

/**
 * Bez úložiště druh chybí. Značka není identifikátor osoby.
 * Čte se před odesláním a zapíše se až po potvrzeném přijetí.
 */
export function nacistDruhNavstevnikaNaKole(
  uloziste: UlozisteNavstevy | null,
): DruhNavstevnika | undefined {
  if (!uloziste) return undefined;
  try {
    return uloziste.getItem(KLIC_NAVSTEVNIKA_NA_KOLE) === "1" ? "vracejici" : "novy";
  } catch {
    return undefined;
  }
}

export function oznacitPrijatouNavstevuNaKole(uloziste: UlozisteNavstevy | null): boolean {
  if (!uloziste) return false;
  try {
    uloziste.setItem(KLIC_NAVSTEVNIKA_NA_KOLE, "1");
    return uloziste.getItem(KLIC_NAVSTEVNIKA_NA_KOLE) === "1";
  } catch {
    return false;
  }
}

/**
 * 401 znamená, že požadavek k aplikaci nedorazil.
 * Značka běhu se smaže, aby obnovení stránky mohlo tutéž návštěvu poslat znovu.
 * Přijatá návštěva značku nechá a obnovení se znovu nepočítá.
 */
export function uvolnitNavstevuPoNeautorizaci(uloziste: UlozisteNavstevy | null): void {
  if (!uloziste) return;
  try {
    uloziste.removeItem(KLIC_NAVSTEVY_NA_KOLE);
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

/** Doklad neúspěšné 401 zůstane, aby opakování po obnovení nezaložilo druhý záznam. */
export function dokladProDalsiPokus(uloziste: UlozisteNavstevy | null): string | null {
  if (!uloziste) return null;
  try {
    if (uloziste.getItem(KLIC_NAVSTEVY_NA_KOLE) !== null) return null;
    const ulozeny = uloziste.getItem(KLIC_DOKLADU_NA_KOLE);
    return typeof ulozeny === "string" && /^[a-f0-9]{16}$/.test(ulozeny) ? ulozeny : null;
  } catch {
    return null;
  }
}

export function oznacitOdchodNaKole(uloziste: UlozisteNavstevy | null, ted: number): void {
  if (!uloziste || !Number.isFinite(ted)) return;
  try {
    if (uloziste.getItem(KLIC_SKRYTI_NA_KOLE) === null) {
      uloziste.setItem(KLIC_SKRYTI_NA_KOLE, String(ted));
    }
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

function casSkryti(hodnota: string | null): number | null {
  if (!hodnota || !/^\d+$/.test(hodnota)) return null;
  const cas = Number(hodnota);
  return Number.isSafeInteger(cas) ? cas : null;
}

/**
 * Obnovení a další zavolání bez dlouhého odchodu návštěvu nezaloží.
 * Nová začne bez značky, nebo po nejméně 30 minutách v pozadí.
 * Značka běhu se zapíše hned, aby se totéž otevření neodeslalo dvakrát.
 */
export function rozhodnoutNavstevuNaKole(vstup: {
  uloziste: UlozisteNavstevy | null;
  ted: number;
  spusteni: SpusteniNavstevy;
  doklad: string;
}): RozhodnutiNavstevy {
  const { uloziste, ted, spusteni, doklad } = vstup;
  if (!uloziste || !Number.isFinite(ted) || !/^[a-f0-9]{16}$/.test(doklad)) {
    return { zaznamenat: false, duvod: "uloziste-nedostupne" };
  }

  try {
    const maNavstevu = uloziste.getItem(KLIC_NAVSTEVY_NA_KOLE) !== null;
    const skryto = casSkryti(uloziste.getItem(KLIC_SKRYTI_NA_KOLE));
    const dlouhyOdchod = skryto !== null && ted - skryto >= NAVSTEVA_MIN_ODCHOD_MS;
    const nova = !maNavstevu || dlouhyOdchod;
    if (skryto !== null) uloziste.removeItem(KLIC_SKRYTI_NA_KOLE);
    if (!nova) return { zaznamenat: false, duvod: "stejna-navsteva" };

    uloziste.setItem(KLIC_NAVSTEVY_NA_KOLE, "1");
    uloziste.setItem(KLIC_DOKLADU_NA_KOLE, doklad);
    return { zaznamenat: true, spusteni, doklad };
  } catch {
    return { zaznamenat: false, duvod: "uloziste-nedostupne" };
  }
}
