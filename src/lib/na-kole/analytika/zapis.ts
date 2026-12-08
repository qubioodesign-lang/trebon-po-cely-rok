import { BlobPreconditionFailedError } from "@/lib/blob-sit";
import { priraditOkamzik } from "./prirazeni";
import {
  ANALYTIKA_MAX_DOKLADU,
  ANALYTIKA_POKUSU_ZAPISU,
  prazdnyDenAnalytiky,
  prazdnyMesicAnalytiky,
  type DenAnalytiky,
  type MesicAnalytiky,
} from "./typy";
import {
  cistMesic,
  jeDokladNavstevy,
  jePrirustek,
  pricistDenSpolecne,
  pripocistDen,
  prirustekJePrazdny,
  type PrirustekDne,
} from "./validace";
import type { DenSpolecneAnalytiky } from "./typy";

/**
 * Čtyři výsledky čtení jednoho měsíce.
 * Chybějící soubor se při čtení nezakládá.
 * Poškozený obsah se nepřepisuje prázdným ani novým souhrnem.
 */
export type CteniMesice =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: MesicAnalytiky; etag: string }
  | { stav: "neplatny"; etag: string | null }
  | { stav: "nedostupne" };

export type AnalytikaIo = {
  nacist: (mesic: string) => Promise<CteniMesice>;
  ulozit: (mesic: string, dokument: MesicAnalytiky, etag: string | null) => Promise<{ etag: string }>;
};

export type VysledekZapisu =
  | {
      stav: "ulozeno";
      mesice: string[];
      dny: string[];
      opozdene: string[];
      etagy: Record<string, string>;
      uzPrijato?: true;
    }
  | {
      stav: "odmitnuto";
      duvod:
        | "budoucnost"
        | "neplatny-okamzik"
        | "neplatny-prirustek"
        | "prazdny"
        | "nezahajeno"
        | "pred-zahajenim";
    }
  | { stav: "neplatnyDokument"; mesic: string }
  | { stav: "nedostupne"; mesic: string }
  | { stav: "konflikt"; mesic: string }
  | {
      stav: "castecne";
      ulozeno: string[];
      opozdene: string[];
      problemy: { mesic: string; stav: "neplatnyDokument" | "nedostupne" | "konflikt" | "odmitnuto" }[];
    };

type PripravenyDen = {
  mesic: string;
  den: string;
  opozdene: boolean;
  prirustek: DenAnalytiky;
};

type VysledekMesice =
  | { stav: "ulozeno"; etag: string; uzPrijato?: true }
  | { stav: "neplatnyDokument" }
  | { stav: "nedostupne" }
  | { stav: "konflikt" }
  | { stav: "odmitnuto" };

