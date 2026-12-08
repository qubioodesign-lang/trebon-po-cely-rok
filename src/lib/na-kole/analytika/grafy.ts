import { dnesVPraze, pridatDny, type BranaDatum } from "@/lib/brana/cas";
import { SPOLECNE_ZKUSEBNI_OD } from "./prijem";
import { rozsahMesicu, textDne, textMesice } from "./prirazeni";
import {
  ANALYTIKA_OBLASTI,
  ANALYTIKA_POHLEDY,
  ANALYTIKA_ZARIZENI,
  prazdnyDenAnalytiky,
  SPOLECNE_MERENI_OD,
  type DenAnalytiky,
  type OblastAnalytiky,
  type PohledAnalytiky,
  type ZarizeniAnalytiky,
} from "./typy";

/** Stejná období jako kulturní BRÁNA. Výchozí je 30 dní. */
export const ANALYTIKA_GRAF_OBDOBI = [7, 30, 90, 365] as const;
export const ANALYTIKA_GRAF_VYCHOZI_OBDOBI = 30;
export type ObdobiGrafu = (typeof ANALYTIKA_GRAF_OBDOBI)[number];

export type MesicProGraf =
  | { stav: "chybi" }
  | { stav: "nedostupny" }
  | { stav: "poskozeny" }
  | { stav: "platny"; dny: Record<string, DenAnalytiky> };

export type BodGrafuNaKole = {
  od: string;
  do: string;
  rok: number;
  mesic: number;
  den: number | null;
  pocetDnu: number;
  hodnota: number | null;
  stav: "cislo" | "chybi" | "nelze" | "nezahajeno";
  prvni?: number;
  dalsi?: number;
  delsi?: number;
  konec?: number;
};

export type RadaGrafu = BodGrafuNaKole[];

export type PodkladyObdobi = {
  obdobi: ObdobiGrafu;
  rozliseni: "den" | "mesic";
  okno: { od: string; do: string };
  predchoziOkno: { od: string; do: string } | null;
  uplne: boolean;
  navstevy: {
    aktualni: RadaGrafu;
    predchozi: RadaGrafu | null;
    soucet: number | null;
    soucetPredchozi: number | null;
    zmenaProcent: number | null;
  };
  navratovost: { novi: RadaGrafu; vracejici: RadaGrafu; soucetNovi: number | null; soucetVracejici: number | null };
  spusteni: { ikona: RadaGrafu; prohlizec: RadaGrafu; soucetIkona: number | null; soucetProhlizec: number | null };
  zarizeni: Record<ZarizeniAnalytiky, RadaGrafu> & { soucty: Record<ZarizeniAnalytiky, number | null> };
  geografie: Record<OblastAnalytiky, RadaGrafu> & { soucty: Record<OblastAnalytiky, number | null> };
  pohledy: Record<PohledAnalytiky, { rada: RadaGrafu; soucet: number | null; prvni: number | null; dalsi: number | null }>;
  prochazeni: Record<PohledAnalytiky, { rada: RadaGrafu; procento: number | null; delsi: number | null; konec: number | null }>;
  doba: { rada: RadaGrafu; prumerMs: number | null; pocet: number | null };
  spendliky: { klik: RadaGrafu; prumer: RadaGrafu; soucetKlik: number | null; prumerObdobi: number | null };
  nakouknout: { stav: StavAkce; klik: RadaGrafu; prumer: RadaGrafu; soucet: number | null; prumerObdobi: number | null };
  sdileni: {
    stisk: StavAkce;
    prichod: RadaGrafu;
    radaStisk: RadaGrafu;
    soucetStisk: number | null;
    soucetPrichod: number | null;
  };
  zdroje: {
    qr: RadaGrafu;
    qrDesktop: RadaGrafu;
    trebondnes: RadaGrafu;
    nerozpoznano: RadaGrafu;
    soucetQr: number | null;
    soucetDesktop: number | null;
    soucetTrebondnes: number | null;
    soucetNerozpoznano: number | null;
  };
  plocha: { stav: StavAkce; zobrazeni: RadaGrafu; klik: RadaGrafu; zavreni: RadaGrafu; soucetZobrazeni: number | null; soucetKlik: number | null; soucetZavreni: number | null; procento: number | null };
};

export type StavAkce = "nezahajeno" | "nedostupne" | "mereno";

