import { BRANA_ANALYTIKA_POHLEDY, type BranaAnalytikaPohled } from "@/lib/brana/analytika/model";
import { DOBA_SETRVANI_STROP_MS } from "./setrvani";
import {
  ANALYTIKA_POHLEDY,
  type DenSpolecneAnalytiky,
  type OblastAnalytiky,
  type PohledAnalytiky,
  type ZarizeniAnalytiky,
} from "./typy";
import { jeDokladNavstevy, pricistDenSpolecne, sestavitPrirustek, type PrirustekDne } from "./validace";

/**
 * Pevný pražský den zkušebního měření v chráněném Preview.
 * Není to produkční datum a každý den se neposouvá.
 */
export const SPOLECNE_ZKUSEBNI_OD = "2026-12-08";

export const MAX_TELA_NAVSTEVY_BAJTU = 1024;

export function teloPresahujeLimit(text: string): boolean {
  return text.length > MAX_TELA_NAVSTEVY_BAJTU;
}

export type TeloNavstevy = {
  typ: "navsteva";
  spusteni: "ikona" | "prohlizec";
  navstevnik?: "novy" | "vracejici";
  doklad: string;
  pohled?: PohledAnalytiky;
  raz?: "prvni" | "dalsi";
  zdroj?: "qr" | "sdileni" | "trebondnes";
  qrDesktop?: true;
};

export type TeloAkce = {
  typ: "spendlik" | "nakouknout" | "sdileni" | "plochaZobrazeni" | "plochaKlik" | "plochaZavreni";
  doklad: string;
};

export type TeloPohledu = {
  typ: "pohled";
  pohled: PohledAnalytiky;
  raz: "prvni" | "dalsi";
  doklad: string;
};

export type TeloProchazeni = {
  typ: "prochazeni";
  pohled: PohledAnalytiky;
  metrika: "delsi" | "konec";
  doklad: string;
};

export type TeloSetrvani = {
  typ: "setrvani";
  ms: number;
  pocet: 0 | 1;
  doklad: string;
  /** Jednička jen u dokladu, který společnou návštěvu do průměru CELKEM drží. */
  navstevy?: 0 | 1;
};

export type TeloSpolecne = {
  typ: "spolecne";
  doklad: string;
  den: DenSpolecneAnalytiky;
};

export type UdalostAnalytiky = TeloNavstevy | TeloPohledu | TeloProchazeni | TeloSetrvani | TeloAkce;

export type PrijataDavka = UdalostAnalytiky | TeloSpolecne;

function jePohled(hodnota: unknown): hodnota is PohledAnalytiky {
  return typeof hodnota === "string" && (ANALYTIKA_POHLEDY as readonly string[]).includes(hodnota);
}

function jeRaz(hodnota: unknown): hodnota is "prvni" | "dalsi" {
  return hodnota === "prvni" || hodnota === "dalsi";
}

/**
 * Přijme jen návštěvu. Zařízení, polohu ani User-Agent z těla nebere.
 * Čas určí server, ne odesílatel.
 */
export function cistTeloNavstevy(raw: unknown): TeloNavstevy | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  const klice = Object.keys(zdroj);
  const povolene = ["typ", "spusteni", "navstevnik", "doklad", "pohled", "raz", "zdroj", "qrDesktop"];
  if (!klice.includes("typ") || !klice.includes("spusteni") || !klice.includes("doklad")) return null;
  if (klice.some((klic) => !povolene.includes(klic))) return null;
  const maPohled = zdroj.pohled !== undefined || zdroj.raz !== undefined;
  if (maPohled && (!jePohled(zdroj.pohled) || !jeRaz(zdroj.raz))) return null;
  const maZdroj = zdroj.zdroj !== undefined || zdroj.qrDesktop !== undefined;
  if (maZdroj && !jeZdrojNavstevy(zdroj.zdroj, zdroj.qrDesktop)) return null;
  if (zdroj.typ !== "navsteva") return null;
  if (zdroj.spusteni !== "ikona" && zdroj.spusteni !== "prohlizec") return null;
  if (!jeDokladNavstevy(zdroj.doklad)) return null;
  if (zdroj.navstevnik !== undefined && zdroj.navstevnik !== "novy" && zdroj.navstevnik !== "vracejici") {
    return null;
  }

  const telo: TeloNavstevy = {
    typ: "navsteva",
    spusteni: zdroj.spusteni,
    doklad: zdroj.doklad,
  };
  if (zdroj.navstevnik === "novy" || zdroj.navstevnik === "vracejici") {
    telo.navstevnik = zdroj.navstevnik;
  }
  if (jePohled(zdroj.pohled) && jeRaz(zdroj.raz)) {
    telo.pohled = zdroj.pohled;
    telo.raz = zdroj.raz;
  }
  if (jeZdrojNavstevy(zdroj.zdroj, zdroj.qrDesktop)) {
    telo.zdroj = zdroj.zdroj;
    if (zdroj.qrDesktop === true) telo.qrDesktop = true;
  }
  return telo;
}

