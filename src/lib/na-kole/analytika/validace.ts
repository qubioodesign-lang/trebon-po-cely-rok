import { BRANA_ANALYTIKA_POHLEDY } from "@/lib/brana/analytika/model";
import type { RozhodnutiSpolecneNavstevy } from "./spolecna-navsteva";
import {
  ANALYTIKA_CAST,
  ANALYTIKA_MAX_DOKLADU,
  ANALYTIKA_OBLASTI,
  ANALYTIKA_PASMO,
  ANALYTIKA_POHLEDY,
  ANALYTIKA_VERZE,
  ANALYTIKA_ZARIZENI,
  ANALYTIKA_ZDROJE,
  prazdnyDenAnalytiky,
  type DenAnalytiky,
  type DenSpolecneAnalytiky,
  type DvojicePohledu,
  type MesicAnalytiky,
  type OblastAnalytiky,
  type PohledAnalytiky,
  type PruchodPohledu,
  type SpolecneMesice,
  type ZarizeniAnalytiky,
  type ZdrojAnalytiky,
} from "./typy";
import { jeKalendarniMesic, mesicDne } from "./prirazeni";

export type CastecnyDen = {
  navstevy?: number;
  novi?: number;
  vracejici?: number;
  spusteni?: { ikona?: number; prohlizec?: number };
  zarizeni?: Partial<Record<ZarizeniAnalytiky, number>>;
  oblast?: Partial<Record<OblastAnalytiky, number>>;
  pohledy?: Partial<Record<PohledAnalytiky, Partial<DvojicePohledu>>>;
  prochazeni?: Partial<Record<PohledAnalytiky, Partial<PruchodPohledu>>>;
  dobaSetrvaniSoucetMs?: number;
  dobaSetrvaniPocet?: number;
  sdileniKlik?: number;
  zdroje?: Partial<Record<ZdrojAnalytiky, number>>;
  qrDesktop?: number;
  spendlikKlik?: number;
  nakouknout?: number;
  plochaZobrazeni?: number;
  plochaKlik?: number;
  plochaZavreni?: number;
};

export type PrirustekDne = DenAnalytiky & { okamzik: Date };

function nezaporne(hodnota: unknown): hodnota is number {
  return typeof hodnota === "number" && Number.isSafeInteger(hodnota) && hodnota >= 0;
}

function stejneKlice(objekt: object, klice: readonly string[]): boolean {
  const nalezene = Object.keys(objekt);
  return nalezene.length === klice.length && klice.every((klic) => nalezene.includes(klic));
}

function secist(puvodni: number, prirustek: number): number | null {
  const soucet = puvodni + prirustek;
  if (!Number.isSafeInteger(soucet) || soucet < 0) return null;
  return soucet;
}

function soucetHodnot(zaznam: Record<string, number>): number {
  return Object.values(zaznam).reduce((soucet, hodnota) => soucet + hodnota, 0);
}

export function denDavaSmysl(den: DenAnalytiky): boolean {
  if (den.novi + den.vracejici > den.navstevy) return false;
  if (den.spusteni.ikona + den.spusteni.prohlizec > den.navstevy) return false;
  if (soucetHodnot(den.zarizeni) > den.navstevy) return false;
  if (soucetHodnot(den.oblast) > den.navstevy) return false;
  if (soucetHodnot(den.zdroje) > den.navstevy) return false;
  if (den.qrDesktop > den.zdroje.qr) return false;
  for (const pohled of ANALYTIKA_POHLEDY) {
    if (den.prochazeni[pohled].konec > den.prochazeni[pohled].delsi) return false;
  }
  return true;
}

function cistDvojici(raw: unknown): DvojicePohledu | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (!stejneKlice(zdroj, ["prvni", "dalsi"])) return null;
  if (!nezaporne(zdroj.prvni) || !nezaporne(zdroj.dalsi)) return null;
  return { prvni: zdroj.prvni, dalsi: zdroj.dalsi };
}

