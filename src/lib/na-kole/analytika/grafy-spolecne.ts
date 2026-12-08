import { dnesVPraze, pridatDny, type BranaDatum } from "@/lib/brana/cas";
import { BRANA_ANALYTIKA_POHLEDY } from "@/lib/brana/analytika/model";
import { prumerDobySetrvaniCelkem } from "./prijem";
import { textDne } from "./prirazeni";
import {
  ANALYTIKA_GRAF_OBDOBI,
  ANALYTIKA_GRAF_VYCHOZI_OBDOBI,
  type BodGrafuNaKole,
  type ObdobiGrafu,
} from "./grafy";
import {
  ANALYTIKA_OBLASTI,
  ANALYTIKA_POHLEDY,
  ANALYTIKA_ZARIZENI,
  ANALYTIKA_ZDROJE,
} from "./typy";
import {
  hodnotaSpolecnehoDne,
  soucetSpolecnehoOkna,
  type PodkladSpolecnehoMesice,
  type StavSpolecneHodnoty,
} from "./validace";

export { ANALYTIKA_GRAF_OBDOBI, ANALYTIKA_GRAF_VYCHOZI_OBDOBI };
export type { ObdobiGrafu };

type Mesice = Readonly<Record<string, PodkladSpolecnehoMesice | undefined>>;
type StavVypoctu = StavSpolecneHodnoty | { stav: "nelze" };
type Skupina = { rok: number; mesic: number; dny: string[] };

export type RadaSpolecna = {
  rada: BodGrafuNaKole[];
  soucet: number | null;
  stav: StavVypoctu["stav"];
};

export type PrehledSpolecny = {
  obdobi: ObdobiGrafu;
  rozliseni: "den" | "mesic";
  okno: { od: string; do: string };
  predchoziOkno: { od: string; do: string } | null;
  rady: Record<string, RadaSpolecna>;
  dobaCelkem: RadaSpolecna;
  dobaMesta: RadaSpolecna;
  zmenaCelkem: number | null;
};

const KLICE_POCTU = [
  "celkem",
  "casti.mesto",
  "casti.kolo",
  "prechody.mesto-kolo",
  "prechody.kolo-mesto",
  "novi",
  "vracejici",
  "spusteni.ikona",
  "spusteni.prohlizec",
  ...ANALYTIKA_ZARIZENI.map((klic) => `zarizeni.${klic}`),
  ...ANALYTIKA_OBLASTI.map((klic) => `oblast.${klic}`),
  ...ANALYTIKA_ZDROJE.map((klic) => `zdroje.${klic}`),
  "qrDesktop",
  ...BRANA_ANALYTIKA_POHLEDY.map((pohled) => `prochazeni.mesto.${pohled}.konec`),
  ...ANALYTIKA_POHLEDY.map((pohled) => `prochazeni.kolo.${pohled}.konec`),
  "proklikTrebon",
  "nakouknout",
  "spendlikKlik",
  "sdileniKlik.mesto",
  "sdileniKlik.kolo",
  "plocha.mesto.zobrazeni",
  "plocha.mesto.klik",
  "plocha.mesto.zavreni",
  "plocha.kolo.zobrazeni",
  "plocha.kolo.klik",
  "plocha.kolo.zavreni",
] as const;

function iso(den: BranaDatum): string {
  return textDne(den.rok, den.mesic, den.den);
}

function oknoDnu(konec: BranaDatum, pocet: number): string[] {
  const dny: string[] = [];
  let aktualni = pridatDny(konec, -(pocet - 1));
  for (let i = 0; i < pocet; i += 1) {
    dny.push(iso(aktualni));
    aktualni = pridatDny(aktualni, 1);
  }
  return dny;
}

function skupinyDnu(dny: readonly string[], poMesicich: boolean): Skupina[] {
  if (!poMesicich) {
    return dny.map((den) => ({
      rok: Number(den.slice(0, 4)),
      mesic: Number(den.slice(5, 7)),
      dny: [den],
    }));
  }
  const skupiny: Skupina[] = [];
  for (const den of dny) {
    const rok = Number(den.slice(0, 4));
    const mesic = Number(den.slice(5, 7));
    const posledni = skupiny[skupiny.length - 1];
    if (!posledni || posledni.rok !== rok || posledni.mesic !== mesic) {
      skupiny.push({ rok, mesic, dny: [den] });
    } else {
      posledni.dny.push(den);
    }
  }
  return skupiny;
}

function bod(skupina: Skupina, stav: StavVypoctu): BodGrafuNaKole {
  const prvni = skupina.dny[0] ?? "";
  const posledni = skupina.dny[skupina.dny.length - 1] ?? prvni;
  const zaklad = {
    od: prvni,
    do: posledni,
    rok: skupina.rok,
    mesic: skupina.mesic,
    den: skupina.dny.length === 1 ? Number(prvni.slice(8, 10)) : null,
    pocetDnu: skupina.dny.length,
  };
  if (stav.stav === "cislo") return { ...zaklad, hodnota: stav.hodnota, stav: "cislo" };
  if (stav.stav === "nelze") return { ...zaklad, hodnota: null, stav: "nelze" };
  return { ...zaklad, hodnota: null, stav: "chybi" };
}