function jeZdrojNavstevy(
  zdroj: unknown,
  qrDesktop: unknown,
): zdroj is "qr" | "sdileni" | "trebondnes" {
  if (zdroj !== "qr" && zdroj !== "sdileni" && zdroj !== "trebondnes") return false;
  if (qrDesktop === undefined) return true;
  return zdroj === "qr" && qrDesktop === true;
}

export function cistUdalostAnalytiky(raw: unknown): UdalostAnalytiky | null {
  const davka = cistDavkuAnalytiky(raw);
  if (!davka || davka.typ === "spolecne") return null;
  return davka;
}

export function cistDavkuAnalytiky(raw: unknown): PrijataDavka | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (zdroj.typ === "spolecne") return cistTeloSpolecne(zdroj);
  if (zdroj.typ === "navsteva" || zdroj.typ === undefined) return cistTeloNavstevy(raw);
  if (zdroj.typ === "pohled") return cistPohled(zdroj);
  if (zdroj.typ === "prochazeni") return cistProchazeni(zdroj);
  if (zdroj.typ === "setrvani") return cistSetrvani(zdroj);
  if (jeAkce(zdroj.typ)) return cistAkci(zdroj);
  return null;
}

function cistTeloSpolecne(zdroj: Record<string, unknown>): TeloSpolecne | null {
  const klice = Object.keys(zdroj);
  if (!["typ", "doklad", "den"].every((klic) => klice.includes(klic))) return null;
  if (klice.some((klic) => !["typ", "doklad", "den"].includes(klic))) return null;
  if (!jeDokladNavstevy(zdroj.doklad)) return null;
  if (!zdroj.den || typeof zdroj.den !== "object" || Array.isArray(zdroj.den)) return null;
  const denZdroj = zdroj.den as Record<string, unknown>;
  if ("zarizeni" in denZdroj || "oblast" in denZdroj) return null;
  const den = pricistDenSpolecne(null, zdroj.den as DenSpolecneAnalytiky);
  if (!den) return null;
  return { typ: "spolecne", doklad: zdroj.doklad, den };
}

/** Zařízení a oblast doplní server jen u nové společné návštěvy. Z těla se neberou. */
export function doplnitPuvodSpolecne(
  den: DenSpolecneAnalytiky,
  zarizeni: ZarizeniAnalytiky,
  oblast: OblastAnalytiky,
): DenSpolecneAnalytiky {
  if (den.celkem !== 1) return den;
  return {
    ...den,
    zarizeni: { [zarizeni]: 1 },
    oblast: { [oblast]: 1 },
  };
}

/**
 * Pohled a scroll města do společného dne.
 * Návštěva se nepřenáší, takže CELKEM nezvedne.
 * Doba setrvání města jde vlastní dávkou. Kulturní historie se z ní nedoplňuje.
 */
export function prirustekSetrvaniMesta(
  ms: number,
  pocet: 0 | 1,
  navstevy: 0 | 1 = 0,
): DenSpolecneAnalytiky | null {
  if (!Number.isSafeInteger(ms) || ms < 1 || ms > DOBA_SETRVANI_STROP_MS) return null;
  if (pocet !== 0 && pocet !== 1) return null;
  if (navstevy !== 0 && navstevy !== 1) return null;
  const den: DenSpolecneAnalytiky = { setrvani: { mesto: { soucetMs: ms, pocet } } };
  if (navstevy === 1 && den.setrvani) den.setrvani.navstevy = 1;
  return den;
}

/**
 * Průměr CELKEM dělí součet času obou částí počtem návštěv, které dobu ohlásily.
 * Třetí číslo je setrvani.navstevy. Návštěva obou částí je v něm jednou.
 */
export function prumerDobySetrvaniCelkem(
  soucetMsMesta: number,
  soucetMsKola: number,
  celkemNavstev: number,
): number | null {
  if (!Number.isSafeInteger(soucetMsMesta) || soucetMsMesta < 0) return null;
  if (!Number.isSafeInteger(soucetMsKola) || soucetMsKola < 0) return null;
  if (!Number.isSafeInteger(celkemNavstev) || celkemNavstev < 1) return null;
  const soucet = soucetMsMesta + soucetMsKola;
  if (!Number.isSafeInteger(soucet)) return null;
  return soucet / celkemNavstev;
}