function cistPruchod(raw: unknown): PruchodPohledu | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (!stejneKlice(zdroj, ["delsi", "konec"])) return null;
  if (!nezaporne(zdroj.delsi) || !nezaporne(zdroj.konec)) return null;
  return { delsi: zdroj.delsi, konec: zdroj.konec };
}

function cistMapu<T extends string>(
  raw: unknown,
  klice: readonly T[],
): Record<T, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (!stejneKlice(zdroj, klice)) return null;
  const vysledek = {} as Record<T, number>;
  for (const klic of klice) {
    if (!nezaporne(zdroj[klic])) return null;
    vysledek[klic] = zdroj[klic] as number;
  }
  return vysledek;
}

export function cistDen(raw: unknown, povolitPozdejsiKonec = false): DenAnalytiky | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  const klice = [
    "navstevy",
    "novi",
    "vracejici",
    "spusteni",
    "zarizeni",
    "oblast",
    "pohledy",
    "prochazeni",
    "dobaSetrvaniSoucetMs",
    "dobaSetrvaniPocet",
    "sdileniKlik",
    "zdroje",
    "qrDesktop",
    "spendlikKlik",
    "nakouknout",
    "plochaZobrazeni",
    "plochaKlik",
    "plochaZavreni",
  ];
  if (!stejneKlice(zdroj, klice)) return null;
  if (
    !nezaporne(zdroj.navstevy) ||
    !nezaporne(zdroj.novi) ||
    !nezaporne(zdroj.vracejici) ||
    !nezaporne(zdroj.dobaSetrvaniSoucetMs) ||
    !nezaporne(zdroj.dobaSetrvaniPocet) ||
    !nezaporne(zdroj.sdileniKlik) ||
    !nezaporne(zdroj.qrDesktop) ||
    !nezaporne(zdroj.spendlikKlik) ||
    !nezaporne(zdroj.nakouknout) ||
    !nezaporne(zdroj.plochaZobrazeni) ||
    !nezaporne(zdroj.plochaKlik) ||
    !nezaporne(zdroj.plochaZavreni)
  ) {
    return null;
  }

  if (!zdroj.spusteni || typeof zdroj.spusteni !== "object" || Array.isArray(zdroj.spusteni)) {
    return null;
  }
  const spusteni = zdroj.spusteni as Record<string, unknown>;
  if (!stejneKlice(spusteni, ["ikona", "prohlizec"])) return null;
  if (!nezaporne(spusteni.ikona) || !nezaporne(spusteni.prohlizec)) return null;

  const zarizeni = cistMapu(zdroj.zarizeni, ANALYTIKA_ZARIZENI);
  const oblast = cistMapu(zdroj.oblast, ANALYTIKA_OBLASTI);
  const zdroje = cistMapu(zdroj.zdroje, ANALYTIKA_ZDROJE);
  if (!zarizeni || !oblast || !zdroje) return null;
  if (!zdroj.pohledy || typeof zdroj.pohledy !== "object" || Array.isArray(zdroj.pohledy)) {
    return null;
  }
  if (!zdroj.prochazeni || typeof zdroj.prochazeni !== "object" || Array.isArray(zdroj.prochazeni)) {
    return null;
  }
  const pohledyZdroj = zdroj.pohledy as Record<string, unknown>;
  const prochazeniZdroj = zdroj.prochazeni as Record<string, unknown>;
  if (!stejneKlice(pohledyZdroj, ANALYTIKA_POHLEDY) || !stejneKlice(prochazeniZdroj, ANALYTIKA_POHLEDY)) {
    return null;
  }

  const pohledy = {} as Record<PohledAnalytiky, DvojicePohledu>;
  const prochazeni = {} as Record<PohledAnalytiky, PruchodPohledu>;
  for (const pohled of ANALYTIKA_POHLEDY) {
    const dvojice = cistDvojici(pohledyZdroj[pohled]);
    const pruchod = cistPruchod(prochazeniZdroj[pohled]);
    if (!dvojice || !pruchod) return null;
    pohledy[pohled] = dvojice;
    prochazeni[pohled] = pruchod;
  }

  const den: DenAnalytiky = {
    navstevy: zdroj.navstevy,
    novi: zdroj.novi,
    vracejici: zdroj.vracejici,
    spusteni: { ikona: spusteni.ikona, prohlizec: spusteni.prohlizec },
    zarizeni,
    oblast,
    pohledy,
    prochazeni,
    dobaSetrvaniSoucetMs: zdroj.dobaSetrvaniSoucetMs,
    dobaSetrvaniPocet: zdroj.dobaSetrvaniPocet,
    sdileniKlik: zdroj.sdileniKlik,
    zdroje,
    qrDesktop: zdroj.qrDesktop,
    spendlikKlik: zdroj.spendlikKlik,
    nakouknout: zdroj.nakouknout,
    plochaZobrazeni: zdroj.plochaZobrazeni,
    plochaKlik: zdroj.plochaKlik,
    plochaZavreni: zdroj.plochaZavreni,
  };
  if (denDavaSmysl(den)) return den;
  // Konec scrollování přichází až po delším seznamu. Přírůstek sám
  // poměr nesplní; součet uloženého dne ho dál odmítne, když delší seznam chybí.
  if (!povolitPozdejsiKonec) return null;
  const bezKonce: DenAnalytiky = {
    ...den,
    prochazeni: {
      dnes: { delsi: den.prochazeni.dnes.delsi, konec: 0 },
      zitra: { delsi: den.prochazeni.zitra.delsi, konec: 0 },
      vikend: { delsi: den.prochazeni.vikend.delsi, konec: 0 },
      tyden: { delsi: den.prochazeni.tyden.delsi, konec: 0 },
    },
  };
  return denDavaSmysl(bezKonce) ? den : null;
}

