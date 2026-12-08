import {
  BRANA_ANALYTIKA_PRIJEM_ZAPNUT,
  type BranaAnalytikaPlocha,
  type BranaAnalytikaPohled,
} from "./model";
import {
  oznacitOdchodDoPozadi,
  zjistitSpusteni,
  type BranaNavstevaUloziste,
  type BranaNavstevaVstup,
} from "./navsteva-klient";
import {
  odeslatKlikNaTrebon,
  odeslatKlikSdileni,
  odeslatRozpoznanouNavstevu,
  odeslatUdalostiProchazeni,
  jeOdeslaniBranaAnalytikyPovoleno,
  type BranaAnalytikaOdesilac,
  type BranaOdeslaniVysledek,
} from "./odeslani-navstevy";
import { CESTA_NAVSTEVY_NA_KOLE, novyDokladAnalytiky } from "@/lib/na-kole/analytika/odeslani";
import { jeSpolecneMereniZapnute } from "@/lib/na-kole/analytika/zapnuti";

export { jeSpolecneMereniZapnute };
import { prirustekSetrvaniMesta, prirustekSpolecnyZKulturniDavky } from "@/lib/na-kole/analytika/prijem";
import {
  dokladHlaseniPoZmeneNavstevy,
  nacistStavSetrvani,
  otevritUsek,
  oznacitNovouNavstevuSetrvani,
  potvrditDavkuSetrvani,
  precistHlaseniSetrvani,
  pripravitDavkuSetrvani,
  rozhodnoutHlaseniSetrvani,
  serializovatStavSetrvani,
  ulozitHlaseniSetrvani,
  uzavritUsek,
  type StavSetrvani,
} from "@/lib/na-kole/analytika/setrvani";
import {
  odeslatCekajiciSpolecne,
  oznacitOdchodSpolecneVOkne,
  pridatCekajiciSpolecne,
  zaznamenatSpolecnouCastVOkne,
} from "@/lib/na-kole/analytika/spolecna-navsteva-panel";
import { pripojitMereniProchazeni } from "./prochazeni-obsahu";

/**
 * Jediné napojení už připraveného rozpoznání návštěvy.
 * Vypnutý příjem se vrací dřív, než se návštěva vyhodnotí nebo odešle.
 */
export async function napojitRozpoznaniNavstevy(
  povoleno: boolean,
  vstup: BranaNavstevaVstup,
  odeslat: BranaAnalytikaOdesilac,
  trvaleUloziste?: BranaNavstevaUloziste | null,
  pohled?: BranaAnalytikaPohled,
): Promise<BranaOdeslaniVysledek> {
  if (!povoleno) {
    return { pokusu: 0, odeslano: false };
  }

  return odeslatRozpoznanouNavstevu(vstup, odeslat, trvaleUloziste, pohled);
}

function ulozistePanelu(): BranaNavstevaUloziste | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function hledaniZOkna(): string {
  try {
    return window.location.search;
  } catch {
    return "";
  }
}

function ulozisteTrvale(): BranaNavstevaUloziste | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Spuštění v okně veřejné BRÁNY. Při vypnutém příjmu nic neposlouchá
 * a na úložiště panelu nesáhne.
 */
export function spustitRozpoznaniNavstevyVOkne(
  pohled: BranaAnalytikaPohled,
  spolecneOdeslani = false,
): () => void {
  if (!BRANA_ANALYTIKA_PRIJEM_ZAPNUT) {
    return () => {};
  }
  if (!jeOdeslaniBranaAnalytikyPovoleno()) {
    return () => {};
  }

  const uloziste = ulozistePanelu();
  const odeslat: BranaAnalytikaOdesilac = (url, pozadavek) => {
    if (spolecneOdeslani) zaraditMestskeUkazatele(pozadavek.body);
    return fetch(url, pozadavek);
  };
  const hledani = hledaniZOkna();
  const rozhodnuti = (() => {
    try {
      return zaznamenatSpolecnouCastVOkne("mesto", Date.now(), spolecneOdeslani);
    } catch {
      /* Společný stav nesmí zastavit kulturní měření. */
      return null;
    }
  })();
  const setrvani = spolecneOdeslani ? spustitSetrvaniMesta(rozhodnuti?.celkem === true) : null;
  void napojitRozpoznaniNavstevy(
    true,
    {
      uloziste,
      ted: Date.now(),
      spusteni: zjistitSpusteni({
        matchMedia: (dotaz) => window.matchMedia(dotaz),
        navigator: {
          standalone: (window.navigator as { standalone?: boolean }).standalone,
        },
      }),
      hledani,
    },
    odeslat,
    ulozisteTrvale(),
    pohled,
  );
  const uklidProchazeni = pripojitProchazeniVOkne(uloziste, pohled, odeslat);

  const priViditelnosti = () => {
    const ted = Date.now();
    if (document.visibilityState === "hidden") {
      oznacitOdchodDoPozadi(uloziste, ted);
      try {
        oznacitOdchodSpolecneVOkne(ted);
      } catch {
        /* Odchod společné návštěvy nesmí zastavit kulturní značku. */
      }
      setrvani?.priSkryti();
      return;
    }
    try {
      const navrat = zaznamenatSpolecnouCastVOkne("mesto", ted, spolecneOdeslani);
      setrvani?.priNavratu(navrat?.celkem === true);
    } catch {
      /* Návrat z pozadí kulturní návštěvu znovu neodesílá. */
    }
  };
  document.addEventListener("visibilitychange", priViditelnosti);
  return () => {
    uklidProchazeni();
    document.removeEventListener("visibilitychange", priViditelnosti);
    setrvani?.uklid();
  };
}