export function prirustekSpolecnyZKulturniDavky(raw: unknown): DenSpolecneAnalytiky | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const udalosti = (raw as { udalosti?: unknown }).udalosti;
  if (!Array.isArray(udalosti)) return null;
  let den: DenSpolecneAnalytiky | null = null;
  for (const udalost of udalosti) {
    const pridavek = prirustekKulturniUdalosti(udalost);
    if (!pridavek) continue;
    const soucet = pricistDenSpolecne(den, pridavek);
    if (!soucet) return null;
    den = soucet;
  }
  return den;
}

function prirustekKulturniUdalosti(raw: unknown): DenSpolecneAnalytiky | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (zdroj.typ === "pohled" && jeMestskyPohled(zdroj.pohled) && jeRaz(zdroj.raz)) {
    return { pohledy: { mesto: { [zdroj.pohled]: { [zdroj.raz]: 1 } } } };
  }
  if (
    zdroj.typ === "prochazeni" &&
    jeMestskyPohled(zdroj.pohled) &&
    (zdroj.metrika === "delsi" || zdroj.metrika === "konec")
  ) {
    return { prochazeni: { mesto: { [zdroj.pohled]: { [zdroj.metrika]: 1 } } } };
  }
  if (zdroj.typ === "sdileni") return { sdileniKlik: { mesto: 1 } };
  if (zdroj.typ === "plochaZobrazeni") return { plocha: { mesto: { zobrazeni: 1 } } };
  if (zdroj.typ === "plochaKlik") return { plocha: { mesto: { klik: 1 } } };
  if (zdroj.typ === "plochaZavreni") return { plocha: { mesto: { zavreni: 1 } } };
  if (zdroj.typ === "proklikTrebon") return { proklikTrebon: 1 };
  return null;
}

function jeMestskyPohled(hodnota: unknown): hodnota is BranaAnalytikaPohled {
  return typeof hodnota === "string" && (BRANA_ANALYTIKA_POHLEDY as readonly string[]).includes(hodnota);
}

/** Stín ukazatele NA KOLE. Návštěva části se do CELKEM nepřenáší. */
export function prirustekSpolecnyZUdalosti(udalost: UdalostAnalytiky): DenSpolecneAnalytiky | null {
  if (udalost.typ === "navsteva") return null;
  if (udalost.typ === "pohled") {
    return { pohledy: { kolo: { [udalost.pohled]: { [udalost.raz]: 1 } } } };
  }
  if (udalost.typ === "prochazeni") {
    return { prochazeni: { kolo: { [udalost.pohled]: { [udalost.metrika]: 1 } } } };
  }
  if (udalost.typ === "setrvani") {
    const den: DenSpolecneAnalytiky = { setrvani: { kolo: { soucetMs: udalost.ms, pocet: udalost.pocet } } };
    if (udalost.navstevy === 1 && den.setrvani) den.setrvani.navstevy = 1;
    return den;
  }
  if (udalost.typ === "spendlik") return { spendlikKlik: 1 };
  if (udalost.typ === "nakouknout") return { nakouknout: 1 };
  if (udalost.typ === "sdileni") return { sdileniKlik: { kolo: 1 } };
  if (udalost.typ === "plochaZobrazeni") return { plocha: { kolo: { zobrazeni: 1 } } };
  if (udalost.typ === "plochaKlik") return { plocha: { kolo: { klik: 1 } } };
  return { plocha: { kolo: { zavreni: 1 } } };
}

function jeAkce(hodnota: unknown): hodnota is TeloAkce["typ"] {
  return (
    hodnota === "spendlik" ||
    hodnota === "nakouknout" ||
    hodnota === "sdileni" ||
    hodnota === "plochaZobrazeni" ||
    hodnota === "plochaKlik" ||
    hodnota === "plochaZavreni"
  );
}

function cistAkci(zdroj: Record<string, unknown>): TeloAkce | null {
  const klice = Object.keys(zdroj);
  if (!["typ", "doklad"].every((klic) => klice.includes(klic))) return null;
  if (klice.some((klic) => !["typ", "doklad"].includes(klic))) return null;
  if (!jeAkce(zdroj.typ) || !jeDokladNavstevy(zdroj.doklad)) return null;
  return { typ: zdroj.typ, doklad: zdroj.doklad };
}

function cistPohled(zdroj: Record<string, unknown>): TeloPohledu | null {
  const klice = Object.keys(zdroj);
  if (!["typ", "pohled", "raz", "doklad"].every((klic) => klice.includes(klic))) return null;
  if (klice.some((klic) => !["typ", "pohled", "raz", "doklad"].includes(klic))) return null;
  if (!jePohled(zdroj.pohled) || !jeRaz(zdroj.raz) || !jeDokladNavstevy(zdroj.doklad)) return null;
  return { typ: "pohled", pohled: zdroj.pohled, raz: zdroj.raz, doklad: zdroj.doklad };
}

