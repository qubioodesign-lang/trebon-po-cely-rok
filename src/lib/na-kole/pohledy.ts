import { formatDenDatum, type BranaDatum } from "@/lib/brana/cas";
import { textVerejnehoMista, type NaKoleRazeni } from "@/lib/na-kole/razeni";
import type { NaKoleVerejneMisto } from "@/lib/na-kole/model/verejny-pohled";
import {
  dataPohledu,
  pocetDnesOtevreno,
  radkyPohledu,
  seraditVerejnaMista,
  type NaKoleCasovyPohled,
} from "@/lib/na-kole/vyhodnoceni";

export const NA_KOLE_POHLEDY = [
  { id: "dnes", label: "Dnes", cesta: "/na-kole" },
  { id: "zitra", label: "Zítra", cesta: "/na-kole/zitra" },
  { id: "vikend", label: "Víkend", cesta: "/na-kole/vikend" },
  { id: "tyden", label: "Týden", cesta: "/na-kole/tyden" },
] as const;

export type NaKolePohled = (typeof NA_KOLE_POHLEDY)[number]["id"];

export type NaKoleVzhled = "den" | "noc";

export type NaKoleVypisMista = {
  id: string;
  nazev: string;
  lokalita: string | null;
  odkazMapy: string | null;
  radky: string[];
};

export type NaKoleVetaDnes = {
  pred: string;
  pocet: number;
  po: string;
};

export function parseNaKoleVzhled(
  hodnota: string | string[] | undefined,
): NaKoleVzhled | null {
  const text = Array.isArray(hodnota) ? hodnota[0] : hodnota;
  if (text === "den" || text === "noc") return text;
  return null;
}

export function naKoleHref(cesta: string, vzhled: NaKoleVzhled | null): string {
  if (!vzhled) return cesta;
  return `${cesta}?vzhled=${vzhled}`;
}

function formatDatum(datum: BranaDatum): string {
  return `${datum.den}. ${datum.mesic}.`;
}

/** Rozsah dat. Ve stejném měsíci „1.–7. 12.“, přes přelom „30. 11. – 6. 12.“ */
function formatRozsahDat(od: BranaDatum, konec: BranaDatum): string {
  if (od.rok === konec.rok && od.mesic === konec.mesic && od.den === konec.den) {
    return formatDenDatum(od);
  }
  if (od.rok === konec.rok && od.mesic === konec.mesic) {
    return `${od.den}.\u2013${konec.den}. ${od.mesic}.`;
  }
  return `${formatDatum(od)} \u2013 ${formatDatum(konec)}`;
}

export function textOrientacnihoObdobi(pohled: NaKolePohled, dnes: BranaDatum): string {
  const dny = dataPohledu(pohled, dnes);
  const prvni = dny[0] ?? dnes;
  const posledni = dny[dny.length - 1] ?? prvni;
  if (dny.length === 1) return formatDenDatum(prvni);
  return formatRozsahDat(prvni, posledni);
}

export function vetaOtevrenychZastavek(pocet: number): NaKoleVetaDnes {
  const slovo =
    pocet === 1 ? "zastávka" : pocet >= 2 && pocet <= 4 ? "zastávky" : "zastávek";
  return {
    pred: "Dnes otevřeno\u00A0",
    pocet,
    po: ` ${slovo}`,
  };
}

function radekMista(
  misto: NaKoleVerejneMisto,
  pohled: NaKoleCasovyPohled,
  dnes: BranaDatum,
  lokality?: ReadonlyMap<string, string | null>,
): NaKoleVypisMista {
  return {
    id: misto.id,
    nazev: misto.nazev,
    lokalita: textVerejnehoMista(lokality?.get(misto.id)),
    odkazMapy: misto.odkazMapy,
    radky: radkyPohledu(misto, pohled, dnes),
  };
}

export type ZobrazeniPlovoucihoPredelu = {
  vyber: boolean;
  predel: boolean;
  ostatni: boolean;
};

/**
 * Předěl jen mezi dvěma neprázdnými veřejnými částmi.
 * Prázdný seznam se nevykreslí. Skryté místo se sem už nedostane.
 */
export function zobrazeniPlovoucihoPredelu(
  vyber: number,
  ostatni: number,
): ZobrazeniPlovoucihoPredelu {
  const maVyber = vyber > 0;
  const maOstatni = ostatni > 0;
  return {
    vyber: maVyber,
    predel: maVyber && maOstatni,
    ostatni: maOstatni,
  };
}

export function sestavitNaKolePohled(
  mista: readonly NaKoleVerejneMisto[],
  pohled: NaKolePohled,
  dnes: BranaDatum,
  razeni: NaKoleRazeni = "nazev",
  lokality?: ReadonlyMap<string, string | null>,
): {
  vyber: NaKoleVypisMista[];
  ostatni: NaKoleVypisMista[];
  vetaDnes: NaKoleVetaDnes | null;
} {
  const serazena = seraditVerejnaMista(mista, razeni, lokality);
  return {
    vyber: serazena.vyber.map((misto) => radekMista(misto, pohled, dnes, lokality)),
    ostatni: serazena.ostatni.map((misto) => radekMista(misto, pohled, dnes, lokality)),
    vetaDnes: pohled === "dnes" ? vetaOtevrenychZastavek(pocetDnesOtevreno(mista, dnes)) : null,
  };
}

export function sousedniNaKolePohled(
  pohled: NaKolePohled,
  smer: "predchozi" | "nasledujici",
): (typeof NA_KOLE_POHLEDY)[number] | null {
  const index = NA_KOLE_POHLEDY.findIndex((polozka) => polozka.id === pohled);
  const posun = smer === "nasledujici" ? 1 : -1;
  return NA_KOLE_POHLEDY[index + posun] ?? null;
}
