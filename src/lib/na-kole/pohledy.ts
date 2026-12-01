import { formatDenDatum, pridatDny, type BranaDatum } from "@/lib/brana/cas";
import {
  NA_KOLE_UKAZKOVA_MISTA,
  type NaKoleMisto,
  type NaKoleProvozniUdaj,
} from "./ukazkova-data";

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
  radky: string[];
};

const ZKRATKY_OD_PONDELI = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"] as const;

export function parseNaKoleVzhled(
  hodnota: string | string[] | undefined,
): NaKoleVzhled | null {
  const text = Array.isArray(hodnota) ? hodnota[0] : hodnota;
  if (text === "den" || text === "noc") {
    return text;
  }
  return null;
}

export function naKoleHref(cesta: string, vzhled: NaKoleVzhled | null): string {
  if (!vzhled) {
    return cesta;
  }
  return `${cesta}?vzhled=${vzhled}`;
}

/** 0 = pondělí … 6 = neděle. Stejný kalendářní výpočet jako formát data BRÁNY. */
export function indexDneOdPondeli(datum: BranaDatum): number {
  const den = new Date(
    Date.UTC(datum.rok, datum.mesic - 1, datum.den, 12),
  ).getUTCDay();
  return (den + 6) % 7;
}

export function textProvoznihoUdaje(udaj: NaKoleProvozniUdaj): string {
  if (udaj.stav === "otevreno") {
    return udaj.intervaly.map((interval) => `${interval.od}–${interval.do}`).join(", ");
  }
  if (udaj.stav === "od") {
    return `Od ${udaj.od}`;
  }
  if (udaj.stav === "zavreno") {
    return "Zavřeno";
  }
  return "Nezjištěno";
}

export function jePotvrzeneOtevreni(udaj: NaKoleProvozniUdaj): boolean {
  if (udaj.stav === "od") {
    return true;
  }
  return udaj.stav === "otevreno" && udaj.intervaly.length > 0;
}

function poradiData(datum: BranaDatum): number {
  return datum.rok * 10_000 + datum.mesic * 100 + datum.den;
}

function jeVRozsahu(datum: BranaDatum, od: BranaDatum, konec: BranaDatum): boolean {
  const poradi = poradiData(datum);
  return poradi >= poradiData(od) && poradi <= poradiData(konec);
}

/** Pravidelný týden, pokud datum nepokrývá výjimka. Pozdější výjimka má přednost. */
export function provozVDen(misto: NaKoleMisto, datum: BranaDatum): NaKoleProvozniUdaj {
  const vyjimky = misto.vyjimky ?? [];
  for (let index = vyjimky.length - 1; index >= 0; index -= 1) {
    const vyjimka = vyjimky[index];
    if (jeVRozsahu(datum, vyjimka.od, vyjimka.do)) {
      return vyjimka.udaj;
    }
  }
  return misto.tyden[indexDneOdPondeli(datum)];
}

/** Sobota právě probíhajícího kalendářního týdne. V neděli je to včerejšek. */
function vikendniSobota(datum: BranaDatum): BranaDatum {
  return pridatDny(datum, 5 - indexDneOdPondeli(datum));
}

type SkupinaDnu = {
  od: number;
  doz: number;
  text: string;
};

function skupinyStejnehoProvozu(
  radky: readonly NaKoleProvozniUdaj[],
): SkupinaDnu[] {
  const skupiny: SkupinaDnu[] = [];

  radky.forEach((udaj, index) => {
    const text = textProvoznihoUdaje(udaj);
    const posledni = skupiny[skupiny.length - 1];
    if (posledni && posledni.text === text && posledni.doz === index - 1) {
      posledni.doz = index;
      return;
    }
    skupiny.push({ od: index, doz: index, text });
  });

  return skupiny;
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
    return `${od.den}.–${konec.den}. ${od.mesic}.`;
  }
  return `${formatDatum(od)} – ${formatDatum(konec)}`;
}

/** Sedm kalendářních dnů včetně dneška. */
function obdobiTyden(dnes: BranaDatum): BranaDatum[] {
  return Array.from({ length: 7 }, (_, index) => pridatDny(dnes, index));
}

export function textOrientacnihoObdobi(
  pohled: NaKolePohled,
  dnes: BranaDatum,
): string {
  if (pohled === "dnes") {
    return formatDenDatum(dnes);
  }
  if (pohled === "zitra") {
    return formatDenDatum(pridatDny(dnes, 1));
  }
  if (pohled === "vikend") {
    const sobota = vikendniSobota(dnes);
    return formatRozsahDat(sobota, pridatDny(sobota, 1));
  }
  const dny = obdobiTyden(dnes);
  return formatRozsahDat(dny[0], dny[6]);
}