export type VysledekPodkladu =
  | { ok: true; podklady: Record<ObdobiGrafu, PodkladyObdobi> }
  | { ok: false; duvod: "poskozeno" | "nedostupne"; mesice: string[] };

const formatProcent = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });
const formatPrumer = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatCislo = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

export function textCislaNaKole(hodnota: number): string {
  return formatCislo.format(hodnota);
}

export function textPoctuNaKole(hodnota: number | null): string {
  return hodnota === null ? "nedostupné" : textCislaNaKole(hodnota);
}

export function textProcentNaKole(hodnota: number | null): string {
  return hodnota === null ? "Údaj nelze vypočítat." : `${formatProcent.format(hodnota)} %`;
}

export function textPrumeruNaKole(hodnota: number | null): string {
  return hodnota === null ? "Údaj nelze vypočítat." : formatPrumer.format(hodnota);
}

/** Milisekundy zůstanou v datech. Na obrazovce jsou minuty a sekundy. */
export function textDobyNaKole(ms: number): string {
  const sekundy = Math.max(0, Math.round(ms / 1000));
  const minuty = Math.floor(sekundy / 60);
  const zbytek = sekundy % 60;
  return `${minuty}:${String(zbytek).padStart(2, "0")}`;
}

export function textBoduNaKole(bod: BodGrafuNaKole, textCisla: (hodnota: number) => string): string {
  if (bod.stav === "nezahajeno") return "Před zahájením měření.";
  if (bod.stav === "chybi") return "nedostupné";
  if (bod.stav === "nelze" || bod.hodnota === null) return "Údaj nelze vypočítat.";
  return textCisla(bod.hodnota);
}

function iso(datum: BranaDatum): string {
  return textDne(datum.rok, datum.mesic, datum.den);
}

function oknoDnu(konec: BranaDatum, pocet: number): string[] {
  const zacatek = pridatDny(konec, -(pocet - 1));
  const dny: string[] = [];
  let aktualni = zacatek;
  for (let poradi = 0; poradi < pocet; poradi += 1) {
    dny.push(iso(aktualni));
    aktualni = pridatDny(aktualni, 1);
  }
  return dny;
}

export function mesiceProGraf(dnes: BranaDatum): string[] {
  const od = pridatDny(dnes, -364);
  return rozsahMesicu(textMesice(od.rok, od.mesic), textMesice(dnes.rok, dnes.mesic)) ?? [];
}

type Skupina = { rok: number; mesic: number; dny: string[] };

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
    if (!posledni || posledni.rok !== rok || posledni.mesic !== mesic) skupiny.push({ rok, mesic, dny: [den] });
    else posledni.dny.push(den);
  }
  return skupiny;
}

function denVMesici(
  mesice: Readonly<Record<string, MesicProGraf>>,
  den: string,
): DenAnalytiky | null {
  const mesic = mesice[den.slice(0, 7)];
  if (!mesic || mesic.stav !== "platny") return null;
  return mesic.dny[den] ?? prazdnyDenAnalytiky();
}

function bodZeSkupiny(
  skupina: Skupina,
  mesice: Readonly<Record<string, MesicProGraf>>,
  vyber: (den: DenAnalytiky) => { hodnota: number; lze: boolean },
): BodGrafuNaKole {
  let soucet = 0;
  let merenych = 0;
  let chybi = 0;
  let lze = true;
  for (const den of skupina.dny) {
    const nacteny = denVMesici(mesice, den);
    if (!nacteny) {
      chybi += 1;
      continue;
    }
    merenych += 1;
    const cast = vyber(nacteny);
    soucet += cast.hodnota;
    if (!cast.lze) lze = false;
  }
  const zaklad = {
    od: skupina.dny[0] ?? "",
    do: skupina.dny[skupina.dny.length - 1] ?? "",
    rok: skupina.rok,
    mesic: skupina.mesic,
    den: skupina.dny.length === 1 ? Number(skupina.dny[0]?.slice(8, 10)) : null,
    pocetDnu: skupina.dny.length,
  };
  if (merenych === 0) return { ...zaklad, hodnota: null, stav: "chybi" };
  if (!lze) return { ...zaklad, hodnota: null, stav: "nelze" };
  return { ...zaklad, hodnota: soucet, stav: "cislo" };
}

