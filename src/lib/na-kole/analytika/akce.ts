import { jeBranaAnalytikaVyloucena } from "@/lib/brana/analytika/vylouceni-zarizeni";
import { novyDokladAnalytiky, odeslatTeloAnalytiky } from "./odeslani";
import type { UlozisteNavstevy } from "./navsteva";

/** Čekající kliknutí. Doklad brání dvojímu započtení téhož odeslání. */
export const KLIC_AKCI_NA_KOLE = "na_kole_analytika_akce";

export const AKCE_NA_KOLE = [
  "spendlik",
  "nakouknout",
  "sdileni",
  "plochaZobrazeni",
  "plochaKlik",
  "plochaZavreni",
] as const;

export type AkceNaKole = (typeof AKCE_NA_KOLE)[number];

export type CekajiciAkce = {
  typ: AkceNaKole;
  doklad: string;
};

const MAX_CEKAJICICH_AKCI = 8;

/**
 * Veřejné NA KOLE tyto ovladače ještě nemá.
 * Měření je připravené a nezakládá náhradní tlačítko.
 */
export const ZBYVAJICI_INTEGRACE_NA_KOLE = [
  "Nakouknout do Třeboně je odstavec bez odkazu. Až bude odkazem na Třeboň po celý rok, kliknutí zavolá zaznamenatAkciNaKole(\"nakouknout\") a cíl odkazu zůstane.",
  "Veřejné NA KOLE nemá tlačítko Sdílet. Až vznikne, stisk zavolá zaznamenatAkciNaKole(\"sdileni\"). Sdílená adresa teprve pak ponese ?z=sdileni.",
  "Příchod ze sdílení, QR, desktopového QR a trebondnes.cz se čte ze stejných značek adresy jako kulturní BRÁNA. Žádné tlačítko NA KOLE je do adresy zatím nevkládá.",
  "Jiný rozpoznaný zdroj nemá vlastní značku adresy. Neznámá značka zůstává nerozpoznaná.",
] as const;

function jeAkce(hodnota: unknown): hodnota is AkceNaKole {
  return typeof hodnota === "string" && (AKCE_NA_KOLE as readonly string[]).includes(hodnota);
}

export function cistFrontuAkci(raw: string | null): CekajiciAkce[] {
  if (!raw) return [];
  try {
    const zdroj = JSON.parse(raw) as unknown;
    if (!Array.isArray(zdroj)) return [];
    const fronta: CekajiciAkce[] = [];
    for (const polozka of zdroj) {
      if (!polozka || typeof polozka !== "object" || Array.isArray(polozka)) return [];
      const zaznam = polozka as Record<string, unknown>;
      if (!jeAkce(zaznam.typ) || typeof zaznam.doklad !== "string" || !/^[a-f0-9]{16}$/.test(zaznam.doklad)) {
        return [];
      }
      fronta.push({ typ: zaznam.typ, doklad: zaznam.doklad });
    }
    return fronta.slice(-MAX_CEKAJICICH_AKCI);
  } catch {
    return [];
  }
}

export function pridatAkci(fronta: readonly CekajiciAkce[], akce: CekajiciAkce): CekajiciAkce[] {
  if (fronta.some((polozka) => polozka.doklad === akce.doklad)) return [...fronta];
  return [...fronta, akce].slice(-MAX_CEKAJICICH_AKCI);
}

export function odeberAkci(fronta: readonly CekajiciAkce[], doklad: string): CekajiciAkce[] {
  return fronta.filter((polozka) => polozka.doklad !== doklad);
}

function panel(): UlozisteNavstevy | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function nacistFrontu(uloziste: UlozisteNavstevy | null): CekajiciAkce[] {
  if (!uloziste) return [];
  try {
    return cistFrontuAkci(uloziste.getItem(KLIC_AKCI_NA_KOLE));
  } catch {
    return [];
  }
}

function ulozitFrontu(uloziste: UlozisteNavstevy | null, fronta: readonly CekajiciAkce[]): void {
  if (!uloziste) return;
  try {
    if (fronta.length === 0) uloziste.removeItem(KLIC_AKCI_NA_KOLE);
    else uloziste.setItem(KLIC_AKCI_NA_KOLE, JSON.stringify(fronta));
  } catch {
    /* Úložiště nesmí shodit stránku. */
  }
}

async function odeslatJednu(akce: CekajiciAkce): Promise<"prijato" | "neautorizovano" | "selhalo"> {
  return odeslatTeloAnalytiky(JSON.stringify({ typ: akce.typ, doklad: akce.doklad }));
}

/** Odešle čekající akce. Vyloučené zařízení se ani nezkusí zapsat. */
export async function odeslatCekajiciAkce(): Promise<void> {
  try {
    if (jeBranaAnalytikaVyloucena()) return;
  } catch {
    return;
  }
  const uloziste = panel();
  let fronta = nacistFrontu(uloziste);
  for (const akce of [...fronta]) {
    const vysledek = await odeslatJednu(akce);
    if (vysledek === "neautorizovano") return;
    fronta = odeberAkci(fronta, akce.doklad);
    ulozitFrontu(uloziste, fronta);
  }
}

/**
 * Jedno skutečné kliknutí. Špendlík je zapojený.
 * Nakouknout a Sdílet se zavolají, až budou mít svůj ovladač.
 */
export async function zaznamenatAkciNaKole(typ: AkceNaKole): Promise<void> {
  try {
    if (jeBranaAnalytikaVyloucena()) return;
  } catch {
    return;
  }
  const doklad = novyDokladAnalytiky();
  if (!doklad) return;
  const uloziste = panel();
  const fronta = pridatAkci(nacistFrontu(uloziste), { typ, doklad });
  ulozitFrontu(uloziste, fronta);
  await odeslatCekajiciAkce();
}