export function jeDokladNavstevy(hodnota: unknown): hodnota is string {
  return typeof hodnota === "string" && /^[a-f0-9]{16}$/.test(hodnota);
}

function cistDoklady(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length > ANALYTIKA_MAX_DOKLADU) return null;
  const doklady: string[] = [];
  for (const polozka of raw) {
    if (!jeDokladNavstevy(polozka) || doklady.includes(polozka)) return null;
    doklady.push(polozka);
  }
  return doklady;
}

export function cistMesic(raw: unknown, ocekavanyMesic?: string): MesicAnalytiky | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  const povolene = ["verze", "cast", "casovePasmo", "mesic", "dny", "prijateDoklady", "spolecne"];
  const nalezene = Object.keys(zdroj);
  if (!["verze", "cast", "casovePasmo", "mesic", "dny"].every((klic) => nalezene.includes(klic))) {
    return null;
  }
  if (nalezene.some((klic) => !povolene.includes(klic))) return null;
  if (zdroj.verze !== ANALYTIKA_VERZE || zdroj.cast !== ANALYTIKA_CAST) return null;
  if (zdroj.casovePasmo !== ANALYTIKA_PASMO || typeof zdroj.mesic !== "string") return null;
  if (!jeKalendarniMesic(zdroj.mesic)) return null;
  if (ocekavanyMesic !== undefined && zdroj.mesic !== ocekavanyMesic) return null;
  if (!zdroj.dny || typeof zdroj.dny !== "object" || Array.isArray(zdroj.dny)) return null;

  const dnyZdroj = zdroj.dny as Record<string, unknown>;
  const klice = Object.keys(dnyZdroj);
  const dny: Record<string, DenAnalytiky> = {};
  for (const klic of klice.sort()) {
    if (mesicDne(klic) !== zdroj.mesic) return null;
    const den = cistDen(dnyZdroj[klic]);
    if (!den) return null;
    dny[klic] = den;
  }

  const doklady = zdroj.prijateDoklady === undefined ? undefined : cistDoklady(zdroj.prijateDoklady);
  if (zdroj.prijateDoklady !== undefined && !doklady) return null;
  const spolecne = zdroj.spolecne === undefined ? undefined : cistSpolecne(zdroj.spolecne, zdroj.mesic);
  if (zdroj.spolecne !== undefined && !spolecne) return null;
  if (klice.length === 0 && !spolecne) return null;

  return {
    verze: ANALYTIKA_VERZE,
    cast: ANALYTIKA_CAST,
    casovePasmo: ANALYTIKA_PASMO,
    mesic: zdroj.mesic,
    dny,
    ...(doklady && doklady.length > 0 ? { prijateDoklady: doklady } : {}),
    ...(spolecne ? { spolecne } : {}),
  };
}

