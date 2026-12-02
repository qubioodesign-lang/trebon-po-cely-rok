/** Navigace administrace Na kole. Nemění sekce městské BRÁNY. */

export type NaKoleAdminHlavniCast = "sprava" | "analytika";

export type NaKoleAdminSpravaSekce = "zastavky" | "provoz";

export const NA_KOLE_ADMIN_CESTA = "/na-kole/admin";

export const NA_KOLE_ADMIN_HLAVNI_CASTI = [
  { id: "sprava", label: "Správa", segment: "sprava/zastavky" },
  { id: "analytika", label: "Analytika", segment: "analytika" },
] as const satisfies ReadonlyArray<{
  id: NaKoleAdminHlavniCast;
  label: string;
  segment: string;
}>;

export const NA_KOLE_ADMIN_SPRAVA_SEKCE = [
  { id: "zastavky", label: "Zastávky", segment: "sprava/zastavky" },
  { id: "provoz", label: "Provoz", segment: "sprava/provoz" },
] as const satisfies ReadonlyArray<{
  id: NaKoleAdminSpravaSekce;
  label: string;
  segment: string;
}>;

export function naKoleAdminCesta(segment: string): string {
  return `${NA_KOLE_ADMIN_CESTA}/${segment}`;
}
