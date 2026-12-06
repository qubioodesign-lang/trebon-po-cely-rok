import { jeBranaAnalytikaVyloucena } from "@/lib/brana/analytika/vylouceni-zarizeni";
import {
  KLIC_DOKLADU_NA_KOLE,
  nacistDruhNavstevnikaNaKole,
  oznacitPrijatouNavstevuNaKole,
  dokladProDalsiPokus,
  rozhodnoutNavstevuNaKole,
  uvolnitNavstevuPoNeautorizaci,
  zjistitSpusteni,
  type UlozisteNavstevy,
} from "./navsteva";
import { rozpoznatZdrojNavstevyNaKole, type ZdrojNavstevyNaKole } from "./zdroj";
import { rozhodnoutOtevreniPohleduNaKole, vratitPohledNaKole } from "./pohled";
import type { PohledAnalytiky } from "./typy";

export const CESTA_NAVSTEVY_NA_KOLE = "/api/na-kole/analytika";

type Odpoved = { ok?: boolean; status?: number };

/** Trvalá značka vznikne jen po potvrzeném přijetí nové návštěvy. */
export function maSeOznacitNavstevnika(
  prijato: boolean,
  druh: "novy" | "vracejici" | undefined,
): boolean {
  return prijato && druh === "novy";
}

export type OdesilacNavstevy = (
  url: string,
  pozadavek: {
    method: "POST";
    headers: { "Content-Type": "application/json" };
    body: string;
    credentials: "same-origin";
    keepalive: true;
  },
) => Promise<Odpoved | void>;

export function panelNavstevy(): UlozisteNavstevy | null {
  return panel();
}

function panel(): UlozisteNavstevy | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function trvale(): UlozisteNavstevy | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function novyDokladAnalytiky(): string | null {
  return novyDoklad();
}

function novyDoklad(): string | null {
  try {
    const bajty = new Uint8Array(8);
    crypto.getRandomValues(bajty);
    return [...bajty].map((bajt) => bajt.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

function telo(
  spusteni: "ikona" | "prohlizec",
  doklad: string,
  druh: "novy" | "vracejici" | undefined,
  pohled?: { pohled: string; raz: "prvni" | "dalsi" },
  zdroj?: ZdrojNavstevyNaKole | null,
): string {
  const zaklad: {
    typ: "navsteva";
    spusteni: typeof spusteni;
    doklad: string;
    navstevnik?: typeof druh;
    pohled?: string;
    raz?: "prvni" | "dalsi";
    zdroj?: "qr" | "sdileni" | "trebondnes";
    qrDesktop?: true;
  } = {
    typ: "navsteva",
    spusteni,
    doklad,
  };
  if (druh) zaklad.navstevnik = druh;
  if (pohled) {
    zaklad.pohled = pohled.pohled;
    zaklad.raz = pohled.raz;
  }
  if (zdroj) {
    zaklad.zdroj = zdroj.zdroj;
    if (zdroj.zdroj === "qr" && zdroj.qrDesktop) zaklad.qrDesktop = true;
  }
  return JSON.stringify(zaklad);
}

export type VysledekOdeslani = "prijato" | "neautorizovano" | "selhalo";

export async function odeslatTeloAnalytiky(body: string): Promise<VysledekOdeslani> {
  const odeslat: OdesilacNavstevy = (url, pozadavek) => fetch(url, pozadavek);
  return odeslatJednou(odeslat, body);
}

export async function odeslatJednou(
  odeslat: OdesilacNavstevy,
  body: string,
): Promise<"prijato" | "neautorizovano" | "selhalo"> {
  let neautorizovano = false;
  for (let pokus = 1; pokus <= 2; pokus += 1) {
    try {
      const odpoved = await odeslat(CESTA_NAVSTEVY_NA_KOLE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        credentials: "same-origin",
        keepalive: true,
      });
      if (odpoved?.ok === true) return "prijato";
      const status = odpoved?.status;
      if (status === 401) {
        neautorizovano = true;
        continue;
      }
      if (status === 400 || status === 404 || status === 405) return "selhalo";
    } catch {
      /* Druhý pokus nese stejné tělo, server duplicitu nepřičte. */
    }
  }
  return neautorizovano ? "neautorizovano" : "selhalo";
}

export type VysledekNavstevy =
  | { stav: "mimo" | "stejna" }
  | { stav: "nova"; odeslani: VysledekOdeslani };

/**
 * Nová návštěva nese i první pohled, aby se obojí počítalo jedním dokladem.
 * Obnovení stejné návštěvy pohled samo nezakládá.
 */
export async function zahajitNavstevu(ted: number, pohled: PohledAnalytiky): Promise<VysledekNavstevy> {
  const odeslat: OdesilacNavstevy = (url, pozadavek) => fetch(url, pozadavek);
  try {
    if (document.visibilityState === "hidden") return { stav: "mimo" };
    if (jeBranaAnalytikaVyloucena()) return { stav: "mimo" };
  } catch {
    return { stav: "mimo" };
  }

  const uloziste = panel();
  const doklad = dokladProDalsiPokus(uloziste) ?? novyDoklad();
  if (!doklad) return { stav: "mimo" };
  const spusteni = zjistitSpusteni({
    matchMedia: (dotaz) => window.matchMedia(dotaz),
    navigator: { standalone: (window.navigator as { standalone?: boolean }).standalone },
  });
  const rozhodnuti = rozhodnoutNavstevuNaKole({ uloziste, ted, spusteni, doklad });
  if (!rozhodnuti.zaznamenat) return { stav: "stejna" };

  const otevreni = rozhodnoutOtevreniPohleduNaKole(uloziste, pohled, true);
  const druh = nacistDruhNavstevnikaNaKole(trvale());
  let zdroj: ZdrojNavstevyNaKole | null = null;
  try {
    zdroj = rozpoznatZdrojNavstevyNaKole(window.location.search);
  } catch {
    zdroj = null;
  }
  const vysledek = await odeslatJednou(
    odeslat,
    telo(
      rozhodnuti.spusteni,
      rozhodnuti.doklad,
      druh,
      otevreni ? { pohled: otevreni.pohled, raz: otevreni.raz } : undefined,
      zdroj,
    ),
  );
  if (vysledek === "neautorizovano") {
    uvolnitNavstevuPoNeautorizaci(uloziste);
    if (otevreni) vratitPohledNaKole(uloziste, otevreni.predchozi);
  }
  if (maSeOznacitNavstevnika(vysledek === "prijato", druh)) oznacitPrijatouNavstevuNaKole(trvale());
  return { stav: "nova", odeslani: vysledek };
}

export function dokladVPanelu(): string | null {
  try {
    return panel()?.getItem(KLIC_DOKLADU_NA_KOLE) ?? null;
  } catch {
    return null;
  }
}
