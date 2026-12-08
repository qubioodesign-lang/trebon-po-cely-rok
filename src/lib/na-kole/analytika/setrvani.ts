/**
 * Doba v popředí jedné návštěvy NA KOLE.
 * Do součtu jde jen čas, kdy je stránka viditelná a okno má fokus.
 * Jedna návštěva přispěje do počtu nejvýš jednou. Průměr je součet dělený tímto počtem.
 * Otevřená záložka se omezí na hodinu, aby zapomenuté okno neurčilo průměr.
 */
export const DOBA_SETRVANI_STROP_MS = 60 * 60 * 1000;

export const KLIC_SETRVANI_NA_KOLE = "na_kole_analytika_setrvani";

export type DavkaSetrvani = {
  ms: number;
  pocet: 0 | 1;
  doklad: string;
};

export type StavSetrvani = {
  behOd: number | null;
  nahromadenoMs: number;
  uznanoMs: number;
  pocetUznan: boolean;
  ceka: DavkaSetrvani | null;
  poPotvrzeniVynulovat: boolean;
};

export function pocatecniStavSetrvani(): StavSetrvani {
  return {
    behOd: null,
    nahromadenoMs: 0,
    uznanoMs: 0,
    pocetUznan: false,
    ceka: null,
    poPotvrzeniVynulovat: false,
  };
}

function celaMs(hodnota: unknown): hodnota is number {
  return typeof hodnota === "number" && Number.isSafeInteger(hodnota) && hodnota >= 0 && hodnota <= DOBA_SETRVANI_STROP_MS;
}

function cistDavku(raw: unknown): DavkaSetrvani | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (!celaMs(zdroj.ms) || zdroj.ms <= 0) return null;
  if (zdroj.pocet !== 0 && zdroj.pocet !== 1) return null;
  if (typeof zdroj.doklad !== "string" || !/^[a-f0-9]{16}$/.test(zdroj.doklad)) return null;
  return { ms: zdroj.ms, pocet: zdroj.pocet, doklad: zdroj.doklad };
}

export function nacistStavSetrvani(raw: string | null): StavSetrvani {
  if (!raw) return pocatecniStavSetrvani();
  try {
    const zdroj = JSON.parse(raw) as Record<string, unknown>;
    if (!celaMs(zdroj.nahromadenoMs) || !celaMs(zdroj.uznanoMs)) return pocatecniStavSetrvani();
    if (typeof zdroj.pocetUznan !== "boolean" || typeof zdroj.poPotvrzeniVynulovat !== "boolean") {
      return pocatecniStavSetrvani();
    }
    const ceka = zdroj.ceka === null || zdroj.ceka === undefined ? null : cistDavku(zdroj.ceka);
    if (zdroj.ceka !== null && zdroj.ceka !== undefined && !ceka) return pocatecniStavSetrvani();
    return {
      behOd: null,
      nahromadenoMs: zdroj.nahromadenoMs,
      uznanoMs: zdroj.uznanoMs,
      pocetUznan: zdroj.pocetUznan,
      ceka,
      poPotvrzeniVynulovat: zdroj.poPotvrzeniVynulovat,
    };
  } catch {
    return pocatecniStavSetrvani();
  }
}

export function serializovatStavSetrvani(stav: StavSetrvani): string {
  return JSON.stringify({
    nahromadenoMs: stav.nahromadenoMs,
    uznanoMs: stav.uznanoMs,
    pocetUznan: stav.pocetUznan,
    ceka: stav.ceka,
    poPotvrzeniVynulovat: stav.poPotvrzeniVynulovat,
  });
}

function volno(stav: StavSetrvani): number {
  const obsazeno = stav.uznanoMs + (stav.ceka?.ms ?? 0) + stav.nahromadenoMs;
  return Math.max(0, DOBA_SETRVANI_STROP_MS - obsazeno);
}

export function otevritUsek(stav: StavSetrvani, ted: number): StavSetrvani {
  if (!Number.isFinite(ted) || stav.behOd !== null || volno(stav) <= 0) return stav;
  return { ...stav, behOd: ted };
}

