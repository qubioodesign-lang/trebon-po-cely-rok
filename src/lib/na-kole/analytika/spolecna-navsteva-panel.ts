import { KLIC_BRANA_UZ_NAVSTIVIL, zjistitSpusteni } from "@/lib/brana/analytika/navsteva-klient";
import { KLIC_NAVSTEVNIKA_NA_KOLE } from "@/lib/na-kole/analytika/navsteva";
import { CESTA_NAVSTEVY_NA_KOLE, novyDokladAnalytiky } from "./odeslani";
import {
  oznacitOdchodSpolecneNavstevy,
  prazdnyStavSpolecneNavstevy,
  rozhodnoutSpolecnouNavstevu,
  type CastSpolecneNavstevy,
  type RozhodnutiSpolecneNavstevy,
  type StavSpolecneNavstevy,
} from "./spolecna-navsteva";
import type { DenSpolecneAnalytiky } from "./typy";
import { jeDokladNavstevy, pricistDenSpolecne, prirustekZeSpolecnehoRozhodnuti } from "./validace";
import { rozpoznatZdrojNavstevyNaKole } from "./zdroj";

/**
 * Stav jedné záložky. Na server nic neposílá a značku návštěvníka nezapisuje.
 * Značka se smí přečíst jen před zápisem starého měření, jinak by se nový
 * návštěvník v tomtéž načtení stal vracejícím se.
 */

export const KLIC_SPOLECNE_NAVSTEVY = "brana_spolecna_navsteva";
export const KLIC_FRONTY_SPOLECNE = "brana_spolecna_fronta";

type CekajiciSpolecne = { doklad: string; den: DenSpolecneAnalytiky };
type PotvrzeniZapisu = { ok?: boolean } | null;

export type UlozisteSpolecneNavstevy = {
  getItem(klic: string): string | null;
  setItem(klic: string, hodnota: string): void;
};

/** Dosavadní přijatá návštěva některé části. Hodnota značky zůstává „1“. */
export function precistDosavadniNavstevu(trvale: UlozisteSpolecneNavstevy | null): boolean {
  if (!trvale) return false;
  try {
    return (
      trvale.getItem(KLIC_BRANA_UZ_NAVSTIVIL) === "1" ||
      trvale.getItem(KLIC_NAVSTEVNIKA_NA_KOLE) === "1"
    );
  } catch {
    return false;
  }
}

function nacistStav(uloziste: UlozisteSpolecneNavstevy | null): StavSpolecneNavstevy {
  if (!uloziste) return prazdnyStavSpolecneNavstevy();
  try {
    const text = uloziste.getItem(KLIC_SPOLECNE_NAVSTEVY);
    if (!text) return prazdnyStavSpolecneNavstevy();
    const data: unknown = JSON.parse(text);
    if (!data || typeof data !== "object") return prazdnyStavSpolecneNavstevy();
    const zaznam = data as {
      bezi?: unknown;
      skryto?: unknown;
      posledni?: unknown;
      casti?: { mesto?: unknown; kolo?: unknown };
    };
    const casti = zaznam.casti;
    if (!casti || typeof casti !== "object") return prazdnyStavSpolecneNavstevy();
    return {
      bezi: zaznam.bezi === true,
      skryto: typeof zaznam.skryto === "number" && Number.isFinite(zaznam.skryto) ? zaznam.skryto : null,
      posledni: zaznam.posledni === "mesto" || zaznam.posledni === "kolo" ? zaznam.posledni : null,
      casti: { mesto: casti.mesto === true, kolo: casti.kolo === true },
    };
  } catch {
    return prazdnyStavSpolecneNavstevy();
  }
}

function ulozitStav(uloziste: UlozisteSpolecneNavstevy | null, stav: StavSpolecneNavstevy): void {
  if (!uloziste) return;
  try {
    uloziste.setItem(KLIC_SPOLECNE_NAVSTEVY, JSON.stringify(stav));
  } catch {
    /* Nedostupné úložiště panelu nesmí zastavit stránku. */
  }
}

export function zaznamenatSpolecnouCast(
  cast: CastSpolecneNavstevy,
  ted: number,
  uzNavstivil: boolean,
  uloziste: UlozisteSpolecneNavstevy | null,
): RozhodnutiSpolecneNavstevy {
  const rozhodnuti = rozhodnoutSpolecnouNavstevu({
    stav: nacistStav(uloziste),
    cast,
    ted,
    uzNavstivil,
  });
  ulozitStav(uloziste, rozhodnuti.stav);
  return rozhodnuti;
}

export function oznacitOdchodSpolecneVPanelu(ted: number, uloziste: UlozisteSpolecneNavstevy | null): void {
  ulozitStav(uloziste, oznacitOdchodSpolecneNavstevy(nacistStav(uloziste), ted));
}

function nacistFrontu(uloziste: UlozisteSpolecneNavstevy | null): CekajiciSpolecne[] {
  if (!uloziste) return [];
  try {
    const text = uloziste.getItem(KLIC_FRONTY_SPOLECNE);
    if (!text) return [];
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return [];
    const fronta: CekajiciSpolecne[] = [];
    for (const polozka of data) {
      if (!polozka || typeof polozka !== "object") continue;
      const zaznam = polozka as { doklad?: unknown; den?: DenSpolecneAnalytiky };
      if (!jeDokladNavstevy(zaznam.doklad)) continue;
      const den = pricistDenSpolecne(null, zaznam.den ?? {});
      if (!den) continue;
      fronta.push({ doklad: zaznam.doklad, den });
    }
    return fronta;
  } catch {
    return [];
  }
}

