/** Maximální délka vzkazu BRÁNY */
export const BRANA_MAX_DELKA_VZKAZU = 200;

/** Prefix jednotlivých vzkazů ve Vercel Blob – odděleně od Třeboně po celý rok */
export const BRANA_VZKAZ_BLOB_PREFIX = "data/brana-vzkazy/";

/** Produkce zůstává veřejná. Jen izolovaný testovací běh NA KOLE ukládá anonymní vzkaz soukromě. */
export function pristupAnonymnihoVzkazu(testovaciBeh: boolean): "public" | "private" {
  return testovaciBeh ? "private" : "public";
}