export function prirustekJePrazdny(den: DenAnalytiky): boolean {
  return JSON.stringify(den) === JSON.stringify(prazdnyDenAnalytiky());
}

export function sestavitPrirustek(okamzik: Date, zmeny: CastecnyDen = {}): PrirustekDne {
  const den = prazdnyDenAnalytiky();
  if (zmeny.navstevy !== undefined) den.navstevy = zmeny.navstevy;
  if (zmeny.novi !== undefined) den.novi = zmeny.novi;
  if (zmeny.vracejici !== undefined) den.vracejici = zmeny.vracejici;
  if (zmeny.spusteni?.ikona !== undefined) den.spusteni.ikona = zmeny.spusteni.ikona;
  if (zmeny.spusteni?.prohlizec !== undefined) den.spusteni.prohlizec = zmeny.spusteni.prohlizec;
  for (const klic of ANALYTIKA_ZARIZENI) {
    const hodnota = zmeny.zarizeni?.[klic];
    if (hodnota !== undefined) den.zarizeni[klic] = hodnota;
  }
  for (const klic of ANALYTIKA_OBLASTI) {
    const hodnota = zmeny.oblast?.[klic];
    if (hodnota !== undefined) den.oblast[klic] = hodnota;
  }
  for (const pohled of ANALYTIKA_POHLEDY) {
    const dvojice = zmeny.pohledy?.[pohled];
    if (dvojice?.prvni !== undefined) den.pohledy[pohled].prvni = dvojice.prvni;
    if (dvojice?.dalsi !== undefined) den.pohledy[pohled].dalsi = dvojice.dalsi;
    const pruchod = zmeny.prochazeni?.[pohled];
    if (pruchod?.delsi !== undefined) den.prochazeni[pohled].delsi = pruchod.delsi;
    if (pruchod?.konec !== undefined) den.prochazeni[pohled].konec = pruchod.konec;
  }
  if (zmeny.dobaSetrvaniSoucetMs !== undefined) den.dobaSetrvaniSoucetMs = zmeny.dobaSetrvaniSoucetMs;
  if (zmeny.dobaSetrvaniPocet !== undefined) den.dobaSetrvaniPocet = zmeny.dobaSetrvaniPocet;
  if (zmeny.sdileniKlik !== undefined) den.sdileniKlik = zmeny.sdileniKlik;
  for (const klic of ANALYTIKA_ZDROJE) {
    const hodnota = zmeny.zdroje?.[klic];
    if (hodnota !== undefined) den.zdroje[klic] = hodnota;
  }
  if (zmeny.qrDesktop !== undefined) den.qrDesktop = zmeny.qrDesktop;
  if (zmeny.spendlikKlik !== undefined) den.spendlikKlik = zmeny.spendlikKlik;
  if (zmeny.nakouknout !== undefined) den.nakouknout = zmeny.nakouknout;
  if (zmeny.plochaZobrazeni !== undefined) den.plochaZobrazeni = zmeny.plochaZobrazeni;
  if (zmeny.plochaKlik !== undefined) den.plochaKlik = zmeny.plochaKlik;
  if (zmeny.plochaZavreni !== undefined) den.plochaZavreni = zmeny.plochaZavreni;
  return { okamzik, ...den };
}

