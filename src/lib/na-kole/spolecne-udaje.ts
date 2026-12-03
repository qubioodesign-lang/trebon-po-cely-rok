/**
 * Zobrazení společných údajů kulturní BRÁNY v NA KOLE.
 * Čtení zůstává u kulturních funkcí. Tady se jen rozhoduje, co smí stránka ukázat.
 * Izolované Preview počet srdcí neukáže: chybějící soubor by vypadal jako základ 1 247.
 */

export function formatovatPocetSrdciNaKole(pocet: number): string {
  return String(pocet).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
}

export function textPoctuSrdciNaKole(
  nacteni: { stav: "ok"; pocet: number } | { stav: "chyba" },
  izolovanePreview: boolean,
): string | null {
  if (izolovanePreview || nacteni.stav !== "ok") return null;
  if (!Number.isSafeInteger(nacteni.pocet) || nacteni.pocet < 0) return null;
  return formatovatPocetSrdciNaKole(nacteni.pocet);
}

/** Prázdný nebo nedostupný popis se nevykreslí. Text se nezkracuje. */
export function textProlnutiNaKole(popis: string | null | undefined): string | null {
  if (typeof popis !== "string" || popis.trim() === "") return null;
  return popis;
}
