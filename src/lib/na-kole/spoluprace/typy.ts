/**
 * Soukromý dokument spolupráce NA KOLE.
 * Není to dokument zastávek, záloha zastávek ani Učení.
 * Prohlížeč ho nečte. Server podle něj jen ověří odkaz.
 */

export const SPOLUPRACE_VERZE = 1;

/** Jiný soubor než dokument míst, historie a záchranné zálohy. */
export const SPOLUPRACE_CESTA = "na-kole/spoluprace.json";

export const SPOLUPRACE_MEZE = {
  mist: 500,
  telefon: 40,
  poznamka: 2000,
  odkazu: 200,
} as const;

/**
 * Odkaz patří ke generaci života zastávky.
 * Platný je jen tehdy, když jeho generace je pořád ta aktuální a stav je platný.
 * Zneplatněný odkaz se nevrací mezi platné.
 */
export type SpolupraceOdkaz = {
  identifikator: string;
  generace: string;
  stav: "platny" | "neplatny";
  vytvoreno: string;
  zruseno: string | null;
};

export type SpolupraceZaznam = {
  mistoId: string;
  generace: string;
  telefon: string | null;
  poznamka: string | null;
  overeniKontaktu: string | null;
  /**
   * Čas poslední skutečné změny kontaktu, včetně úmyslného vymazání.
   * Chybí u starších záznamů. Ty se při obnově nepovažují za novější.
   */
  kontaktyUlozeny?: string;
  odkazy: SpolupraceOdkaz[];
};

export type SpolupraceDokument = {
  verze: typeof SPOLUPRACE_VERZE;
  zaznamy: SpolupraceZaznam[];
};

export function prazdnaSpoluprace(): SpolupraceDokument {
  return { verze: SPOLUPRACE_VERZE, zaznamy: [] };
}
