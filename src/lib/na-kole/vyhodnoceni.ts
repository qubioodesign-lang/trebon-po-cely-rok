import type { BranaDatum } from "@/lib/brana/cas";
import { pridatDny } from "@/lib/brana/cas";
import {
  NA_KOLE_DNY,
  verejnyPohledNaKole,
  type NaKoleBeznyProvoz,
  type NaKoleDokument,
  type NaKoleSezona,
  type NaKoleStavDne,
  type NaKoleVyjimka,
} from "@/lib/na-kole/model";
import type { NaKoleVerejneMisto } from "@/lib/na-kole/model/verejny-pohled";
import type { NaKoleRazeni } from "@/lib/na-kole/razeni";

/**
 * Jedno vyhodnocení provozu pro administraci i veřejné NA KOLE.
 * Nečte kontrolní termíny. Konec platnosti není zavření.
 * Přesah přes půlnoc patří ke dni začátku a na dalším dni se nepíše.
 */

export const NA_KOLE_CASOVE_POHLEDY = ["dnes", "zitra", "vikend", "tyden"] as const;

export type NaKoleCasovyPohled = (typeof NA_KOLE_CASOVE_POHLEDY)[number];

export type NaKoleRozvrh = {
  verejne?: boolean;
  bezny: NaKoleBeznyProvoz;
  sezony: readonly NaKoleSezona[];
  vyjimky: readonly NaKoleVyjimka[];
};

const ZKRATKY = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"] as const;
const POMLCKA = "\u2013";

export const NA_KOLE_HLASKA_VEREJNY_NEPLATNY =
  "Uložený dokument je neplatný. Seznam míst se nezobrazil.";
export const NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY =
  "Úložiště je nedostupné. Seznam míst se nezobrazil.";

export type VysledekVerejnehoCteni =
  | { stav: "mista"; mista: readonly NaKoleVerejneMisto[] }
  | { stav: "chyba"; hlaska: string };

export function isoZDatumu(datum: BranaDatum): string {
  const mesic = String(datum.mesic).padStart(2, "0");
  const den = String(datum.den).padStart(2, "0");
  return `${datum.rok}-${mesic}-${den}`;
}

/** 0 = pondělí … 6 = neděle, podle kalendářního data. */
export function indexDneOdPondeli(datum: BranaDatum): number {
  const den = new Date(Date.UTC(datum.rok, datum.mesic - 1, datum.den, 12)).getUTCDay();
  return (den + 6) % 7;
}

function jeVRozsahu(iso: string, od: string, konec: string): boolean {
  return iso >= od && iso <= konec;
}

/** Výjimka, sezona, platný běžný provoz, jinak Nezjištěno. Oba kraje platí. */
export function stavDne(misto: NaKoleRozvrh, datum: BranaDatum): NaKoleStavDne {
  const iso = isoZDatumu(datum);
  for (const vyjimka of misto.vyjimky) {
    if (jeVRozsahu(iso, vyjimka.od, vyjimka.do)) return vyjimka.udaj;
  }
  for (const sezona of misto.sezony) {
    if (jeVRozsahu(iso, sezona.od, sezona.do)) {
      return sezona.tyden[NA_KOLE_DNY[indexDneOdPondeli(datum)]];
    }
  }
  const platnost = misto.bezny.platnost;
  if (platnost.typ === "omezena" && !jeVRozsahu(iso, platnost.od, platnost.do)) {
    return { stav: "nezjisteno" };
  }
  return misto.bezny.tyden[NA_KOLE_DNY[indexDneOdPondeli(datum)]];
}

function minuty(cas: string): number {
  const [hodina, minuta] = cas.split(":");
  return Number(hodina) * 60 + Number(minuta);
}

/**
 * Celá hodina bez :00. Minuty jen když nejsou nulové.
 * Úvodní nula u hodiny odpadá. Konec po půlnoci si ji nechá: 18–02.
 */
export function textHodiny(cas: string, dvoumistnaHodina = false): string {
  const [hodina, minuta] = cas.split(":");
  const cislo = dvoumistnaHodina ? hodina : String(Number(hodina));
  if (minuta === "00") return cislo;
  return `${cislo}:${minuta}`;
}

function textIntervalu(interval: { od: string; do: string }): string {
  const konecPoPulnoci = minuty(interval.do) < minuty(interval.od);
  return `${textHodiny(interval.od)}${POMLCKA}${textHodiny(interval.do, konecPoPulnoci)}`;
}

export function textStavu(stav: NaKoleStavDne): string {
  if (stav.stav === "otevreno") {
    return stav.intervaly.map((interval) => textIntervalu(interval)).join(", ");
  }
  if (stav.stav === "od") return `Od ${textHodiny(stav.od)}`;
  if (stav.stav === "zavreno") return "Zavřeno";
  return "Nezjištěno";
}

/** Potvrzený začátek provozu v daný den. Včerejší přesah se nepočítá. */
export function maPotvrzenyZacatek(stav: NaKoleStavDne): boolean {
  if (stav.stav === "od") return true;
  return stav.stav === "otevreno" && stav.intervaly.length > 0;
}

