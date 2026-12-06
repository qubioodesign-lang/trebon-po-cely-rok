import { okamzikVPraze } from "@/lib/brana/cas";
import { SKLUZ_PRIRAZENI_MS } from "./typy";

const ROK_OD = 2000;
const ROK_DO = 2100;

export type PrirazeniUdalosti =
  | { ok: true; den: string; mesic: string; opozdene: boolean }
  | { ok: false; duvod: "neplatny-okamzik" | "budoucnost" };

export function textMesice(rok: number, mesic: number): string {
  return `${String(rok).padStart(4, "0")}-${String(mesic).padStart(2, "0")}`;
}

export function textDne(rok: number, mesic: number, den: number): string {
  return `${textMesice(rok, mesic)}-${String(den).padStart(2, "0")}`;
}

export function jeKalendarniMesic(hodnota: string): boolean {
  const shoda = /^(\d{4})-(\d{2})$/.exec(hodnota);
  if (!shoda) return false;
  const rok = Number(shoda[1]);
  const mesic = Number(shoda[2]);
  return rok >= ROK_OD && rok <= ROK_DO && mesic >= 1 && mesic <= 12;
}

export function jeKalendarniDen(hodnota: string): boolean {
  const shoda = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hodnota);
  if (!shoda) return false;
  const rok = Number(shoda[1]);
  const mesic = Number(shoda[2]);
  const den = Number(shoda[3]);
  if (rok < ROK_OD || rok > ROK_DO) return false;
  const kontrola = new Date(Date.UTC(rok, mesic - 1, den));
  return (
    kontrola.getUTCFullYear() === rok &&
    kontrola.getUTCMonth() === mesic - 1 &&
    kontrola.getUTCDate() === den
  );
}

export function mesicDne(den: string): string | null {
  if (!jeKalendarniDen(den)) return null;
  return den.slice(0, 7);
}

export function cestaMesice(mesic: string): string | null {
  if (!jeKalendarniMesic(mesic)) return null;
  return `na-kole/analytika/${mesic}.json`;
}

export function mesicZCesty(pathname: string): string | null {
  const orez = pathname.trim();
  if (orez === "") return null;
  let cesta = orez;
  if (orez.includes("://")) {
    try {
      cesta = decodeURIComponent(new URL(orez).pathname);
    } catch {
      return null;
    }
  }
  cesta = cesta.replace(/^\/+/, "");
  const shoda = /^na-kole\/analytika\/(\d{4}-\d{2})\.json$/.exec(cesta);
  if (!shoda || !shoda[1] || !jeKalendarniMesic(shoda[1])) return null;
  return shoda[1];
}

export function mesiceZNazvu(cesty: readonly string[]): string[] {
  const mnozina = new Set<string>();
  for (const cesta of cesty) {
    const mesic = mesicZCesty(cesta);
    if (mesic) mnozina.add(mesic);
  }
  return [...mnozina].sort();
}

export function dalsiMesic(mesic: string): string | null {
  if (!jeKalendarniMesic(mesic)) return null;
  const rok = Number(mesic.slice(0, 4));
  const cislo = Number(mesic.slice(5, 7));
  if (cislo === 12) return textMesice(rok + 1, 1);
  return textMesice(rok, cislo + 1);
}

/** Včetně obou krajů. Delší rozsah než padesát let se odmítne, data se nemažou. */
export function rozsahMesicu(od: string, doMesice: string): string[] | null {
  if (!jeKalendarniMesic(od) || !jeKalendarniMesic(doMesice) || od > doMesice) return null;
  const vysledek: string[] = [];
  let aktualni = od;
  for (let krok = 0; krok < 600; krok += 1) {
    vysledek.push(aktualni);
    if (aktualni === doMesice) return vysledek;
    const dalsi = dalsiMesic(aktualni);
    if (!dalsi) return null;
    aktualni = dalsi;
  }
  return null;
}

/**
 * Přiřadí událost podle okamžiku, kdy nastala, ne podle doručení.
 * Pražský den po dnešku projde jen uvnitř dvouminutového skluzu.
 */
export function priraditOkamzik(okamzik: Date, ted: Date): PrirazeniUdalosti {
  if (!(okamzik instanceof Date) || Number.isNaN(okamzik.getTime())) {
    return { ok: false, duvod: "neplatny-okamzik" };
  }
  if (!(ted instanceof Date) || Number.isNaN(ted.getTime())) {
    return { ok: false, duvod: "neplatny-okamzik" };
  }

  const udalost = okamzikVPraze(okamzik);
  const prijem = okamzikVPraze(ted);
  if (
    udalost.rok < 2000 ||
    udalost.rok > 2100 ||
    prijem.rok < 2000 ||
    prijem.rok > 2100
  ) {
    return { ok: false, duvod: "neplatny-okamzik" };
  }

  const den = textDne(udalost.rok, udalost.mesic, udalost.den);
  const dnes = textDne(prijem.rok, prijem.mesic, prijem.den);
  if (!jeKalendarniDen(den) || !jeKalendarniDen(dnes)) {
    return { ok: false, duvod: "neplatny-okamzik" };
  }

  if (den > dnes && okamzik.getTime() > ted.getTime() + SKLUZ_PRIRAZENI_MS) {
    return { ok: false, duvod: "budoucnost" };
  }

  return {
    ok: true,
    den,
    mesic: den.slice(0, 7),
    opozdene: den < dnes,
  };
}