function radaPoctu(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  vyber: (den: DenAnalytiky) => number,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) =>
    bodZeSkupiny(skupina, mesice, (den) => ({ hodnota: vyber(den), lze: true })),
  );
}

function podil(citatel: number | null, jmenovatel: number | null): number | null {
  if (citatel === null || jmenovatel === null || jmenovatel === 0) return null;
  return citatel / jmenovatel;
}

function procenta(citatel: number | null, jmenovatel: number | null): number | null {
  const vysledek = podil(citatel, jmenovatel);
  return vysledek === null ? null : 100 * vysledek;
}

function zmena(aktualni: number | null, predchozi: number | null, srovnatelne: boolean): number | null {
  if (!srovnatelne) return null;
  return procenta(aktualni === null || predchozi === null ? null : aktualni - predchozi, predchozi);
}

function oknoJeUplne(dny: readonly string[], mesice: Readonly<Record<string, MesicProGraf>>): boolean {
  return dny.every((den) => denVMesici(mesice, den) !== null);
}

function soucetPole(dny: readonly string[], mesice: Readonly<Record<string, MesicProGraf>>, vyber: (den: DenAnalytiky) => number): number | null {
  let soucet = 0;
  let merenych = 0;
  for (const den of dny) {
    const nacteny = denVMesici(mesice, den);
    if (!nacteny) continue;
    merenych += 1;
    soucet += vyber(nacteny);
  }
  return merenych === 0 ? null : soucet;
}

function obalSkupiny(skupina: Skupina): Omit<BodGrafuNaKole, "hodnota" | "stav"> {
  return {
    od: skupina.dny[0] ?? "",
    do: skupina.dny[skupina.dny.length - 1] ?? "",
    rok: skupina.rok,
    mesic: skupina.mesic,
    den: skupina.dny.length === 1 ? Number(skupina.dny[0]?.slice(8, 10)) : null,
    pocetDnu: skupina.dny.length,
  };
}

function radaPomeru(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  citatel: (den: DenAnalytiky) => number,
  jmenovatel: (den: DenAnalytiky) => number,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    let cit = 0;
    let jmen = 0;
    let merenych = 0;
    for (const den of skupina.dny) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      merenych += 1;
      cit += citatel(nacteny);
      jmen += jmenovatel(nacteny);
    }
    if (merenych === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "chybi" };
    if (jmen === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "nelze" };
    return { ...obalSkupiny(skupina), hodnota: cit / jmen, stav: "cislo" };
  });
}

function radaDoby(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    let ms = 0;
    let pocet = 0;
    let merenych = 0;
    for (const den of skupina.dny) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      merenych += 1;
      ms += nacteny.dobaSetrvaniSoucetMs;
      pocet += nacteny.dobaSetrvaniPocet;
    }
    if (merenych === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "chybi" };
    if (pocet === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "nelze" };
    return { ...obalSkupiny(skupina), hodnota: Math.round(ms / pocet / 1000), stav: "cislo" };
  });
}

function radaProchazeni(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  pohled: PohledAnalytiky,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    let delsi = 0;
    let konec = 0;
    let merenych = 0;
    for (const den of skupina.dny) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      merenych += 1;
      delsi += nacteny.prochazeni[pohled].delsi;
      konec += nacteny.prochazeni[pohled].konec;
    }
    if (merenych === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "chybi" };
    if (delsi === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "nelze", delsi, konec };
    return { ...obalSkupiny(skupina), hodnota: (100 * konec) / delsi, stav: "cislo", delsi, konec };
  });
}

function radaPohledu(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  pohled: PohledAnalytiky,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    let prvni = 0;
    let dalsi = 0;
    let merenych = 0;
    for (const den of skupina.dny) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      merenych += 1;
      prvni += nacteny.pohledy[pohled].prvni;
      dalsi += nacteny.pohledy[pohled].dalsi;
    }
    if (merenych === 0) return { ...obalSkupiny(skupina), hodnota: null, stav: "chybi" };
    return { ...obalSkupiny(skupina), hodnota: prvni + dalsi, stav: "cislo", prvni, dalsi };
  });
}

function hraniceAkciZProstredi(): string | null {
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "na-kole-etapa-1") {
    return SPOLECNE_ZKUSEBNI_OD;
  }
  return SPOLECNE_MERENI_OD;
}