export function uzavritUsek(stav: StavSetrvani, ted: number): StavSetrvani {
  if (stav.behOd === null || !Number.isFinite(ted)) return { ...stav, behOd: null };
  const delta = Math.max(0, ted - stav.behOd);
  const pridat = Math.min(delta, volno(stav));
  return { ...stav, behOd: null, nahromadenoMs: stav.nahromadenoMs + pridat };
}

export function pripravitDavkuSetrvani(
  stav: StavSetrvani,
  novyDoklad: () => string | null,
): { stav: StavSetrvani; davka: DavkaSetrvani | null } {
  if (stav.ceka) return { stav, davka: stav.ceka };
  if (stav.nahromadenoMs <= 0) return { stav, davka: null };
  const doklad = novyDoklad();
  if (!doklad) return { stav, davka: null };
  const davka: DavkaSetrvani = {
    ms: stav.nahromadenoMs,
    pocet: stav.pocetUznan ? 0 : 1,
    doklad,
  };
  return { stav: { ...stav, nahromadenoMs: 0, ceka: davka }, davka };
}

export function potvrditDavkuSetrvani(stav: StavSetrvani): StavSetrvani {
  if (!stav.ceka) return stav;
  const dalsi: StavSetrvani = {
    ...stav,
    uznanoMs: Math.min(DOBA_SETRVANI_STROP_MS, stav.uznanoMs + stav.ceka.ms),
    pocetUznan: stav.pocetUznan || stav.ceka.pocet === 1,
    ceka: null,
  };
  if (!dalsi.poPotvrzeniVynulovat) return dalsi;
  return { ...dalsi, uznanoMs: 0, pocetUznan: false, poPotvrzeniVynulovat: false };
}

/** Další návštěva má vlastní hodinu a vlastní započtení do průměru. */
export function oznacitNovouNavstevuSetrvani(stav: StavSetrvani): StavSetrvani {
  if (stav.ceka || stav.nahromadenoMs > 0) return { ...stav, poPotvrzeniVynulovat: true };
  return { ...stav, uznanoMs: 0, pocetUznan: false, behOd: null, poPotvrzeniVynulovat: false };
}

export const KLIC_HLASENI_SETRVANI = "brana_setrvani_hlaseni";

type UlozisteHlaseniSetrvani = {
  getItem(klic: string): string | null;
  setItem(klic: string, hodnota: string): void;
  removeItem(klic: string): void;
};

/**
 * Jedna společná návštěva drží nejvýš jeden doklad.
 * Opakování téhož dokladu zůstává jedničkou i před potvrzením zápisu.
 * Doklad druhé části už jedničku nedostane. Počet části se nemění.
 */
export function rozhodnoutHlaseniSetrvani(
  drzenyDoklad: string | null,
  davka: { doklad: string; pocet: 0 | 1 },
): { navstevy: 0 | 1; doklad: string | null } {
  if (davka.pocet !== 1) return { navstevy: 0, doklad: drzenyDoklad };
  if (drzenyDoklad === null || drzenyDoklad === davka.doklad) {
    return { navstevy: 1, doklad: davka.doklad };
  }
  return { navstevy: 0, doklad: drzenyDoklad };
}

/** Čekající dávka si doklad drží. Uvolní se až po potvrzení, když nová návštěva počet vynuluje. */
export function dokladHlaseniPoZmeneNavstevy(stav: StavSetrvani, drzeny: string | null): string | null {
  if (stav.ceka || stav.poPotvrzeniVynulovat) return drzeny;
  if (!stav.pocetUznan) return null;
  return drzeny;
}

export function precistHlaseniSetrvani(uloziste: UlozisteHlaseniSetrvani | null): string | null {
  if (!uloziste) return null;
  try {
    const text = uloziste.getItem(KLIC_HLASENI_SETRVANI);
    return text && /^[a-f0-9]{16}$/.test(text) ? text : null;
  } catch {
    return null;
  }
}

export function ulozitHlaseniSetrvani(uloziste: UlozisteHlaseniSetrvani | null, doklad: string | null): void {
  if (!uloziste) return;
  try {
    if (!doklad || !/^[a-f0-9]{16}$/.test(doklad)) {
      uloziste.removeItem(KLIC_HLASENI_SETRVANI);
      return;
    }
    uloziste.setItem(KLIC_HLASENI_SETRVANI, doklad);
  } catch {
    /* Úložiště nesmí shodit měření. */
  }
}