function radaZStavu(skupiny: readonly Skupina[], stavDnu: (dny: readonly string[]) => StavVypoctu, cele: readonly string[]): RadaSpolecna {
  const stav = stavDnu(cele);
  return {
    rada: skupiny.map((skupina) => bod(skupina, stavDnu(skupina.dny))),
    soucet: stav.stav === "cislo" ? stav.hodnota : null,
    stav: stav.stav,
  };
}

function soucetKlicu(dny: readonly string[], mesice: Mesice, klic: string, zahajeni: string | null): StavSpolecneHodnoty {
  return soucetSpolecnehoOkna(dny, mesice, klic, zahajeni);
}

function soucetDvouKlicu(
  dny: readonly string[],
  mesice: Mesice,
  klicA: string,
  klicB: string,
  zahajeni: string | null,
): StavSpolecneHodnoty {
  if (zahajeni === null) return { stav: "nezahajeno" };
  const merene = dny.filter((den) => den >= zahajeni);
  if (merene.length === 0) return { stav: "nezahajeno" };
  let soucet = 0;
  for (const den of merene) {
    const mesic = den.slice(0, 7);
    const a = hodnotaSpolecnehoDne(den, mesice[mesic], klicA, zahajeni);
    const b = hodnotaSpolecnehoDne(den, mesice[mesic], klicB, zahajeni);
    if (a.stav !== "cislo" || b.stav !== "cislo") return a.stav === "cislo" ? b : a;
    const dalsi = a.hodnota + b.hodnota;
    if (!Number.isSafeInteger(dalsi) || !Number.isSafeInteger(soucet + dalsi)) return { stav: "nedostupne" };
    soucet += dalsi;
  }
  return { stav: "cislo", hodnota: soucet };
}

function pricistMs(soucet: number, dalsi: number): number | null {
  if (!Number.isSafeInteger(dalsi) || dalsi < 0) return null;
  if (!Number.isSafeInteger(soucet + dalsi)) return null;
  return soucet + dalsi;
}

function prumerCelkem(dny: readonly string[], mesice: Mesice, zahajeni: string | null): StavVypoctu {
  if (zahajeni === null) return { stav: "nezahajeno" };
  const merene = dny.filter((den) => den >= zahajeni);
  if (merene.length === 0) return { stav: "nezahajeno" };
  let msMesta = 0;
  let msKola = 0;
  let navstevy = 0;
  let hlaseni = false;
  for (const den of merene) {
    const mesic = den.slice(0, 7);
    const mesto = hodnotaSpolecnehoDne(den, mesice[mesic], "setrvani.mesto.soucetMs", zahajeni);
    const kolo = hodnotaSpolecnehoDne(den, mesice[mesic], "setrvani.kolo.soucetMs", zahajeni);
    const pocet = hodnotaSpolecnehoDne(den, mesice[mesic], "setrvani.navstevy", zahajeni);
    if (mesto.stav === "nedostupne" || kolo.stav === "nedostupne" || pocet.stav === "nedostupne") {
      return { stav: "nedostupne" };
    }
    if (mesto.stav === "nezahajeno" || kolo.stav === "nezahajeno" || pocet.stav === "nezahajeno") {
      return { stav: "nezahajeno" };
    }
    const maMesto = mesto.stav === "cislo";
    const maKolo = kolo.stav === "cislo";
    const maPocet = pocet.stav === "cislo";
    if (!maMesto && !maKolo && !maPocet) continue;
    if (!maPocet || (!maMesto && !maKolo)) return { stav: "chybi" };
    const msMestaDne = maMesto ? mesto.hodnota : 0;
    const msKolaDne = maKolo ? kolo.hodnota : 0;
    const dalsiMesto = pricistMs(msMesta, msMestaDne);
    const dalsiKolo = pricistMs(msKola, msKolaDne);
    const dalsiNavstevy = pricistMs(navstevy, pocet.hodnota);
    if (dalsiMesto === null || dalsiKolo === null || dalsiNavstevy === null) return { stav: "nedostupne" };
    msMesta = dalsiMesto;
    msKola = dalsiKolo;
    navstevy = dalsiNavstevy;
    hlaseni = true;
  }
  if (!hlaseni) return { stav: "nezahajeno" };
  const prumer = prumerDobySetrvaniCelkem(msMesta, msKola, navstevy);
  if (prumer === null) return { stav: "nelze" };
  return { stav: "cislo", hodnota: prumer };
}