function soucetAkce(
  dny: readonly string[],
  mesice: Readonly<Record<string, MesicProGraf>>,
  zahajeni: string | null,
  vyber: (den: DenAnalytiky) => number,
): { stav: StavAkce; soucet: number | null } {
  if (zahajeni === null) return { stav: "nezahajeno", soucet: null };
  const po = dny.filter((den) => den >= zahajeni);
  if (po.length === 0) return { stav: "nezahajeno", soucet: null };
  let soucet = 0;
  let nacteno = 0;
  for (const den of po) {
    const nacteny = denVMesici(mesice, den);
    if (!nacteny) continue;
    nacteno += 1;
    soucet += vyber(nacteny);
  }
  if (nacteno === 0) return { stav: "nedostupne", soucet: null };
  return { stav: "mereno", soucet };
}

function radaAkce(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  zahajeni: string | null,
  vyber: (den: DenAnalytiky) => number,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    const zaklad = obalSkupiny(skupina);
    const po = zahajeni === null ? [] : skupina.dny.filter((den) => den >= zahajeni);
    if (po.length === 0) return { ...zaklad, hodnota: null, stav: "nezahajeno" as const };
    let soucet = 0;
    let nacteno = 0;
    for (const den of po) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      nacteno += 1;
      soucet += vyber(nacteny);
    }
    if (nacteno === 0) return { ...zaklad, hodnota: null, stav: "chybi" as const };
    return { ...zaklad, hodnota: soucet, stav: "cislo" as const };
  });
}

function radaPomeruAkce(
  dny: readonly string[],
  poMesicich: boolean,
  mesice: Readonly<Record<string, MesicProGraf>>,
  zahajeni: string | null,
  citatel: (den: DenAnalytiky) => number,
  jmenovatel: (den: DenAnalytiky) => number,
): RadaGrafu {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    const zaklad = obalSkupiny(skupina);
    const po = zahajeni === null ? [] : skupina.dny.filter((den) => den >= zahajeni);
    if (po.length === 0) return { ...zaklad, hodnota: null, stav: "nezahajeno" as const };
    let cit = 0;
    let jmen = 0;
    let nacteno = 0;
    for (const den of po) {
      const nacteny = denVMesici(mesice, den);
      if (!nacteny) continue;
      nacteno += 1;
      cit += citatel(nacteny);
      jmen += jmenovatel(nacteny);
    }
    if (nacteno === 0) return { ...zaklad, hodnota: null, stav: "chybi" as const };
    if (jmen === 0) return { ...zaklad, hodnota: null, stav: "nelze" as const };
    return { ...zaklad, hodnota: cit / jmen, stav: "cislo" as const };
  });
}