function cistProchazeni(zdroj: Record<string, unknown>): TeloProchazeni | null {
  const klice = Object.keys(zdroj);
  if (!["typ", "pohled", "metrika", "doklad"].every((klic) => klice.includes(klic))) return null;
  if (klice.some((klic) => !["typ", "pohled", "metrika", "doklad"].includes(klic))) return null;
  if (!jePohled(zdroj.pohled) || !jeDokladNavstevy(zdroj.doklad)) return null;
  if (zdroj.metrika !== "delsi" && zdroj.metrika !== "konec") return null;
  return { typ: "prochazeni", pohled: zdroj.pohled, metrika: zdroj.metrika, doklad: zdroj.doklad };
}

function cistSetrvani(zdroj: Record<string, unknown>): TeloSetrvani | null {
  const klice = Object.keys(zdroj);
  if (!["typ", "ms", "pocet", "doklad"].every((klic) => klice.includes(klic))) return null;
  if (klice.some((klic) => !["typ", "ms", "pocet", "doklad", "navstevy"].includes(klic))) return null;
  if (!jeDokladNavstevy(zdroj.doklad)) return null;
  if (typeof zdroj.ms !== "number" || !Number.isSafeInteger(zdroj.ms) || zdroj.ms < 1 || zdroj.ms > DOBA_SETRVANI_STROP_MS) {
    return null;
  }
  if (zdroj.pocet !== 0 && zdroj.pocet !== 1) return null;
  if (klice.includes("navstevy") && zdroj.navstevy !== 0 && zdroj.navstevy !== 1) return null;
  const telo: TeloSetrvani = { typ: "setrvani", ms: zdroj.ms, pocet: zdroj.pocet, doklad: zdroj.doklad };
  if (zdroj.navstevy === 0 || zdroj.navstevy === 1) telo.navstevy = zdroj.navstevy;
  return telo;
}

export function prirustekZNavstevy(
  telo: TeloNavstevy,
  zarizeni: ZarizeniAnalytiky,
  oblast: OblastAnalytiky,
  okamzik: Date,
): PrirustekDne {
  return sestavitPrirustek(okamzik, {
    navstevy: 1,
    novi: telo.navstevnik === "novy" ? 1 : 0,
    vracejici: telo.navstevnik === "vracejici" ? 1 : 0,
    spusteni: telo.spusteni === "ikona" ? { ikona: 1 } : { prohlizec: 1 },
    zarizeni: { [zarizeni]: 1 },
    oblast: { [oblast]: 1 },
    pohledy: telo.pohled && telo.raz ? { [telo.pohled]: { [telo.raz]: 1 } } : undefined,
    zdroje: telo.zdroj ? { [telo.zdroj]: 1 } : { nerozpoznano: 1 },
    qrDesktop: telo.zdroj === "qr" && telo.qrDesktop ? 1 : 0,
  });
}

export function prirustekZUdalosti(
  udalost: UdalostAnalytiky,
  zarizeni: ZarizeniAnalytiky,
  oblast: OblastAnalytiky,
  okamzik: Date,
): PrirustekDne {
  if (udalost.typ === "navsteva") return prirustekZNavstevy(udalost, zarizeni, oblast, okamzik);
  if (udalost.typ === "pohled") {
    return sestavitPrirustek(okamzik, {
      pohledy: { [udalost.pohled]: { [udalost.raz]: 1 } },
    });
  }
  if (udalost.typ === "prochazeni") {
    return sestavitPrirustek(okamzik, {
      prochazeni: { [udalost.pohled]: { [udalost.metrika]: 1 } },
    });
  }
  if (udalost.typ === "setrvani") {
    return sestavitPrirustek(okamzik, {
      dobaSetrvaniSoucetMs: udalost.ms,
      dobaSetrvaniPocet: udalost.pocet,
    });
  }
  if (udalost.typ === "spendlik") return sestavitPrirustek(okamzik, { spendlikKlik: 1 });
  if (udalost.typ === "nakouknout") return sestavitPrirustek(okamzik, { nakouknout: 1 });
  if (udalost.typ === "sdileni") return sestavitPrirustek(okamzik, { sdileniKlik: 1 });
  if (udalost.typ === "plochaZobrazeni") return sestavitPrirustek(okamzik, { plochaZobrazeni: 1 });
  if (udalost.typ === "plochaKlik") return sestavitPrirustek(okamzik, { plochaKlik: 1 });
  return sestavitPrirustek(okamzik, { plochaZavreni: 1 });
}
