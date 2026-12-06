import { jeBranaAnalytikaVyloucena } from "@/lib/brana/analytika/vylouceni-zarizeni";
import {
  KLIC_DOKLADU_NA_KOLE,
  nacistDruhNavstevnikaNaKole,
  oznacitOdchodNaKole,
  oznacitPrijatouNavstevuNaKole,
  dokladProDalsiPokus,
  rozhodnoutNavstevuNaKole,
  uvolnitNavstevuPoNeautorizaci,
  zjistitSpusteni,
  type UlozisteNavstevy,
} from "./navsteva";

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

function novyDoklad(): string | null {
  try {
    const bajty = new Uint8Array(8);
    crypto.getRandomValues(bajty);
    return [...bajty].map((bajt) => bajt.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

function telo(spusteni: "ikona" | "prohlizec", doklad: string, druh: "novy" | "vracejici" | undefined): string {
  const zaklad: { typ: "navsteva"; spusteni: typeof spusteni; doklad: string; navstevnik?: typeof druh } = {
    typ: "navsteva",
    spusteni,
    doklad,
  };
  if (druh) zaklad.navstevnik = druh;
  return JSON.stringify(zaklad);
}

async function odeslatJednou(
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

async function zkusitOdeslat(odeslat: OdesilacNavstevy, ted: number): Promise<void> {
  try {
    if (document.visibilityState === "hidden") return;
    if (jeBranaAnalytikaVyloucena()) return;
  } catch {
    return;
  }

  const uloziste = panel();
  const doklad = dokladProDalsiPokus(uloziste) ?? novyDoklad();
  if (!doklad) return;
  const spusteni = zjistitSpusteni({
    matchMedia: (dotaz) => window.matchMedia(dotaz),
    navigator: { standalone: (window.navigator as { standalone?: boolean }).standalone },
  });
  const rozhodnuti = rozhodnoutNavstevuNaKole({ uloziste, ted, spusteni, doklad });
  if (!rozhodnuti.zaznamenat) return;

  const druh = nacistDruhNavstevnikaNaKole(trvale());
  const vysledek = await odeslatJednou(odeslat, telo(rozhodnuti.spusteni, rozhodnuti.doklad, druh));
  if (vysledek === "neautorizovano") uvolnitNavstevuPoNeautorizaci(uloziste);
  if (maSeOznacitNavstevnika(vysledek === "prijato", druh)) oznacitPrijatouNavstevuNaKole(trvale());
}

/**
 * Po vykreslení. Neúspěch se spolkne a stránku nezastaví.
 * Vyloučené zařízení se ani neoznačí jako návštěva.
 */
export function spustitMereniNavstevyNaKole(): () => void {
  const odeslat: OdesilacNavstevy = (url, pozadavek) => fetch(url, pozadavek);
  void zkusitOdeslat(odeslat, Date.now()).catch(() => undefined);

  const priZmene = () => {
    try {
      if (document.visibilityState === "hidden") {
        oznacitOdchodNaKole(panel(), Date.now());
        return;
      }
      void zkusitOdeslat(odeslat, Date.now()).catch(() => undefined);
    } catch {
      /* Analytika nesmí ovlivnit přepnutí popředí. */
    }
  };
  document.addEventListener("visibilitychange", priZmene);
  return () => document.removeEventListener("visibilitychange", priZmene);
}

export function dokladVPanelu(): string | null {
  try {
    return panel()?.getItem(KLIC_DOKLADU_NA_KOLE) ?? null;
  } catch {
    return null;
  }
}