function sestavitObdobi(
  obdobi: ObdobiGrafu,
  dnes: BranaDatum,
  mesice: Readonly<Record<string, MesicProGraf>>,
  zahajeni: string | null,
): PodkladyObdobi {
  const poMesicich = obdobi === 365;
  const aktualniDny = oknoDnu(dnes, obdobi);
  const predchoziDny = poMesicich ? null : oknoDnu(pridatDny(datumZIso(aktualniDny[0] ?? iso(dnes)), -1), obdobi);
  const uplne = oknoJeUplne(aktualniDny, mesice) && (predchoziDny === null || oknoJeUplne(predchoziDny, mesice));
  const rada = (dny: readonly string[], vyber: (den: DenAnalytiky) => number) => radaPoctu(dny, poMesicich, mesice, vyber);

  const navstevy = rada(aktualniDny, (den) => den.navstevy);
  const navstevyPredchozi = predchoziDny ? radaPoctu(predchoziDny, false, mesice, (den) => den.navstevy) : null;
  const soucet = soucetPole(aktualniDny, mesice, (den) => den.navstevy);
  const soucetPredchozi = predchoziDny ? soucetPole(predchoziDny, mesice, (den) => den.navstevy) : null;

  const novi = rada(aktualniDny, (den) => den.novi);
  const vracejici = rada(aktualniDny, (den) => den.vracejici);
  const ikona = rada(aktualniDny, (den) => den.spusteni.ikona);
  const prohlizec = rada(aktualniDny, (den) => den.spusteni.prohlizec);

  const zarizeni = {} as Record<ZarizeniAnalytiky, RadaGrafu>;
  const souctyZarizeni = {} as Record<ZarizeniAnalytiky, number | null>;
  for (const klic of ANALYTIKA_ZARIZENI) {
    zarizeni[klic] = rada(aktualniDny, (den) => den.zarizeni[klic]);
    souctyZarizeni[klic] = soucetPole(aktualniDny, mesice, (den) => den.zarizeni[klic]);
  }

  const geografie = {} as Record<OblastAnalytiky, RadaGrafu>;
  const souctyOblasti = {} as Record<OblastAnalytiky, number | null>;
  for (const klic of ANALYTIKA_OBLASTI) {
    geografie[klic] = rada(aktualniDny, (den) => den.oblast[klic]);
    souctyOblasti[klic] = soucetPole(aktualniDny, mesice, (den) => den.oblast[klic]);
  }

  const pohledy = {} as PodkladyObdobi["pohledy"];
  for (const pohled of ANALYTIKA_POHLEDY) {
    pohledy[pohled] = {
      rada: radaPohledu(aktualniDny, poMesicich, mesice, pohled),
      soucet: soucetPole(aktualniDny, mesice, (den) => den.pohledy[pohled].prvni + den.pohledy[pohled].dalsi),
      prvni: soucetPole(aktualniDny, mesice, (den) => den.pohledy[pohled].prvni),
      dalsi: soucetPole(aktualniDny, mesice, (den) => den.pohledy[pohled].dalsi),
    };
  }

  const prochazeni = {} as PodkladyObdobi["prochazeni"];
  for (const pohled of ANALYTIKA_POHLEDY) {
    const delsi = soucetPole(aktualniDny, mesice, (den) => den.prochazeni[pohled].delsi);
    const konec = soucetPole(aktualniDny, mesice, (den) => den.prochazeni[pohled].konec);
    prochazeni[pohled] = {
      rada: radaProchazeni(aktualniDny, poMesicich, mesice, pohled),
      delsi,
      konec,
      procento: procenta(konec, delsi),
    };
  }

  const dobaMs = soucetPole(aktualniDny, mesice, (den) => den.dobaSetrvaniSoucetMs);
  const dobaPocet = soucetPole(aktualniDny, mesice, (den) => den.dobaSetrvaniPocet);
  const spendlikSoucet = soucetPole(aktualniDny, mesice, (den) => den.spendlikKlik);
  const nakouknout = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.nakouknout);
  const stisk = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.sdileniKlik);
  const plochaZobrazeni = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.plochaZobrazeni);
  const plochaKlik = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.plochaKlik);
  const plochaZavreni = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.plochaZavreni);
  const navstevyAkce = soucetAkce(aktualniDny, mesice, zahajeni, (den) => den.navstevy);

  return {
    obdobi,
    rozliseni: poMesicich ? "mesic" : "den",
    okno: { od: aktualniDny[0] ?? "", do: aktualniDny[aktualniDny.length - 1] ?? "" },
    predchoziOkno: predchoziDny ? { od: predchoziDny[0] ?? "", do: predchoziDny[predchoziDny.length - 1] ?? "" } : null,
    uplne,
    navstevy: {
      aktualni: navstevy,
      predchozi: navstevyPredchozi,
      soucet,
      soucetPredchozi,
      zmenaProcent: zmena(soucet, soucetPredchozi, uplne),
    },
    navratovost: {
      novi,
      vracejici,
      soucetNovi: soucetPole(aktualniDny, mesice, (den) => den.novi),
      soucetVracejici: soucetPole(aktualniDny, mesice, (den) => den.vracejici),
    },
    spusteni: {
      ikona,
      prohlizec,
      soucetIkona: soucetPole(aktualniDny, mesice, (den) => den.spusteni.ikona),
      soucetProhlizec: soucetPole(aktualniDny, mesice, (den) => den.spusteni.prohlizec),
    },
    zarizeni: { ...zarizeni, soucty: souctyZarizeni },
    geografie: { ...geografie, soucty: souctyOblasti },
    pohledy,
    prochazeni,
    doba: {
      rada: radaDoby(aktualniDny, poMesicich, mesice),
      prumerMs: podil(dobaMs, dobaPocet),
      pocet: dobaPocet,
    },
    spendliky: {
      klik: rada(aktualniDny, (den) => den.spendlikKlik),
      prumer: radaPomeru(aktualniDny, poMesicich, mesice, (den) => den.spendlikKlik, (den) => den.navstevy),
      soucetKlik: spendlikSoucet,
      prumerObdobi: podil(spendlikSoucet, soucet),
    },
    nakouknout: {
      stav: nakouknout.stav,
      klik: radaAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.nakouknout),
      prumer: radaPomeruAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.nakouknout, (den) => den.navstevy),
      soucet: nakouknout.soucet,
      prumerObdobi: nakouknout.stav === "mereno" ? podil(nakouknout.soucet, navstevyAkce.soucet) : null,
    },
    sdileni: {
      stisk: stisk.stav,
      prichod: rada(aktualniDny, (den) => den.zdroje.sdileni),
      radaStisk: radaAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.sdileniKlik),
      soucetStisk: stisk.soucet,
      soucetPrichod: soucetPole(aktualniDny, mesice, (den) => den.zdroje.sdileni),
    },
    zdroje: {
      qr: rada(aktualniDny, (den) => den.zdroje.qr),
      qrDesktop: rada(aktualniDny, (den) => den.qrDesktop),
      trebondnes: rada(aktualniDny, (den) => den.zdroje.trebondnes),
      nerozpoznano: rada(aktualniDny, (den) => den.zdroje.nerozpoznano),
      soucetQr: soucetPole(aktualniDny, mesice, (den) => den.zdroje.qr),
      soucetDesktop: soucetPole(aktualniDny, mesice, (den) => den.qrDesktop),
      soucetTrebondnes: soucetPole(aktualniDny, mesice, (den) => den.zdroje.trebondnes),
      soucetNerozpoznano: soucetPole(aktualniDny, mesice, (den) => den.zdroje.nerozpoznano),
    },
    plocha: {
      stav: plochaZobrazeni.stav,
      zobrazeni: radaAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.plochaZobrazeni),
      klik: radaAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.plochaKlik),
      zavreni: radaAkce(aktualniDny, poMesicich, mesice, zahajeni, (den) => den.plochaZavreni),
      soucetZobrazeni: plochaZobrazeni.soucet,
      soucetKlik: plochaKlik.soucet,
      soucetZavreni: plochaZavreni.soucet,
      procento: plochaKlik.stav === "mereno" ? procenta(plochaKlik.soucet, navstevyAkce.soucet) : null,
    },
  };
}

