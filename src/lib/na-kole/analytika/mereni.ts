import { odeslatCekajiciAkce, zaznamenatAkciNaKole } from "./akce";
import { oznacitOdchodSpolecneVOkne, zaznamenatSpolecnouCastVOkne } from "./spolecna-navsteva-panel";
import { jeBranaAnalytikaVyloucena } from "@/lib/brana/analytika/vylouceni-zarizeni";
import { oznacitOdchodNaKole, type UlozisteNavstevy } from "./navsteva";
import { novyDokladAnalytiky, odeslatTeloAnalytiky, panelNavstevy, zahajitNavstevu } from "./odeslani";
import { rozhodnoutOtevreniPohleduNaKole, vratitPohledNaKole } from "./pohled";
import {
  nactiRozmeryNaKole,
  pocatecniStavProchazeni,
  posouditKrokProchazeni,
  prijmoutProchazeniNaKole,
  smazatProchazeniNaKole,
  vratitProchazeniNaKole,
  type MetrikaProchazeni,
} from "./prochazeni";
import {
  KLIC_SETRVANI_NA_KOLE,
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
} from "./setrvani";
import type { PohledAnalytiky } from "./typy";

const PRODLENI_ODESLANI_MS = 60_000;

function vylouceno(): boolean {
  try {
    return typeof document === "undefined" || document.visibilityState === "hidden" || jeBranaAnalytikaVyloucena();
  } catch {
    return true;
  }
}

function cistSetrvani(uloziste: UlozisteNavstevy | null): StavSetrvani {
  if (!uloziste) return nacistStavSetrvani(null);
  try {
    return nacistStavSetrvani(uloziste.getItem(KLIC_SETRVANI_NA_KOLE));
  } catch {
    return nacistStavSetrvani(null);
  }
}

