import { dnesVPraze, pridatDny, type BranaDatum } from "@/lib/brana/cas";
import { jeDenDostupnyProGraf } from "@/lib/brana/analytika/grafy";
import { BRANA_ANALYTIKA_MAX_DNU, isoDenZData } from "@/lib/brana/analytika/model";
import type {
  BodCistDalDne,
  CistDalDnuObdobiPodklady,
  CistDalDnuSoucty,
  CistDalPoDnechGrafy,
  MetrikyDnuObdobi,
  PayloadMetriky,
} from "@/types";
import { METRIKY_DNU_OBDOBI } from "@/types";
import type { CistDalDenPoDnech, CistDalPoDnech, UlozisteDat } from "./uloziste-dat";

const KLIC_DNE = /^\d{4}-\d{2}-\d{2}$/;

function datumZIso(iso: string): BranaDatum {
  const [rok, mesic, den] = iso.split("-").map(Number);
  return { rok, mesic, den };
}

function posunDen(iso: string, dny: number): string {
  return isoDenZData(pridatDny(datumZIso(iso), dny));
}

function oknoDnu(konecIso: string, pocet: number): string[] {
  const zacatek = posunDen(konecIso, -(pocet - 1));
  return Array.from({ length: pocet }, (_, poradi) => posunDen(zacatek, poradi));
}

function nezaporne(hodnota: unknown): number {
  return typeof hodnota === "number" && Number.isFinite(hodnota) && hodnota >= 0
    ? hodnota
    : 0;
}

function denZeUlozeneho(ulozeny: CistDalDenPoDnech | undefined): CistDalDenPoDnech {
  return { klikCistDal: nezaporne(ulozeny?.klikCistDal) };
}

function orezatDny(
  dny: Record<string, CistDalDenPoDnech>,
  referencniCas: Date,
): Record<string, CistDalDenPoDnech> {
  const dnes = isoDenZData(dnesVPraze(referencniCas));
  const hranice = isoDenZData(
    pridatDny(dnesVPraze(referencniCas), -(BRANA_ANALYTIKA_MAX_DNU - 1)),
  );
  const vysledek: Record<string, CistDalDenPoDnech> = {};
  for (const [klic, den] of Object.entries(dny)) {
    if (!KLIC_DNE.test(klic) || klic < hranice || klic > dnes) {
      continue;
    }
    vysledek[klic] = denZeUlozeneho(den);
  }
  return vysledek;
}

/**
 * Přičte jedno kliknutí Číst dál do pražského dne.
 * Blok vznikne až s první takovou událostí. Platné merenoOd se nemění.
 * Jiné typy událostí nic nezapisují.
 */
export function pricistKlikCistDalDne(
  uloziste: UlozisteDat,
  udalost: PayloadMetriky,
  referencniCas: Date,
): void {
  if (udalost.typ !== "klik_cist_dal" || !udalost.polozkaId) {
    return;
  }

  const dnes = isoDenZData(dnesVPraze(referencniCas));
  const stavajici = uloziste.cistDalPoDnech;
  if (!stavajici || !KLIC_DNE.test(stavajici.merenoOd)) {
    const maDny = Boolean(stavajici && Object.keys(stavajici.dny ?? {}).length > 0);
    if (maDny) {
      return;
    }
    uloziste.cistDalPoDnech = { merenoOd: dnes, dny: {} };
  }

  const blok = uloziste.cistDalPoDnech;
  if (!blok) {
    return;
  }

  if (dnes < blok.merenoOd) {
    return;
  }

  blok.dny = orezatDny(blok.dny ?? {}, referencniCas);
  const den = denZeUlozeneho(blok.dny[dnes]);
  den.klikCistDal += 1;
  blok.dny[dnes] = den;
}

function denMereny(blok: CistDalPoDnech | undefined, den: string, dnes: string): boolean {
  return Boolean(
    blok &&
      KLIC_DNE.test(blok.merenoOd) &&
      den >= blok.merenoOd &&
      jeDenDostupnyProGraf(den, dnes),
  );
}

function oknoJeKompletni(
  blok: CistDalPoDnech | undefined,
  dny: readonly string[],
  dnes: string,
): boolean {
  return dny.length > 0 && dny.every((den) => denMereny(blok, den, dnes));
}

function hodnotaDne(
  blok: CistDalPoDnech | undefined,
  den: string,
  dnes: string,
): CistDalDenPoDnech | null {
  if (!denMereny(blok, den, dnes) || !blok) {
    return null;
  }
  return denZeUlozeneho(blok.dny?.[den]);
}