const KLIC_SETRVANI_MESTA = "brana_setrvani_mesta";
const PRODLENI_ODESLANI_MS = 60_000;

function cistSetrvaniMesta(uloziste: BranaNavstevaUloziste | null): StavSetrvani {
  if (!uloziste) return nacistStavSetrvani(null);
  try {
    return nacistStavSetrvani(uloziste.getItem(KLIC_SETRVANI_MESTA));
  } catch {
    return nacistStavSetrvani(null);
  }
}

function ulozitSetrvaniMesta(uloziste: BranaNavstevaUloziste | null, stav: StavSetrvani): void {
  if (!uloziste) return;
  try {
    uloziste.setItem(KLIC_SETRVANI_MESTA, serializovatStavSetrvani(stav));
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

async function odeslatDavkuSetrvaniMesta(
  uloziste: BranaNavstevaUloziste | null,
  stav: StavSetrvani,
): Promise<StavSetrvani> {
  const pripraveno = pripravitDavkuSetrvani(stav, novyDokladAnalytiky);
  ulozitSetrvaniMesta(uloziste, pripraveno.stav);
  const davka = pripraveno.davka;
  if (!davka) return pripraveno.stav;
  const hlaseni = rozhodnoutHlaseniSetrvani(precistHlaseniSetrvani(uloziste), davka);
  const den = prirustekSetrvaniMesta(davka.ms, davka.pocet, hlaseni.navstevy);
  if (!den) return pripraveno.stav;
  ulozitHlaseniSetrvani(uloziste, hlaseni.doklad);
  try {
    const odpoved = await fetch(CESTA_NAVSTEVY_NA_KOLE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ typ: "spolecne", doklad: davka.doklad, den }),
      credentials: "same-origin",
      keepalive: true,
    });
    if (!odpoved.ok) return cistSetrvaniMesta(uloziste);
  } catch {
    return cistSetrvaniMesta(uloziste);
  }
  const potvrzeno = potvrditDavkuSetrvani(cistSetrvaniMesta(uloziste));
  ulozitSetrvaniMesta(uloziste, potvrzeno);
  ulozitHlaseniSetrvani(uloziste, dokladHlaseniPoZmeneNavstevy(potvrzeno, precistHlaseniSetrvani(uloziste)));
  return potvrzeno;
}

function spustitSetrvaniMesta(novaNavsteva: boolean): {
  priSkryti: () => void;
  priNavratu: (jeNova: boolean) => void;
  uklid: () => void;
} {
  const uloziste = ulozistePanelu();
  let behOd: number | null = null;
  let odesila = false;
  let zruseno = false;

  const popredi = () => {
    try {
      return document.visibilityState === "visible" && document.hasFocus();
    } catch {
      return false;
    }
  };

  const uzavrit = () => {
    const uzavreny = uzavritUsek({ ...cistSetrvaniMesta(uloziste), behOd }, Date.now());
    behOd = null;
    ulozitSetrvaniMesta(uloziste, uzavreny);
    return uzavreny;
  };

  const otevrit = () => {
    if (!popredi() || behOd !== null) return;
    behOd = otevritUsek({ ...cistSetrvaniMesta(uloziste), behOd: null }, Date.now()).behOd;
  };

  const odeslatCas = (pokracovat: boolean) => {
    const uzavreny = uzavrit();
    if ((uzavreny.nahromadenoMs > 0 || uzavreny.ceka) && !odesila) {
      odesila = true;
      void odeslatDavkuSetrvaniMesta(uloziste, uzavreny)
        .catch(() => undefined)
        .finally(() => {
          odesila = false;
        });
    }
    if (pokracovat && popredi() && !zruseno) otevrit();
  };

  const obnovitNavstevu = (jeNova: boolean) => {
    if (!jeNova) return;
    const poDobe = oznacitNovouNavstevuSetrvani(cistSetrvaniMesta(uloziste));
    ulozitSetrvaniMesta(uloziste, poDobe);
    ulozitHlaseniSetrvani(uloziste, dokladHlaseniPoZmeneNavstevy(poDobe, precistHlaseniSetrvani(uloziste)));
    if (!odesila && (poDobe.ceka || poDobe.nahromadenoMs > 0)) {
      odesila = true;
      void odeslatDavkuSetrvaniMesta(uloziste, poDobe)
        .catch(() => undefined)
        .finally(() => {
          odesila = false;
        });
    }
  };

  obnovitNavstevu(novaNavsteva);
  otevrit();
  const casovac = window.setInterval(() => {
    if (!popredi()) return;
    odeslatCas(true);
  }, PRODLENI_ODESLANI_MS);
  const priRozmazani = () => odeslatCas(false);
  const priFokusu = () => otevrit();
  window.addEventListener("blur", priRozmazani);
  window.addEventListener("focus", priFokusu);
  window.addEventListener("pagehide", priRozmazani);

  return {
    priSkryti: () => odeslatCas(false),
    priNavratu: (jeNova: boolean) => {
      obnovitNavstevu(jeNova);
      otevrit();
    },
    uklid: () => {
      zruseno = true;
      window.clearInterval(casovac);
      window.removeEventListener("blur", priRozmazani);
      window.removeEventListener("focus", priFokusu);
      window.removeEventListener("pagehide", priRozmazani);
      odeslatCas(false);
    },
  };
}