function prumerMesta(dny: readonly string[], mesice: Mesice, zahajeni: string | null): StavVypoctu {
  if (zahajeni === null) return { stav: "nezahajeno" };
  const merene = dny.filter((den) => den >= zahajeni);
  if (merene.length === 0) return { stav: "nezahajeno" };
  let ms = 0;
  let pocet = 0;
  for (const den of merene) {
    const mesic = den.slice(0, 7);
    const soucet = hodnotaSpolecnehoDne(den, mesice[mesic], "setrvani.mesto.soucetMs", zahajeni);
    const hlaseni = hodnotaSpolecnehoDne(den, mesice[mesic], "setrvani.mesto.pocet", zahajeni);
    if (soucet.stav !== "cislo" || hlaseni.stav !== "cislo") return soucet.stav === "cislo" ? hlaseni : soucet;
    ms += soucet.hodnota;
    pocet += hlaseni.hodnota;
  }
  if (!Number.isSafeInteger(ms) || !Number.isSafeInteger(pocet)) return { stav: "nedostupne" };
  if (pocet < 1) return { stav: "nelze" };
  return { stav: "cislo", hodnota: ms / pocet };
}

function zmena(aktualni: RadaSpolecna, predchozi: RadaSpolecna | null): number | null {
  if (!predchozi || aktualni.stav !== "cislo" || predchozi.stav !== "cislo") return null;
  if (aktualni.soucet === null || predchozi.soucet === null || predchozi.soucet === 0) return null;
  return ((aktualni.soucet - predchozi.soucet) / predchozi.soucet) * 100;
}

function sestavitRady(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Mesice,
  zahajeni: string | null,
): Pick<PrehledSpolecny, "rady" | "dobaCelkem" | "dobaMesta"> {
  const skupiny = skupinyDnu(dny, poMesicich);
  const rady: Record<string, RadaSpolecna> = {};
  for (const klic of KLICE_POCTU) {
    rady[klic] = radaZStavu(skupiny, (vyber) => soucetKlicu(vyber, mesice, klic, zahajeni), dny);
  }
  for (const pohled of BRANA_ANALYTIKA_POHLEDY) {
    const klic = `pohledy.mesto.${pohled}`;
    rady[klic] = radaZStavu(
      skupiny,
      (vyber) => soucetDvouKlicu(vyber, mesice, `${klic}.prvni`, `${klic}.dalsi`, zahajeni),
      dny,
    );
  }
  for (const pohled of ANALYTIKA_POHLEDY) {
    const klic = `pohledy.kolo.${pohled}`;
    rady[klic] = radaZStavu(
      skupiny,
      (vyber) => soucetDvouKlicu(vyber, mesice, `${klic}.prvni`, `${klic}.dalsi`, zahajeni),
      dny,
    );
  }
  return {
    rady,
    dobaCelkem: radaZStavu(skupiny, (vyber) => prumerCelkem(vyber, mesice, zahajeni), dny),
    dobaMesta: radaZStavu(skupiny, (vyber) => prumerMesta(vyber, mesice, zahajeni), dny),
  };
}

function sestavitObdobi(
  obdobi: ObdobiGrafu,
  mesice: Mesice,
  ted: Date,
  zahajeni: string | null,
): PrehledSpolecny {
  const konec = dnesVPraze(ted);
  const poMesicich = obdobi === 365;
  const dny = oknoDnu(konec, obdobi);
  const predchoziDny = poMesicich ? null : oknoDnu(pridatDny(konec, -obdobi), obdobi);
  const sestavene = sestavitRady(dny, poMesicich, mesice, zahajeni);
  const predchozi = predchoziDny ? sestavitRady(predchoziDny, false, mesice, zahajeni) : null;
  return {
    obdobi,
    rozliseni: poMesicich ? "mesic" : "den",
    okno: { od: dny[0] ?? "", do: dny[dny.length - 1] ?? "" },
    predchoziOkno: predchoziDny ? { od: predchoziDny[0] ?? "", do: predchoziDny[predchoziDny.length - 1] ?? "" } : null,
    ...sestavene,
    zmenaCelkem: zmena(sestavene.rady.celkem ?? { rada: [], soucet: null, stav: "chybi" }, predchozi?.rady.celkem ?? null),
  };
}

/** Řady CELKEM ze společného dne. Kulturní dokument ani den NA KOLE sem nevstupují. */
export function sestavitPodkladySpolecne(
  mesice: Mesice,
  ted: Date,
  zahajeni: string | null,
): Record<ObdobiGrafu, PrehledSpolecny> {
  return {
    7: sestavitObdobi(7, mesice, ted, zahajeni),
    30: sestavitObdobi(30, mesice, ted, zahajeni),
    90: sestavitObdobi(90, mesice, ted, zahajeni),
    365: sestavitObdobi(365, mesice, ted, zahajeni),
  };
}

export function textHraniceIntegrace(zahajeni: string): string {
  const [rok, mesic, den] = zahajeni.split("-");
  return `${Number(den)}. ${Number(mesic)}. ${rok}`;
}