export function jePrirustek(hodnota: PrirustekDne): boolean {
  if (!(hodnota.okamzik instanceof Date) || Number.isNaN(hodnota.okamzik.getTime())) return false;
  const { okamzik: _okamzik, ...den } = hodnota;
  return cistDen(den, true) !== null;
}

export function pripocistDen(zaklad: DenAnalytiky, prirustek: DenAnalytiky): DenAnalytiky | null {
  const dalsi = prazdnyDenAnalytiky();
  const navstevy = secist(zaklad.navstevy, prirustek.navstevy);
  const novi = secist(zaklad.novi, prirustek.novi);
  const vracejici = secist(zaklad.vracejici, prirustek.vracejici);
  const ikona = secist(zaklad.spusteni.ikona, prirustek.spusteni.ikona);
  const prohlizec = secist(zaklad.spusteni.prohlizec, prirustek.spusteni.prohlizec);
  const doba = secist(zaklad.dobaSetrvaniSoucetMs, prirustek.dobaSetrvaniSoucetMs);
  const dobaPocet = secist(zaklad.dobaSetrvaniPocet, prirustek.dobaSetrvaniPocet);
  const sdileni = secist(zaklad.sdileniKlik, prirustek.sdileniKlik);
  const qrDesktop = secist(zaklad.qrDesktop, prirustek.qrDesktop);
  const spendlik = secist(zaklad.spendlikKlik, prirustek.spendlikKlik);
  const nakouknout = secist(zaklad.nakouknout, prirustek.nakouknout);
  const plochaZobrazeni = secist(zaklad.plochaZobrazeni, prirustek.plochaZobrazeni);
  const plochaKlik = secist(zaklad.plochaKlik, prirustek.plochaKlik);
  const plochaZavreni = secist(zaklad.plochaZavreni, prirustek.plochaZavreni);
  if (
    navstevy === null ||
    novi === null ||
    vracejici === null ||
    ikona === null ||
    prohlizec === null ||
    doba === null ||
    dobaPocet === null ||
    sdileni === null ||
    qrDesktop === null ||
    spendlik === null ||
    nakouknout === null ||
    plochaZobrazeni === null ||
    plochaKlik === null ||
    plochaZavreni === null
  ) {
    return null;
  }

  dalsi.navstevy = navstevy;
  dalsi.novi = novi;
  dalsi.vracejici = vracejici;
  dalsi.spusteni = { ikona, prohlizec };
  dalsi.dobaSetrvaniSoucetMs = doba;
  dalsi.dobaSetrvaniPocet = dobaPocet;
  dalsi.sdileniKlik = sdileni;
  dalsi.qrDesktop = qrDesktop;
  dalsi.spendlikKlik = spendlik;
  dalsi.nakouknout = nakouknout;
  dalsi.plochaZobrazeni = plochaZobrazeni;
  dalsi.plochaKlik = plochaKlik;
  dalsi.plochaZavreni = plochaZavreni;

  for (const klic of ANALYTIKA_ZARIZENI) {
    const hodnota = secist(zaklad.zarizeni[klic], prirustek.zarizeni[klic]);
    if (hodnota === null) return null;
    dalsi.zarizeni[klic] = hodnota;
  }
  for (const klic of ANALYTIKA_OBLASTI) {
    const hodnota = secist(zaklad.oblast[klic], prirustek.oblast[klic]);
    if (hodnota === null) return null;
    dalsi.oblast[klic] = hodnota;
  }
  for (const klic of ANALYTIKA_ZDROJE) {
    const hodnota = secist(zaklad.zdroje[klic], prirustek.zdroje[klic]);
    if (hodnota === null) return null;
    dalsi.zdroje[klic] = hodnota;
  }
  for (const pohled of ANALYTIKA_POHLEDY) {
    const prvni = secist(zaklad.pohledy[pohled].prvni, prirustek.pohledy[pohled].prvni);
    const dalsiPohled = secist(zaklad.pohledy[pohled].dalsi, prirustek.pohledy[pohled].dalsi);
    const delsi = secist(zaklad.prochazeni[pohled].delsi, prirustek.prochazeni[pohled].delsi);
    const konec = secist(zaklad.prochazeni[pohled].konec, prirustek.prochazeni[pohled].konec);
    if (prvni === null || dalsiPohled === null || delsi === null || konec === null) return null;
    dalsi.pohledy[pohled] = { prvni, dalsi: dalsiPohled };
    dalsi.prochazeni[pohled] = { delsi, konec };
  }

  return denDavaSmysl(dalsi) ? dalsi : null;
}