function radkyTydne(misto: NaKoleMisto, dnes: BranaDatum): string[] {
  const podlePondeli = obdobiTyden(dnes)
    .map((datum) => ({
      index: indexDneOdPondeli(datum),
      udaj: provozVDen(misto, datum),
    }))
    .sort((a, b) => a.index - b.index);
  const skupiny = skupinyStejnehoProvozu(podlePondeli.map((den) => den.udaj));

  if (skupiny.length === 1 && skupiny[0].od === 0 && skupiny[0].doz === 6) {
    return [`Denně ${skupiny[0].text}`];
  }

  return skupiny.map((skupina) => {
    const od = ZKRATKY_OD_PONDELI[skupina.od];
    const konec = ZKRATKY_OD_PONDELI[skupina.doz];
    const nazev = skupina.od === skupina.doz ? od : `${od}–${konec}`;
    return `${nazev} ${skupina.text}`;
  });
}

export function radkyProvozu(
  misto: NaKoleMisto,
  pohled: NaKolePohled,
  dnes: BranaDatum,
): string[] {
  if (pohled === "dnes") {
    return [textProvoznihoUdaje(provozVDen(misto, dnes))];
  }

  if (pohled === "zitra") {
    return [textProvoznihoUdaje(provozVDen(misto, pridatDny(dnes, 1)))];
  }

  if (pohled === "vikend") {
    const sobota = vikendniSobota(dnes);
    const nedele = pridatDny(sobota, 1);
    const skupiny = skupinyStejnehoProvozu([
      provozVDen(misto, sobota),
      provozVDen(misto, nedele),
    ]);
    return skupiny.map((skupina) => {
      const dny = skupina.od === skupina.doz ? (skupina.od === 0 ? "So" : "Ne") : "So–Ne";
      return `${dny} ${skupina.text}`;
    });
  }

  return radkyTydne(misto, dnes);
}

export function pocetOtevrenychZastavek(
  mista: readonly NaKoleMisto[],
  dnes: BranaDatum,
): number {
  return mista.filter((misto) => jePotvrzeneOtevreni(provozVDen(misto, dnes))).length;
}

function srovnatVypis(
  mista: readonly NaKoleMisto[],
  pohled: NaKolePohled,
  dnes: BranaDatum,
): NaKoleVypisMista[] {
  return mista.map((misto) => ({
    id: misto.id,
    nazev: misto.nazev,
    lokalita: misto.lokalita,
    radky: radkyProvozu(misto, pohled, dnes),
  }));
}

export function seraditMista(mista: readonly NaKoleMisto[]): {
  vyber: NaKoleMisto[];
  ostatni: NaKoleMisto[];
} {
  const vyber = mista
    .filter((misto) => misto.poradiVyberu !== null)
    .sort((a, b) => (a.poradiVyberu ?? 0) - (b.poradiVyberu ?? 0));
  const ostatni = mista
    .filter((misto) => misto.poradiVyberu === null)
    .sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
  return { vyber, ostatni };
}

export type NaKoleVetaDnes = {
  pred: string;
  pocet: number;
  po: string;
};

export function vetaOtevrenychZastavek(pocet: number): NaKoleVetaDnes {
  const slovo =
    pocet === 1 ? "zastávka" : pocet >= 2 && pocet <= 4 ? "zastávky" : "zastávek";
  return {
    pred: "Dnes otevřeno\u00A0",
    pocet,
    po: ` ${slovo}`,
  };
}

export function sestavitNaKolePohled(pohled: NaKolePohled, dnes: BranaDatum): {
  vyber: NaKoleVypisMista[];
  ostatni: NaKoleVypisMista[];
  vetaDnes: NaKoleVetaDnes | null;
} {
  const mista = NA_KOLE_UKAZKOVA_MISTA;
  const { vyber, ostatni } = seraditMista(mista);
  const otevreno = pocetOtevrenychZastavek(mista, dnes);

  return {
    vyber: srovnatVypis(vyber, pohled, dnes),
    ostatni: srovnatVypis(ostatni, pohled, dnes),
    vetaDnes: pohled === "dnes" ? vetaOtevrenychZastavek(otevreno) : null,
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