function jeKonflikt(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

function klonovatDen(den: DenAnalytiky): DenAnalytiky {
  return JSON.parse(JSON.stringify(den)) as DenAnalytiky;
}

function seraditDny(dny: Record<string, DenAnalytiky>): Record<string, DenAnalytiky> {
  const serazene: Record<string, DenAnalytiky> = {};
  for (const klic of Object.keys(dny).sort()) {
    const den = dny[klic];
    if (den) serazene[klic] = den;
  }
  return serazene;
}

async function bezpecneNacist(io: AnalytikaIo, mesic: string): Promise<CteniMesice> {
  try {
    const cteni = await io.nacist(mesic);
    if (cteni.stav === "platny" && cteni.etag.trim() === "") return { stav: "nedostupne" };
    if (cteni.stav === "platny") {
      const overeny = cistMesic(cteni.dokument, mesic);
      if (!overeny) return { stav: "neplatny", etag: cteni.etag };
      return { stav: "platny", dokument: overeny, etag: cteni.etag };
    }
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

function pripravit(polozky: readonly PrirustekDne[], ted: Date): PripravenyDen[] | VysledekZapisu {
  if (polozky.length === 0) return { stav: "odmitnuto", duvod: "prazdny" };
  const pripravene: PripravenyDen[] = [];
  for (const polozka of polozky) {
    if (!jePrirustek(polozka)) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
    const { okamzik: _okamzik, ...prirustek } = polozka;
    if (prirustekJePrazdny(prirustek)) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
    const prirazeni = priraditOkamzik(polozka.okamzik, ted);
    if (!prirazeni.ok) return { stav: "odmitnuto", duvod: prirazeni.duvod };
    pripravene.push({
      mesic: prirazeni.mesic,
      den: prirazeni.den,
      opozdene: prirazeni.opozdene,
      prirustek,
    });
  }
  return pripravene;
}

function doplnitDoklad(dokument: MesicAnalytiky, doklad: string | undefined): boolean {
  if (!doklad) return true;
  const seznam = dokument.prijateDoklady ?? [];
  if (seznam.includes(doklad)) return false;
  const dalsi = [...seznam, doklad];
  while (dalsi.length > ANALYTIKA_MAX_DOKLADU) dalsi.shift();
  dokument.prijateDoklady = dalsi;
  return true;
}

async function zapsatMesic(
  io: AnalytikaIo,
  mesic: string,
  polozky: readonly PripravenyDen[],
  doklad?: string,
  spolecne?: DenSpolecneAnalytiky,
): Promise<VysledekMesice> {
  for (let pokus = 1; pokus <= ANALYTIKA_POKUSU_ZAPISU; pokus += 1) {
    const cteni = await bezpecneNacist(io, mesic);
    if (cteni.stav === "nedostupne") return { stav: "nedostupne" };
    if (cteni.stav === "neplatny") return { stav: "neplatnyDokument" };
    if (
      doklad &&
      cteni.stav === "platny" &&
      (cteni.dokument.prijateDoklady ?? []).includes(doklad)
    ) {
      return { stav: "ulozeno", etag: cteni.etag, uzPrijato: true };
    }

    const dokument =
      cteni.stav === "platny"
        ? {
            ...cteni.dokument,
            dny: { ...cteni.dokument.dny },
            ...(cteni.dokument.prijateDoklady
              ? { prijateDoklady: [...cteni.dokument.prijateDoklady] }
              : {}),
            ...(cteni.dokument.spolecne
              ? { spolecne: { dny: { ...cteni.dokument.spolecne.dny } } }
              : {}),
          }
        : prazdnyMesicAnalytiky(mesic);

    for (const polozka of polozky) {
      const ulozeny = dokument.dny[polozka.den];
      const zaklad = ulozeny ? klonovatDen(ulozeny) : prazdnyDenAnalytiky();
      const soucet = pripocistDen(zaklad, polozka.prirustek);
      if (!soucet) return { stav: "odmitnuto" };
      dokument.dny[polozka.den] = soucet;
    }
    if (spolecne) {
      const denStinu = polozky.length === 1 ? polozky[0]?.den : undefined;
      if (!denStinu) return { stav: "odmitnuto" };
      const soucetSpolecne = pricistDenSpolecne(dokument.spolecne?.dny[denStinu] ?? null, spolecne);
      if (!soucetSpolecne) return { stav: "odmitnuto" };
      dokument.spolecne = {
        dny: { ...(dokument.spolecne?.dny ?? {}), [denStinu]: soucetSpolecne },
      };
    }
    if (!doplnitDoklad(dokument, doklad)) return { stav: "odmitnuto" };
    dokument.dny = seraditDny(dokument.dny);
    const overeny = cistMesic(dokument, mesic);
    if (!overeny) return { stav: "odmitnuto" };

    try {
      const ulozeno = await io.ulozit(mesic, overeny, cteni.stav === "platny" ? cteni.etag : null);
      if (ulozeno.etag.trim() === "") return { stav: "nedostupne" };
      return { stav: "ulozeno", etag: ulozeno.etag };
    } catch (error) {
      if (jeKonflikt(error)) continue;
      return { stav: "nedostupne" };
    }
  }
  return { stav: "konflikt" };
}

/**
 * Zapíše denní přírůstky. Každý měsíc se čte a přepisuje zvlášť.
 * Neplatná položka zastaví celou dávku dřív, než se otevře úložiště.
 */
export async function zapsatPrirustky(
  io: AnalytikaIo,
  polozky: readonly PrirustekDne[],
  ted: Date,
  doklad?: string,
  spolecne?: DenSpolecneAnalytiky,
): Promise<VysledekZapisu> {
  if (doklad !== undefined && (!jeDokladNavstevy(doklad) || polozky.length !== 1)) {
    return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
  }
  if (spolecne && !pricistDenSpolecne(null, spolecne)) {
    return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
  }
  const pripravene = pripravit(polozky, ted);
  if (!Array.isArray(pripravene)) return pripravene;
  if (spolecne && pripravene.length !== 1) {
    return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
  }

  const podleMesice = new Map<string, PripravenyDen[]>();
  for (const polozka of pripravene) {
    const seznam = podleMesice.get(polozka.mesic) ?? [];
    seznam.push(polozka);
    podleMesice.set(polozka.mesic, seznam);
  }

  const mesice = [...podleMesice.keys()].sort();
  const etagy: Record<string, string> = {};
  const ulozeno: string[] = [];
  const opozdene: string[] = [];
  const problemy: {
    mesic: string;
    stav: "neplatnyDokument" | "nedostupne" | "konflikt" | "odmitnuto";
  }[] = [];

  for (const mesic of mesice) {
    const vysledek = await zapsatMesic(
      io,
      mesic,
      podleMesice.get(mesic) ?? [],
      doklad,
      spolecne,
    );
    if (vysledek.stav === "ulozeno") {
      ulozeno.push(mesic);
      etagy[mesic] = vysledek.etag;
      if (vysledek.uzPrijato) {
        return {
          stav: "ulozeno",
          mesice: ulozeno,
          dny: pripravene.map((polozka) => polozka.den),
          opozdene,
          etagy,
          uzPrijato: true,
        };
      }
      for (const polozka of podleMesice.get(mesic) ?? []) {
        if (polozka.opozdene) opozdene.push(polozka.den);
      }
      continue;
    }
    problemy.push({ mesic, stav: vysledek.stav });
  }

  const dny = pripravene.map((polozka) => polozka.den);
  if (problemy.length === 0) {
    return { stav: "ulozeno", mesice: ulozeno, dny, opozdene, etagy };
  }
  if (mesice.length === 1) {
    const problem = problemy[0];
    if (!problem) return { stav: "nedostupne", mesic: mesice[0] ?? "" };
    if (problem.stav === "odmitnuto") return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
    return { stav: problem.stav, mesic: problem.mesic };
  }
  return { stav: "castecne", ulozeno, opozdene, problemy };
}

export async function zapsatPrirustek(
  io: AnalytikaIo,
  prirustek: PrirustekDne,
  ted: Date,
  doklad?: string,
  spolecne?: DenSpolecneAnalytiky | null,
): Promise<VysledekZapisu> {
  return zapsatPrirustky(io, [prirustek], ted, doklad, spolecne ?? undefined);
}

/**
 * Přičte společné denní součty do stejného měsíčního souboru.
 * Prázdné datum zahájení ani den před ním úložiště neotevře.
 * Návštěvy části NA KOLE v poli dny nemění.
 */
export async function zapsatSpolecnyPrirustek(
  io: AnalytikaIo,
  vstup: { okamzik: Date; den: DenSpolecneAnalytiky },
  ted: Date,
  zahajeni: string | null,
  doklad?: string,
): Promise<VysledekZapisu> {
  if (zahajeni === null) return { stav: "odmitnuto", duvod: "nezahajeno" };
  if (doklad !== undefined && !jeDokladNavstevy(doklad)) {
    return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
  }
  const den = pricistDenSpolecne(null, vstup.den);
  if (!den) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
  const prirazeni = priraditOkamzik(vstup.okamzik, ted);
  if (!prirazeni.ok) return { stav: "odmitnuto", duvod: prirazeni.duvod };
  if (prirazeni.den < zahajeni) return { stav: "odmitnuto", duvod: "pred-zahajenim" };

  for (let pokus = 1; pokus <= ANALYTIKA_POKUSU_ZAPISU; pokus += 1) {
    const cteni = await bezpecneNacist(io, prirazeni.mesic);
    if (cteni.stav === "nedostupne") return { stav: "nedostupne", mesic: prirazeni.mesic };
    if (cteni.stav === "neplatny") return { stav: "neplatnyDokument", mesic: prirazeni.mesic };
    if (doklad && cteni.stav === "platny" && (cteni.dokument.prijateDoklady ?? []).includes(doklad)) {
      return {
        stav: "ulozeno",
        mesice: [prirazeni.mesic],
        dny: [prirazeni.den],
        opozdene: [],
        etagy: { [prirazeni.mesic]: cteni.etag },
        uzPrijato: true,
      };
    }

    const dokument =
      cteni.stav === "platny"
        ? {
            ...cteni.dokument,
            dny: { ...cteni.dokument.dny },
            ...(cteni.dokument.prijateDoklady
              ? { prijateDoklady: [...cteni.dokument.prijateDoklady] }
              : {}),
            ...(cteni.dokument.spolecne
              ? { spolecne: { dny: { ...cteni.dokument.spolecne.dny } } }
              : {}),
          }
        : prazdnyMesicAnalytiky(prirazeni.mesic);

    const soucet = pricistDenSpolecne(dokument.spolecne?.dny[prirazeni.den] ?? null, den);
    if (!soucet) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
    dokument.spolecne = {
      dny: { ...(dokument.spolecne?.dny ?? {}), [prirazeni.den]: soucet },
    };
    if (!doplnitDoklad(dokument, doklad)) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };
    const overeny = cistMesic(dokument, prirazeni.mesic);
    if (!overeny) return { stav: "odmitnuto", duvod: "neplatny-prirustek" };

    try {
      const ulozeno = await io.ulozit(prirazeni.mesic, overeny, cteni.stav === "platny" ? cteni.etag : null);
      if (ulozeno.etag.trim() === "") return { stav: "nedostupne", mesic: prirazeni.mesic };
      return {
        stav: "ulozeno",
        mesice: [prirazeni.mesic],
        dny: [prirazeni.den],
        opozdene: prirazeni.opozdene ? [prirazeni.den] : [],
        etagy: { [prirazeni.mesic]: ulozeno.etag },
      };
    } catch (error) {
      if (jeKonflikt(error)) continue;
      return { stav: "nedostupne", mesic: prirazeni.mesic };
    }
  }
  return { stav: "konflikt", mesic: prirazeni.mesic };
}
