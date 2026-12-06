import {
  pocatecniStavProchazeni,
  posouditKrokProchazeni,
  type DuvodMereniProchazeni,
  type MereniSeznamu,
  type StavProchazeni,
} from "@/lib/brana/analytika/prochazeni-obsahu";
import type { UlozisteNavstevy } from "./navsteva";
import { ANALYTIKA_POHLEDY, type PohledAnalytiky } from "./typy";

/** Značky delšího seznamu a dosaženého konce. Není to dráha scrollování. */
export const KLIC_PROCHAZENI_NA_KOLE = "na_kole_analytika_prochazeni";

export type MetrikaProchazeni = "delsi" | "konec";

export { pocatecniStavProchazeni, posouditKrokProchazeni, type DuvodMereniProchazeni, type MereniSeznamu, type StavProchazeni };

function jePohled(hodnota: string): hodnota is PohledAnalytiky {
  return (ANALYTIKA_POHLEDY as readonly string[]).includes(hodnota);
}

function nactiMapu(hodnota: string | null): Record<string, string> {
  const mapa: Record<string, string> = {};
  if (!hodnota) return mapa;
  for (const cast of hodnota.split(",")) {
    const [pohled, znacky] = cast.split("=");
    if (!pohled || !znacky || !jePohled(pohled)) continue;
    mapa[pohled] = znacky.replace(/[^dk]/g, "");
  }
  return mapa;
}

function slozitMapu(mapa: Record<string, string>): string {
  return Object.entries(mapa)
    .filter(([, znacky]) => znacky.length > 0)
    .map(([pohled, znacky]) => `${pohled}=${znacky}`)
    .join(",");
}

export function smazatProchazeniNaKole(uloziste: UlozisteNavstevy | null): void {
  if (!uloziste) return;
  try {
    uloziste.removeItem(KLIC_PROCHAZENI_NA_KOLE);
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

/**
 * Jednou za pohled a návštěvu. Konec se uzná jen po delším seznamu.
 * Vrací předchozí značku, aby šla po 401 vrátit.
 */
export function prijmoutProchazeniNaKole(
  uloziste: UlozisteNavstevy | null,
  pohled: PohledAnalytiky,
  chce: { delsi: boolean; konec: boolean },
): { metriky: MetrikaProchazeni[]; predchozi: string | null } {
  if (!uloziste || (!chce.delsi && !chce.konec)) return { metriky: [], predchozi: null };
  try {
    const predchozi = uloziste.getItem(KLIC_PROCHAZENI_NA_KOLE);
    const mapa = nactiMapu(predchozi);
    const puvodni = mapa[pohled] ?? "";
    let dalsi = puvodni;
    const metriky: MetrikaProchazeni[] = [];
    if (chce.delsi && !dalsi.includes("d")) {
      dalsi += "d";
      metriky.push("delsi");
    }
    if (chce.konec && dalsi.includes("d") && !dalsi.includes("k")) {
      dalsi += "k";
      metriky.push("konec");
    }
    if (metriky.length === 0) return { metriky: [], predchozi };
    mapa[pohled] = dalsi;
    const slozene = slozitMapu(mapa);
    uloziste.setItem(KLIC_PROCHAZENI_NA_KOLE, slozene);
    if (uloziste.getItem(KLIC_PROCHAZENI_NA_KOLE) !== slozene) return { metriky: [], predchozi };
    return { metriky, predchozi };
  } catch {
    return { metriky: [], predchozi: null };
  }
}

export function vratitProchazeniNaKole(uloziste: UlozisteNavstevy | null, predchozi: string | null): void {
  if (!uloziste) return;
  try {
    if (predchozi === null) uloziste.removeItem(KLIC_PROCHAZENI_NA_KOLE);
    else uloziste.setItem(KLIC_PROCHAZENI_NA_KOLE, predchozi);
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

/** Rozměry posledního seznamu v ploše NA KOLE. Během gesta se neměří. */
export function nactiRozmeryNaKole(koren: HTMLElement): MereniSeznamu | null {
  if (koren.querySelector(".na-kole-listovani-panel--bezi")) return null;
  const port = koren.getBoundingClientRect();
  if (port.height <= 0) return null;
  const seznamy = Array.from(koren.querySelectorAll(".na-kole-seznam")).filter(
    (seznam) => !seznam.closest("[aria-hidden='true']"),
  );
  if (seznamy.length === 0) return null;
  const posledni = seznamy[seznamy.length - 1];
  if (!posledni) return null;
  const rect = posledni.getBoundingClientRect();
  if (posledni.childElementCount > 0 && rect.height <= 0) return null;
  return {
    pripraveno: true,
    seznamSpodek: rect.bottom,
    portSpodek: port.bottom,
    scrollTop: koren.scrollTop,
  };
}
