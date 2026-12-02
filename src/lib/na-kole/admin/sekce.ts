/** Navigace administrace Na kole. Nemění sekce městské BRÁNY. */

export const NA_KOLE_ADMIN_NADPIS = "administrace brány · na kole";
export const NA_KOLE_ADMIN_CESTA = "/na-kole/admin";

export type NaKoleAdminHlavniCast = "sprava" | "analytika";

export type NaKoleAdminSpravaSekce =
  | "pozornost"
  | "mista"
  | "vyber"
  | "upozorneni"
  | "zaloha"
  | "facebook";

export const NA_KOLE_ADMIN_HLAVNI_CASTI = [
  { id: "sprava", label: "Správa", segment: "sprava/mista" },
  { id: "analytika", label: "Analytika", segment: "analytika" },
] as const satisfies ReadonlyArray<{
  id: NaKoleAdminHlavniCast;
  label: string;
  segment: string;
}>;

/**
 * Pořadí je definitivní. Než bude hotová Pozornost,
 * vstupní stránka správy vede do Míst.
 */
export const NA_KOLE_ADMIN_SPRAVA_SEKCE = [
  { id: "pozornost", label: "Pozornost", segment: "sprava/pozornost" },
  { id: "mista", label: "Místa", segment: "sprava/mista" },
  { id: "vyber", label: "Výběr", segment: "sprava/vyber" },
  { id: "upozorneni", label: "Upozornění", segment: "sprava/upozorneni" },
  { id: "zaloha", label: "Záloha", segment: "sprava/zaloha" },
  { id: "facebook", label: "Facebook", segment: "sprava/facebook" },
] as const satisfies ReadonlyArray<{
  id: NaKoleAdminSpravaSekce;
  label: string;
  segment: string;
}>;

export function naKoleAdminCesta(segment: string): string {
  return `${NA_KOLE_ADMIN_CESTA}/${segment}`;
}