type Uzel = { readonly [klic: string]: Uzel | "cislo" };

function mapaCisel(klice: readonly string[]): Uzel {
  const uzel: Record<string, Uzel | "cislo"> = {};
  for (const klic of klice) uzel[klic] = "cislo";
  return uzel;
}

function dvojice(prvni: string, druhy: string): Uzel {
  return { [prvni]: "cislo", [druhy]: "cislo" };
}

function podleKlicu(klice: readonly string[], vnitrni: Uzel): Uzel {
  const uzel: Record<string, Uzel | "cislo"> = {};
  for (const klic of klice) uzel[klic] = vnitrni;
  return uzel;
}

const SCHEMA_DNE: Uzel = {
  celkem: "cislo",
  casti: mapaCisel(["mesto", "kolo"]),
  prechody: mapaCisel(["mesto-kolo", "kolo-mesto"]),
  novi: "cislo",
  vracejici: "cislo",
  spusteni: mapaCisel(["ikona", "prohlizec"]),
  zarizeni: mapaCisel(ANALYTIKA_ZARIZENI),
  oblast: mapaCisel(ANALYTIKA_OBLASTI),
  zdroje: mapaCisel(ANALYTIKA_ZDROJE),
  qrDesktop: "cislo",
  pohledy: {
    mesto: podleKlicu(BRANA_ANALYTIKA_POHLEDY, dvojice("prvni", "dalsi")),
    kolo: podleKlicu(ANALYTIKA_POHLEDY, dvojice("prvni", "dalsi")),
  },
  prochazeni: {
    mesto: podleKlicu(BRANA_ANALYTIKA_POHLEDY, dvojice("delsi", "konec")),
    kolo: podleKlicu(ANALYTIKA_POHLEDY, dvojice("delsi", "konec")),
  },
  setrvani: {
    mesto: mapaCisel(["soucetMs", "pocet"]),
    kolo: mapaCisel(["soucetMs", "pocet"]),
    navstevy: "cislo",
  },
  sdileniKlik: mapaCisel(["mesto", "kolo"]),
  nakouknout: "cislo",
  proklikTrebon: "cislo",
  spendlikKlik: "cislo",
  plocha: {
    mesto: mapaCisel(["zobrazeni", "klik", "zavreni"]),
    kolo: mapaCisel(["zobrazeni", "klik", "zavreni"]),
  },
};

function cistUzel(raw: unknown, schema: Uzel | "cislo"): unknown | null {
  if (schema === "cislo") return nezaporne(raw) ? raw : null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  const vysledek: Record<string, unknown> = {};
  for (const klic of Object.keys(zdroj)) {
    const dalsi = schema[klic];
    if (!dalsi) return null;
    const hodnota = cistUzel(zdroj[klic], dalsi);
    if (hodnota === null) return null;
    vysledek[klic] = hodnota;
  }
  if (!maCislo(vysledek)) return null;
  return vysledek;
}

function maCislo(raw: unknown): boolean {
  if (typeof raw === "number") return true;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  return Object.values(raw as Record<string, unknown>).some((hodnota) => maCislo(hodnota));
}