/** Nabídka plochy ve městě. Jen zkušební běh, na zápis se nečeká. */
export function zaraditPlochuMesta(typ: BranaAnalytikaPlocha): void {
  if (!jeSpolecneMereniZapnute()) return;
  try {
    zaraditMestskeUkazatele(JSON.stringify({ udalosti: [{ typ }] }));
  } catch {
    // Společné přiřazení nesmí přerušit instalaci.
  }
}

function zaraditMestskeUkazatele(telo: string): void {
  try {
    const den = prirustekSpolecnyZKulturniDavky(JSON.parse(telo) as unknown);
    if (!den) return;
    const uloziste = ulozistePanelu();
    if (!pridatCekajiciSpolecne(uloziste, den)) return;
    void odeslatCekajiciSpolecne(uloziste, odeslatSpolecnyDen).catch(() => undefined);
  } catch {
    /* Společné přiřazení nesmí zastavit kulturní měření. */
  }
}

async function odeslatSpolecnyDen(telo: string): Promise<{ ok: boolean }> {
  const odpoved = await fetch(CESTA_NAVSTEVY_NA_KOLE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: telo,
    credentials: "same-origin",
    keepalive: true,
  });
  return { ok: odpoved.ok };
}

function pripojitProchazeniVOkne(
  uloziste: BranaNavstevaUloziste | null,
  pohled: BranaAnalytikaPohled,
  odeslat: BranaAnalytikaOdesilac,
): () => void {
  try {
    const nalezeny = document.querySelector("section.brana-prostor-obsah");
    const koren = nalezeny instanceof HTMLElement ? nalezeny : null;
    return pripojitMereniProchazeni(
      koren,
      uloziste,
      pohled,
      (udalosti) => odeslatUdalostiProchazeni(udalosti, odeslat),
      (cil, callback) => {
        if (typeof ResizeObserver === "undefined") {
          return () => {};
        }
        const pozorovatel = new ResizeObserver(() => callback());
        pozorovatel.observe(cil);
        return () => pozorovatel.disconnect();
      },
    );
  } catch {
    return () => {};
  }
}

/**
 * Jeden stisk sdílení. Při vypnutém příjmu se úložiště nečte a požadavek se neodešle.
 */
export function zaznamenatKlikSdileniVOkne(): Promise<BranaOdeslaniVysledek> {
  if (!BRANA_ANALYTIKA_PRIJEM_ZAPNUT) {
    return Promise.resolve({ pokusu: 0, odeslano: false });
  }
  if (!jeOdeslaniBranaAnalytikyPovoleno()) {
    return Promise.resolve({ pokusu: 0, odeslano: false });
  }

  if (jeSpolecneMereniZapnute()) {
    try {
      zaraditMestskeUkazatele(JSON.stringify({ udalosti: [{ typ: "sdileni" }] }));
    } catch {
      // Společné přiřazení nesmí změnit kulturní sdílení.
    }
  }

  const odeslat: BranaAnalytikaOdesilac = (url, pozadavek) => fetch(url, pozadavek);
  return odeslatKlikSdileni(odeslat);
}

/**
 * Jedno kliknutí na Třeboň po celý rok. Při vypnutém příjmu se úložiště nečte.
 * Společný stín se nečeká a kulturní přechod nemění.
 */
export function zaznamenatKlikNaTrebonVOkne(): Promise<BranaOdeslaniVysledek> {
  if (!BRANA_ANALYTIKA_PRIJEM_ZAPNUT) {
    return Promise.resolve({ pokusu: 0, odeslano: false });
  }
  if (!jeOdeslaniBranaAnalytikyPovoleno()) {
    return Promise.resolve({ pokusu: 0, odeslano: false });
  }

  if (jeSpolecneMereniZapnute()) {
    try {
      zaraditMestskeUkazatele(JSON.stringify({ udalosti: [{ typ: "proklikTrebon" }] }));
    } catch {
      // Společné přiřazení nesmí změnit kulturní proklik.
    }
  }

  const odeslat: BranaAnalytikaOdesilac = (url, pozadavek) => fetch(url, pozadavek);
  return odeslatKlikNaTrebon(odeslat);
}