export function pocetDnesOtevreno(mista: readonly NaKoleRozvrh[], dnes: BranaDatum): number {
  return mista.filter(
    (misto) => misto.verejne !== false && maPotvrzenyZacatek(stavDne(misto, dnes)),
  ).length;
}

export function dataPohledu(pohled: NaKoleCasovyPohled, dnes: BranaDatum): BranaDatum[] {
  if (pohled === "dnes") return [dnes];
  if (pohled === "zitra") return [pridatDny(dnes, 1)];
  if (pohled === "vikend") {
    const sobota = pridatDny(dnes, 5 - indexDneOdPondeli(dnes));
    return [sobota, pridatDny(sobota, 1)];
  }
  return Array.from({ length: 7 }, (_, index) => pridatDny(dnes, index));
}

type Skupina = { od: string; konec: string; text: string };

function sloucit(radky: readonly { zkratka: string; text: string }[]): Skupina[] {
  const skupiny: Skupina[] = [];
  for (const radek of radky) {
    const posledni = skupiny[skupiny.length - 1];
    if (posledni && posledni.text === radek.text) {
      posledni.konec = radek.zkratka;
      continue;
    }
    skupiny.push({ od: radek.zkratka, konec: radek.zkratka, text: radek.text });
  }
  return skupiny;
}

function textSkupiny(skupina: Skupina): string {
  const dny = skupina.od === skupina.konec ? skupina.od : `${skupina.od}${POMLCKA}${skupina.konec}`;
  return `${dny} ${skupina.text}`;
}

/** Řádky jdou v pořadí kalendářních dnů. Sedm shodných dnů je Denně. */
export function radkyPohledu(
  misto: NaKoleRozvrh,
  pohled: NaKoleCasovyPohled,
  dnes: BranaDatum,
): string[] {
  const radky = dataPohledu(pohled, dnes).map((datum) => ({
    zkratka: ZKRATKY[indexDneOdPondeli(datum)],
    text: textStavu(stavDne(misto, datum)),
  }));
  if (pohled === "dnes" || pohled === "zitra") return [radky[0]?.text ?? "Nezjištěno"];
  const skupiny = sloucit(radky);
  if (pohled === "tyden" && skupiny.length === 1) return [`Denně ${skupiny[0]?.text ?? "Nezjištěno"}`];
  return skupiny.map(textSkupiny);
}

function klicLokality(
  lokality: ReadonlyMap<string, string | null> | undefined,
  id: string,
): string | null {
  const hodnota = lokality?.get(id);
  if (typeof hodnota !== "string") return null;
  const text = hodnota.trim();
  return text === "" ? null : text;
}

function srovnatOstatni(
  a: NaKoleVerejneMisto,
  b: NaKoleVerejneMisto,
  razeni: NaKoleRazeni,
  lokality: ReadonlyMap<string, string | null> | undefined,
): number {
  if (razeni === "misto") {
    const lokalitaA = klicLokality(lokality, a.id);
    const lokalitaB = klicLokality(lokality, b.id);
    if (lokalitaA && lokalitaB) {
      const poradi = lokalitaA.localeCompare(lokalitaB, "cs");
      if (poradi !== 0) return poradi;
    } else if (lokalitaA !== lokalitaB) {
      return lokalitaA ? -1 : 1;
    }
  }
  return a.nazev.localeCompare(b.nazev, "cs");
}

export function seraditVerejnaMista(
  mista: readonly NaKoleVerejneMisto[],
  razeni: NaKoleRazeni = "nazev",
  lokality?: ReadonlyMap<string, string | null>,
): {
  vyber: NaKoleVerejneMisto[];
  ostatni: NaKoleVerejneMisto[];
} {
  const vyber = mista
    .filter((misto) => misto.vyber.zarazeno)
    .sort((a, b) => {
      const poradiA = a.vyber.zarazeno ? a.vyber.poradi : 0;
      const poradiB = b.vyber.zarazeno ? b.vyber.poradi : 0;
      return poradiA - poradiB;
    });
  const ostatni = mista
    .filter((misto) => !misto.vyber.zarazeno)
    .sort((a, b) => srovnatOstatni(a, b, razeni, lokality));
  return { vyber, ostatni };
}

/**
 * Chybějící i prázdný dokument je prázdný seznam.
 * Neplatný a nedostupný dokument není nula otevřených míst.
 */
export function vysledekVerejnehoCteni(
  stav: "neexistuje" | "nedostupne" | "neplatny" | "platny",
  dokument: NaKoleDokument | null,
): VysledekVerejnehoCteni {
  if (stav === "neplatny") return { stav: "chyba", hlaska: NA_KOLE_HLASKA_VEREJNY_NEPLATNY };
  if (stav === "nedostupne") return { stav: "chyba", hlaska: NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY };
  if (stav !== "platny" || !dokument) return { stav: "mista", mista: [] };
  return { stav: "mista", mista: verejnyPohledNaKole(dokument).mista };
}

export function nacistCasovyPohled(hodnota: string | undefined): NaKoleCasovyPohled {
  if (
    hodnota === "dnes" ||
    hodnota === "zitra" ||
    hodnota === "vikend" ||
    hodnota === "tyden"
  ) {
    return hodnota;
  }
  return "dnes";
}