function skupinyDnu(
  dny: readonly string[],
  poMesicich: boolean,
): Array<{ rok: number; mesic: number; dny: string[] }> {
  if (!poMesicich) {
    return dny.map((den) => ({
      rok: Number(den.slice(0, 4)),
      mesic: Number(den.slice(5, 7)),
      dny: [den],
    }));
  }

  const skupiny: Array<{ rok: number; mesic: number; dny: string[] }> = [];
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

function bodyZDnu(
  blok: CistDalPoDnech | undefined,
  dny: readonly string[],
  dnes: string,
  poMesicich: boolean,
): BodCistDalDne[] {
  return skupinyDnu(dny, poMesicich).map((skupina) => {
    let soucet = 0;
    let dostupnych = 0;
    for (const den of skupina.dny) {
      const hodnoty = hodnotaDne(blok, den, dnes);
      if (!hodnoty) {
        continue;
      }
      dostupnych += 1;
      soucet += hodnoty.klikCistDal;
    }

    return {
      od: skupina.dny[0] ?? "",
      do: skupina.dny[skupina.dny.length - 1] ?? "",
      rok: skupina.rok,
      mesic: skupina.mesic,
      den: skupina.dny.length === 1 ? Number(skupina.dny[0]?.slice(8, 10)) : null,
      pocetDnu: skupina.dny.length,
      nedostupnychDnu: skupina.dny.length - dostupnych,
      klikCistDal: dostupnych > 0 ? soucet : null,
    };
  });
}

function souctyZBodu(body: readonly BodCistDalDne[]): CistDalDnuSoucty {
  let soucet = 0;
  let dostupnych = 0;
  for (const bod of body) {
    if (bod.klikCistDal === null) {
      continue;
    }
    dostupnych += 1;
    soucet += bod.klikCistDal;
  }
  return { klikCistDal: dostupnych === 0 ? null : soucet };
}

function zmenaProcent(aktualni: number | null, predchozi: number | null): number | null {
  if (aktualni === null || predchozi === null || predchozi === 0) {
    return null;
  }
  return (100 * (aktualni - predchozi)) / predchozi;
}

function sestavitObdobi(
  blok: CistDalPoDnech | undefined,
  dnes: string,
  obdobi: MetrikyDnuObdobi,
): CistDalDnuObdobiPodklady {
  const poMesicich = obdobi === 365;
  const dny = oknoDnu(dnes, obdobi);
  const body = bodyZDnu(blok, dny, dnes, poMesicich);
  const soucty = souctyZBodu(body);
  const merenoOd = blok && KLIC_DNE.test(blok.merenoOd) ? blok.merenoOd : null;

  let predchoziOkno: { od: string; do: string } | null = null;
  let souctyPredchozi: CistDalDnuSoucty | null = null;
  let zmena: CistDalDnuSoucty | null = null;

  if (!poMesicich && oknoJeKompletni(blok, dny, dnes)) {
    const predchoziDny = oknoDnu(posunDen(dny[0] ?? dnes, -1), obdobi);
    if (oknoJeKompletni(blok, predchoziDny, dnes)) {
      predchoziOkno = {
        od: predchoziDny[0] ?? "",
        do: predchoziDny[predchoziDny.length - 1] ?? "",
      };
      souctyPredchozi = souctyZBodu(bodyZDnu(blok, predchoziDny, dnes, false));
      zmena = { klikCistDal: zmenaProcent(soucty.klikCistDal, souctyPredchozi.klikCistDal) };
    }
  }

  return {
    obdobi,
    rozliseni: poMesicich ? "mesic" : "den",
    merenoOd,
    okno: { od: dny[0] ?? "", do: dny[dny.length - 1] ?? "" },
    predchoziOkno,
    body,
    soucty,
    souctyPredchozi,
    zmenaProcent: zmena,
  };
}

/** Čtyři období. Bez bloku jsou dny prázdné, ne nulové. */
export function sestavitCistDalPoDnechGrafy(
  blok: CistDalPoDnech | undefined,
  referencniCas: Date = new Date(),
): CistDalPoDnechGrafy {
  const dnes = isoDenZData(dnesVPraze(referencniCas));
  const podklady = {} as CistDalPoDnechGrafy;
  for (const obdobi of METRIKY_DNU_OBDOBI) {
    podklady[obdobi] = sestavitObdobi(blok, dnes, obdobi);
  }
  return podklady;
}

export function prazdneGrafyCistDalPoDnech(
  referencniCas: Date = new Date(),
): CistDalPoDnechGrafy {
  return sestavitCistDalPoDnechGrafy(undefined, referencniCas);
}
