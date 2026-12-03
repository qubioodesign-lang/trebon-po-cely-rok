/** Návrat z Vzkazu BRÁNĚ jen na čtyři veřejné pohledy NA KOLE. */
const NAVRATY_NA_KOLE = ["/na-kole", "/na-kole/zitra", "/na-kole/vikend", "/na-kole/tyden"] as const;

export function navratVzkazuNaKole(hodnota: string | null | undefined): string | null {
  if (typeof hodnota !== "string") return null;
  return (NAVRATY_NA_KOLE as readonly string[]).includes(hodnota) ? hodnota : null;
}

export function hrefVzkazuNaKole(vzkazCesta: string, pohledCesta: string): string {
  const navrat = navratVzkazuNaKole(pohledCesta);
  if (!navrat) return vzkazCesta;
  const spojka = vzkazCesta.includes("?") ? "&" : "?";
  return `${vzkazCesta}${spojka}navrat=${encodeURIComponent(navrat)}`;
}