function cistDenSpolecne(raw: unknown): DenSpolecneAnalytiky | null {
  const den = cistUzel(raw, SCHEMA_DNE);
  if (!den || typeof den !== "object" || Array.isArray(den) || !maCislo(den)) return null;
  return den as DenSpolecneAnalytiky;
}

function cistSpolecne(raw: unknown, mesic: string): SpolecneMesice | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const zdroj = raw as Record<string, unknown>;
  if (Object.keys(zdroj).some((klic) => klic !== "dny")) return null;
  if (!zdroj.dny || typeof zdroj.dny !== "object" || Array.isArray(zdroj.dny)) return null;
  const dnyZdroj = zdroj.dny as Record<string, unknown>;
  const klice = Object.keys(dnyZdroj);
  if (klice.length === 0) return null;
  const dny: Record<string, DenSpolecneAnalytiky> = {};
  for (const klic of klice.sort()) {
    if (mesicDne(klic) !== mesic) return null;
    const den = cistDenSpolecne(dnyZdroj[klic]);
    if (!den) return null;
    dny[klic] = den;
  }
  return { dny };
}

function pricistUzel(zaklad: unknown, pridavek: unknown, schema: Uzel | "cislo"): unknown | null {
  if (schema === "cislo") {
    if (typeof zaklad !== "number") return typeof pridavek === "number" ? pridavek : null;
    if (typeof pridavek !== "number") return zaklad;
    return secist(zaklad, pridavek);
  }
  const levy = zaklad && typeof zaklad === "object" && !Array.isArray(zaklad) ? (zaklad as Record<string, unknown>) : {};
  const pravy =
    pridavek && typeof pridavek === "object" && !Array.isArray(pridavek) ? (pridavek as Record<string, unknown>) : {};
  const vysledek: Record<string, unknown> = {};
  for (const klic of Object.keys(schema)) {
    if (levy[klic] === undefined && pravy[klic] === undefined) continue;
    const hodnota = pricistUzel(levy[klic], pravy[klic], schema[klic] ?? "cislo");
    if (hodnota === null) return null;
    vysledek[klic] = hodnota;
  }
  return vysledek;
}

export function pricistDenSpolecne(
  zaklad: DenSpolecneAnalytiky | null,
  pridavek: DenSpolecneAnalytiky,
): DenSpolecneAnalytiky | null {
  const overeny = cistDenSpolecne(pridavek);
  if (!overeny) return null;
  const soucet = pricistUzel(zaklad ?? {}, overeny, SCHEMA_DNE);
  if (!soucet || typeof soucet !== "object" || Array.isArray(soucet) || !maCislo(soucet)) return null;
  return soucet as DenSpolecneAnalytiky;
}

export function prirustekZeSpolecnehoRozhodnuti(
  rozhodnuti: RozhodnutiSpolecneNavstevy,
): DenSpolecneAnalytiky | null {
  const den: DenSpolecneAnalytiky = {};
  if (rozhodnuti.celkem) den.celkem = 1;
  if (rozhodnuti.navstevnik === "novy") den.novi = 1;
  if (rozhodnuti.navstevnik === "vracejici") den.vracejici = 1;
  if (rozhodnuti.cast && (rozhodnuti.stav.posledni === "mesto" || rozhodnuti.stav.posledni === "kolo")) {
    den.casti = { [rozhodnuti.stav.posledni]: 1 };
  }
  if (rozhodnuti.prechod) den.prechody = { [rozhodnuti.prechod]: 1 };
  return maCislo(den) ? den : null;
}

export function kliceSpolecnychUkazatelu(schema: Uzel | "cislo" = SCHEMA_DNE, predpona = ""): string[] {
  if (schema === "cislo") return predpona === "" ? [] : [predpona];
  const klice: string[] = [];
  for (const klic of Object.keys(schema)) {
    const cesta = predpona === "" ? klic : `${predpona}.${klic}`;
    const dalsi = schema[klic];
    if (dalsi) klice.push(...kliceSpolecnychUkazatelu(dalsi, cesta));
  }
  return klice;
}