function ulozitSetrvani(uloziste: UlozisteNavstevy | null, stav: StavSetrvani): void {
  if (!uloziste) return;
  try {
    uloziste.setItem(KLIC_SETRVANI_NA_KOLE, serializovatStavSetrvani(stav));
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

async function odeslatPohled(uloziste: UlozisteNavstevy | null, pohled: PohledAnalytiky): Promise<void> {
  const otevreni = rozhodnoutOtevreniPohleduNaKole(uloziste, pohled, false);
  if (!otevreni) return;
  const doklad = novyDokladAnalytiky();
  if (!doklad) {
    vratitPohledNaKole(uloziste, otevreni.predchozi);
    return;
  }
  const vysledek = await odeslatTeloAnalytiky(
    JSON.stringify({ typ: "pohled", pohled: otevreni.pohled, raz: otevreni.raz, doklad }),
  );
  if (vysledek === "neautorizovano") vratitPohledNaKole(uloziste, otevreni.predchozi);
}

async function odeslatProchazeni(
  uloziste: UlozisteNavstevy | null,
  pohled: PohledAnalytiky,
  metriky: MetrikaProchazeni[],
  predchozi: string | null,
): Promise<void> {
  const doklad = novyDokladAnalytiky();
  if (!doklad) {
    vratitProchazeniNaKole(uloziste, predchozi);
    return;
  }
  const vysledek = await odeslatTeloAnalytiky(
    JSON.stringify({
      typ: "prochazeni",
      pohled,
      metrika: metriky.length === 2 ? "konec" : metriky[0],
      doklad,
    }),
  );
  if (vysledek === "neautorizovano") vratitProchazeniNaKole(uloziste, predchozi);
}

/**
 * Jedna dávka. Když konec přijde spolu s delším seznamem, delší seznam
 * musí být v denním součtu dřív, jinak by zápis konce den odmítl.
 * Proto se obě nové značky pošlou jako dvě po sobě jdoucí dávky se stejným
 * dokladem jen u první; druhá má vlastní doklad.
 */
async function odeslatNoveProchazeni(
  uloziste: UlozisteNavstevy | null,
  pohled: PohledAnalytiky,
  metriky: MetrikaProchazeni[],
  predchozi: string | null,
): Promise<void> {
  if (metriky.length === 0) return;
  if (metriky.length === 1) {
    await odeslatProchazeni(uloziste, pohled, metriky, predchozi);
    return;
  }
  const prvni = novyDokladAnalytiky();
  const druhy = novyDokladAnalytiky();
  if (!prvni || !druhy) {
    vratitProchazeniNaKole(uloziste, predchozi);
    return;
  }
  const delsi = await odeslatTeloAnalytiky(
    JSON.stringify({ typ: "prochazeni", pohled, metrika: "delsi", doklad: prvni }),
  );
  if (delsi === "neautorizovano") {
    vratitProchazeniNaKole(uloziste, predchozi);
    return;
  }
  if (delsi !== "prijato") return;
  const konec = await odeslatTeloAnalytiky(
    JSON.stringify({ typ: "prochazeni", pohled, metrika: "konec", doklad: druhy }),
  );
  if (konec === "neautorizovano") {
    vratitProchazeniNaKole(uloziste, predchozi);
    prijmoutProchazeniNaKole(uloziste, pohled, { delsi: true, konec: false });
  }
}

async function odeslatSetrvani(uloziste: UlozisteNavstevy | null, stav: StavSetrvani): Promise<StavSetrvani> {
  const pripraveno = pripravitDavkuSetrvani(stav, novyDokladAnalytiky);
  ulozitSetrvani(uloziste, pripraveno.stav);
  const davka = pripraveno.davka;
  if (!davka) return pripraveno.stav;
  const hlaseni = rozhodnoutHlaseniSetrvani(precistHlaseniSetrvani(uloziste), davka);
  ulozitHlaseniSetrvani(uloziste, hlaseni.doklad);
  const telo: { typ: "setrvani"; ms: number; pocet: 0 | 1; doklad: string; navstevy?: 1 } = {
    typ: "setrvani",
    ms: davka.ms,
    pocet: davka.pocet,
    doklad: davka.doklad,
  };
  if (hlaseni.navstevy === 1) telo.navstevy = 1;
  const vysledek = await odeslatTeloAnalytiky(JSON.stringify(telo));
  if (vysledek !== "prijato") return cistSetrvani(uloziste);
  const potvrzeno = potvrditDavkuSetrvani(cistSetrvani(uloziste));
  ulozitSetrvani(uloziste, potvrzeno);
  ulozitHlaseniSetrvani(uloziste, dokladHlaseniPoZmeneNavstevy(potvrzeno, precistHlaseniSetrvani(uloziste)));
  return potvrzeno;
}

/**
 * Po vykreslení. Neúspěch se spolkne a stránku nezastaví.
 * Vyloučené zařízení se ani neoznačí jako návštěva.
 * Změna pohledu nezakládá novou návštěvu.
 */
export function spustitMereniNaKole(pohled: PohledAnalytiky): () => void {
  const uloziste = panelNavstevy();
  let stavProchazeni = pocatecniStavProchazeni();
  let prochazeniBezi = false;
  let zruseno = false;
  let casovac = 0;
  let behOd: number | null = null;
  let odesilaCas = false;
  let mereniPovoleno = false;

  const popredi = () => {
    try {
      return document.visibilityState === "visible" && document.hasFocus();
    } catch {
      return false;
    }
  };

  const uzavrit = () => {
    const uzavreny = uzavritUsek({ ...cistSetrvani(uloziste), behOd }, Date.now());
    behOd = null;
    ulozitSetrvani(uloziste, uzavreny);
    return uzavreny;
  };

  const otevrit = () => {
    if (!popredi() || vylouceno() || behOd !== null) return;
    const otevreny = otevritUsek({ ...cistSetrvani(uloziste), behOd: null }, Date.now());
    behOd = otevreny.behOd;
  };

  const odeslatCas = (pokracovat: boolean) => {
    const uzavreny = uzavrit();
    if ((uzavreny.nahromadenoMs > 0 || uzavreny.ceka) && !odesilaCas) {
      odesilaCas = true;
      void odeslatSetrvani(uloziste, uzavreny)
        .catch(() => undefined)
        .finally(() => {
          odesilaCas = false;
        });
    }
    if (pokracovat && popredi() && !zruseno) otevrit();
  };

  const naplanovat = () => {
    window.clearInterval(casovac);
    casovac = window.setInterval(() => {
      if (!popredi()) return;
      odeslatCas(true);
    }, PRODLENI_ODESLANI_MS);
  };

  const zacit = async () => {
    if (vylouceno()) return;
    try {
      zaznamenatSpolecnouCastVOkne("kolo", Date.now(), true);
    } catch {
      /* Společný stav nesmí zastavit měření NA KOLE. */
    }
    mereniPovoleno = false;
    const navsteva = await zahajitNavstevu(Date.now(), pohled);
    if (zruseno) return;
    if (navsteva.stav === "mimo") return;
    if (navsteva.stav === "nova") {
      smazatProchazeniNaKole(uloziste);
      stavProchazeni = pocatecniStavProchazeni();
      const poDobe = oznacitNovouNavstevuSetrvani(cistSetrvani(uloziste));
      ulozitSetrvani(uloziste, poDobe);
      ulozitHlaseniSetrvani(uloziste, dokladHlaseniPoZmeneNavstevy(poDobe, precistHlaseniSetrvani(uloziste)));
      if (!odesilaCas && (poDobe.ceka || poDobe.nahromadenoMs > 0)) {
        odesilaCas = true;
        void odeslatSetrvani(uloziste, poDobe)
          .catch(() => undefined)
          .finally(() => {
            odesilaCas = false;
          });
      }
    } else {
      void odeslatPohled(uloziste, pohled).catch(() => undefined);
    }
    otevrit();
    naplanovat();
    mereniPovoleno = true;
    zmeritProchazeni("obsah");
  };

  const zmeritProchazeni = (duvod: "obsah" | "scroll") => {
    if (!mereniPovoleno || prochazeniBezi || vylouceno()) return;
    const koren = document.querySelector("section.na-kole-obsah");
    if (!(koren instanceof HTMLElement)) return;
    const rozmery = nactiRozmeryNaKole(koren);
    if (!rozmery) return;
    const krok = posouditKrokProchazeni(stavProchazeni, rozmery, duvod);
    stavProchazeni = krok.stav;
    if (!krok.delsi && !krok.konec) return;
    const prijato = prijmoutProchazeniNaKole(uloziste, pohled, { delsi: krok.delsi, konec: krok.konec });
    if (prijato.metriky.length === 0) return;
    prochazeniBezi = true;
    void odeslatNoveProchazeni(uloziste, pohled, prijato.metriky, prijato.predchozi)
      .catch(() => undefined)
      .finally(() => {
        prochazeniBezi = false;
      });
  };

  const priViditelnosti = () => {
    try {
      if (document.visibilityState === "hidden") {
        const ted = Date.now();
        oznacitOdchodNaKole(uloziste, ted);
        try {
          oznacitOdchodSpolecneVOkne(ted);
        } catch {
          /* Společný odchod nesmí zastavit měření. */
        }
        odeslatCas(false);
        return;
      }
      void zacit().catch(() => undefined);
    } catch {
      /* Analytika nesmí ovlivnit přepnutí popředí. */
    }
  };

  const priRozmazani = () => {
    odeslatCas(false);
  };

  const priFokusu = () => {
    otevrit();
  };

  const priScrollu = () => {
    zmeritProchazeni("scroll");
  };

  const priKliknuti = (udalost: Event) => {
    const cil = udalost.target;
    if (!(cil instanceof Element) || !cil.closest(".na-kole-spendlik")) return;
    void zaznamenatAkciNaKole("spendlik").catch(() => undefined);
  };

  void zacit().catch(() => undefined);
  void odeslatCekajiciAkce().catch(() => undefined);
  document.addEventListener("click", priKliknuti);
  document.addEventListener("visibilitychange", priViditelnosti);
  window.addEventListener("blur", priRozmazani);
  window.addEventListener("focus", priFokusu);
  window.addEventListener("pagehide", priRozmazani);
  const koren = document.querySelector("section.na-kole-obsah");
  koren?.addEventListener("scroll", priScrollu, { passive: true });

  return () => {
    zruseno = true;
    window.clearInterval(casovac);
    document.removeEventListener("click", priKliknuti);
    document.removeEventListener("visibilitychange", priViditelnosti);
    window.removeEventListener("blur", priRozmazani);
    window.removeEventListener("focus", priFokusu);
    window.removeEventListener("pagehide", priRozmazani);
    koren?.removeEventListener("scroll", priScrollu);
    odeslatCas(false);
  };
}
