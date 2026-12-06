import type { OblastAnalytiky, ZarizeniAnalytiky } from "./typy";
import { jeDokladNavstevy, sestavitPrirustek, type PrirustekDne } from "./validace";

export const MAX_TELA_NAVSTEVY_BAJTU = 1024;

export function teloPresahujeLimit(text: string): boolean {
  return text.length > MAX_TELA_NAVSTEVY_BAJTU;
}

export type TeloNavstevy = {
  typ: "navsteva";
  spusteni: "ikona" | "prohlizec";
  navstevnik?: "novy" | "vracejici";
  doklad: string;
};

/**
 * Přijme jen návštěvu. Zařízení, polohu ani User-Agent z těla nebere.
 * Čas určí server, ne odesílatel.
 */
export function cistTeloNavstevy(raw: unknown): TeloNavstevy | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  const klice = Object.keys(zdroj);
  const povolene = ["typ", "spusteni", "navstevnik", "doklad"];
  if (!klice.includes("typ") || !klice.includes("spusteni") || !klice.includes("doklad")) return null;
  if (klice.some((klic) => !povolene.includes(klic))) return null;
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
  });
}