function datumZIso(den: string): BranaDatum {
  return { rok: Number(den.slice(0, 4)), mesic: Number(den.slice(5, 7)), den: Number(den.slice(8, 10)) };
}

export function sestavitPodkladyGrafuNaKole(
  mesice: Readonly<Record<string, MesicProGraf>>,
  ted: Date,
  zahajeniAkci?: string | null,
): VysledekPodkladu {
  const dnes = dnesVPraze(ted);
  const nedostupne: string[] = [];
  const poskozene: string[] = [];
  for (const mesic of mesiceProGraf(dnes)) {
    const stav = mesice[mesic];
    if (stav?.stav === "nedostupny") nedostupne.push(mesic);
    if (stav?.stav === "poskozeny") poskozene.push(mesic);
  }
  if (nedostupne.length > 0) return { ok: false, duvod: "nedostupne", mesice: nedostupne };
  if (poskozene.length > 0) return { ok: false, duvod: "poskozeno", mesice: poskozene };

  const zahajeni = zahajeniAkci === undefined ? hraniceAkciZProstredi() : zahajeniAkci;
  const podklady = {} as Record<ObdobiGrafu, PodkladyObdobi>;
  for (const obdobi of ANALYTIKA_GRAF_OBDOBI) podklady[obdobi] = sestavitObdobi(obdobi, dnes, mesice, zahajeni);
  return { ok: true, podklady };
}

export function podilySkupiny(soucty: Readonly<Record<string, number | null>>): Record<string, number | null> | null {
  const hodnoty = Object.values(soucty);
  if (hodnoty.some((hodnota) => hodnota === null)) return null;
  const soucet = hodnoty.reduce<number>((suma, hodnota) => suma + (hodnota ?? 0), 0);
  if (soucet === 0) return null;
  const vysledek: Record<string, number | null> = {};
  for (const [klic, hodnota] of Object.entries(soucty)) vysledek[klic] = (100 * (hodnota ?? 0)) / soucet;
  return vysledek;
}