export type PodkladSpolecnehoMesice =
  | { stav: "neexistuje" }
  | { stav: "nedostupne" }
  | { stav: "neplatny" }
  | { stav: "platny"; dny: Record<string, DenSpolecneAnalytiky> };

export type StavSpolecneHodnoty =
  | { stav: "nezahajeno" }
  | { stav: "nedostupne" }
  | { stav: "chybi" }
  | { stav: "cislo"; hodnota: number };

function cisloNaCeste(den: DenSpolecneAnalytiky, cesta: string): number | undefined {
  let aktualni: unknown = den;
  for (const krok of cesta.split(".")) {
    if (!aktualni || typeof aktualni !== "object" || Array.isArray(aktualni)) return undefined;
    aktualni = (aktualni as Record<string, unknown>)[krok];
  }
  return typeof aktualni === "number" ? aktualni : undefined;
}

/** Nula je jen uložené číslo. Chybějící měsíc, den ani pole nejsou nula. */
export function hodnotaSpolecnehoDne(
  denVMesici: string,
  podklad: PodkladSpolecnehoMesice | undefined,
  klic: string,
  zahajeni: string | null,
): StavSpolecneHodnoty {
  if (zahajeni === null || denVMesici < zahajeni) return { stav: "nezahajeno" };
  if (!podklad || podklad.stav === "neexistuje") return { stav: "chybi" };
  if (podklad.stav === "nedostupne" || podklad.stav === "neplatny") return { stav: "nedostupne" };
  const den = podklad.dny[denVMesici];
  if (!den) return { stav: "chybi" };
  const hodnota = cisloNaCeste(den, klic);
  if (hodnota === undefined) return { stav: "chybi" };
  return { stav: "cislo", hodnota };
}

/**
 * Součet období. Číslo, včetně nuly, jen když má každý den od zahájení výslovnou hodnotu.
 * Období 7, 30, 90 i Rok předají svůj seznam pražských dnů.
 */
export function soucetSpolecnehoOkna(
  dny: readonly string[],
  mesice: Readonly<Record<string, PodkladSpolecnehoMesice | undefined>>,
  klic: string,
  zahajeni: string | null,
): StavSpolecneHodnoty {
  if (zahajeni === null) return { stav: "nezahajeno" };
  const merene = dny.filter((den) => den >= zahajeni);
  if (merene.length === 0) return { stav: "nezahajeno" };
  let soucet = 0;
  for (const den of merene) {
    const mesic = den.slice(0, 7);
    const hodnota = hodnotaSpolecnehoDne(den, mesice[mesic], klic, zahajeni);
    if (hodnota.stav === "cislo") {
      const dalsi = secist(soucet, hodnota.hodnota);
      if (dalsi === null) return { stav: "nedostupne" };
      soucet = dalsi;
      continue;
    }
    return hodnota;
  }
  return { stav: "cislo", hodnota: soucet };
}

/** Roční pohled po měsících. Neuzavřený měsíc nezmění na nulu. */
export function souctySpolecnePoMesicich(
  dny: readonly string[],
  mesice: Readonly<Record<string, PodkladSpolecnehoMesice | undefined>>,
  klic: string,
  zahajeni: string | null,
): { mesic: string; stav: StavSpolecneHodnoty }[] {
  const skupiny: string[][] = [];
  for (const den of dny) {
    const mesic = den.slice(0, 7);
    const posledni = skupiny[skupiny.length - 1];
    if (!posledni || posledni[0]?.slice(0, 7) !== mesic) skupiny.push([den]);
    else posledni.push(den);
  }
  return skupiny.map((skupina) => ({
    mesic: skupina[0]?.slice(0, 7) ?? "",
    stav: soucetSpolecnehoOkna(skupina, mesice, klic, zahajeni),
  }));
}