function ulozitFrontu(uloziste: UlozisteSpolecneNavstevy | null, fronta: readonly CekajiciSpolecne[]): boolean {
  if (!uloziste) return false;
  try {
    uloziste.setItem(KLIC_FRONTY_SPOLECNE, JSON.stringify(fronta));
    return true;
  } catch {
    return false;
  }
}

/** Doklad se zapíše dřív, než se dávka odešle. Neplatný den do fronty nepřijde. */
export function pridatCekajiciSpolecne(
  uloziste: UlozisteSpolecneNavstevy | null,
  den: DenSpolecneAnalytiky,
): string | null {
  const overeny = pricistDenSpolecne(null, den);
  const doklad = novyDokladAnalytiky();
  if (!overeny || !doklad) return null;
  const fronta = nacistFrontu(uloziste);
  fronta.push({ doklad, den: overeny });
  return ulozitFrontu(uloziste, fronta) ? doklad : null;
}

/**
 * Odešle čekající doklady v pořadí. Doklad zmizí z fronty jen po odpovědi ok.
 * Neúspěch, výjimka ani výpadek úložiště se na stránku nepropustí.
 */
export async function odeslatCekajiciSpolecne(
  uloziste: UlozisteSpolecneNavstevy | null,
  odeslat: (telo: string) => Promise<PotvrzeniZapisu>,
): Promise<void> {
  try {
    const fronta = nacistFrontu(uloziste);
    for (const polozka of fronta) {
      let potvrzeno = false;
      try {
        const odpoved = await odeslat(
          JSON.stringify({ typ: "spolecne", doklad: polozka.doklad, den: polozka.den }),
        );
        potvrzeno = odpoved?.ok === true;
      } catch {
        potvrzeno = false;
      }
      if (!potvrzeno) return;
      const zbyva = nacistFrontu(uloziste).filter((dalsi) => dalsi.doklad !== polozka.doklad);
      ulozitFrontu(uloziste, zbyva);
    }
  } catch {
    /* Čekající doklad nesmí zastavit veřejnou BRÁNU. */
  }
}

function denKOdeslani(rozhodnuti: RozhodnutiSpolecneNavstevy): DenSpolecneAnalytiky | null {
  const den = prirustekZeSpolecnehoRozhodnuti(rozhodnuti);
  if (!den || !rozhodnuti.zdroj) return den;
  try {
    const spusteni = zjistitSpusteni({
      matchMedia: (dotaz) => window.matchMedia(dotaz),
      navigator: {
        standalone: (window.navigator as { standalone?: boolean }).standalone,
      },
    });
    den.spusteni = spusteni === "ikona" ? { ikona: 1 } : { prohlizec: 1 };
    const zdroj = rozpoznatZdrojNavstevyNaKole(window.location.search);
    if (zdroj) {
      den.zdroje = { [zdroj.zdroj]: 1 };
      if (zdroj.zdroj === "qr" && zdroj.qrDesktop) den.qrDesktop = 1;
    }
  } catch {
    /* Bez ikony nebo zdroje se přírůstek stejně odešle. */
  }
  return den;
}

async function odeslatDoOkna(telo: string): Promise<PotvrzeniZapisu> {
  const odpoved = await fetch(CESTA_NAVSTEVY_NA_KOLE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: telo,
    credentials: "same-origin",
    keepalive: true,
  });
  return { ok: odpoved.ok };
}

let radaOdeslani: Promise<void> = Promise.resolve();

function naplanovatOdeslani(uloziste: UlozisteSpolecneNavstevy | null): void {
  radaOdeslani = radaOdeslani
    .then(() => odeslatCekajiciSpolecne(uloziste, odeslatDoOkna))
    .catch(() => undefined);
}

function panelProhlizece(): UlozisteSpolecneNavstevy | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function trvaleProhlizece(): UlozisteSpolecneNavstevy | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Pro veřejné okno. Stav se uloží hned. Odeslání je ve výchozím stavu vypnuté,
 * aby produkční město požadavek nezakládalo. Čekající doklad odchází až potom
 * a jeho zápis se nečeká.
 */
export function zaznamenatSpolecnouCastVOkne(
  cast: CastSpolecneNavstevy,
  ted: number,
  odesilat = false,
): RozhodnutiSpolecneNavstevy | null {
  try {
    const rozhodnuti = zaznamenatSpolecnouCast(
      cast,
      ted,
      precistDosavadniNavstevu(trvaleProhlizece()),
      panelProhlizece(),
    );
    if (!odesilat) return rozhodnuti;
    const den = denKOdeslani(rozhodnuti);
    const uloziste = panelProhlizece();
    if (den) pridatCekajiciSpolecne(uloziste, den);
    naplanovatOdeslani(uloziste);
    return rozhodnuti;
  } catch {
    /* Společný stav nesmí zastavit měření ani stránku. */
    return null;
  }
}

export function oznacitOdchodSpolecneVOkne(ted: number): void {
  try {
    oznacitOdchodSpolecneVPanelu(ted, panelProhlizece());
  } catch {
    /* Společný odchod nesmí zastavit měření ani stránku. */
  }
}
