/**
 * Čistá validace redakčního dokumentu NA KOLE.
 * Nečte úložiště, neskládá veřejný text provozu a nemění plán kontrol.
 * Neznámé údaje odmítá, aby se při pozdějším rozšíření neztratily potichu.
 * Interval přes půlnoc kontroluje proti následujícímu dni.
 */

import {
  NA_KOLE_DNY,
  NA_KOLE_INTERVALY_KONTROLY,
  NA_KOLE_MEZE,
  NA_KOLE_VERZE_DOKUMENTU,
  type NaKoleBeznyProvoz,
  type NaKoleDokument,
  type NaKoleInterval,
  type NaKoleKontrola,
  type NaKoleMisto,
  type NaKolePlatnostBezneho,
  type NaKolePravidelnostKontroly,
  type NaKoleSezona,
  type NaKoleStavDne,
  type NaKoleTyden,
  type NaKoleVyber,
  type NaKoleVyjimka,
  type NaKoleZdroj,
} from "./typy";

export type NaKoleValidacniChyba = {
  cesta: string;
  zprava: string;
};

export type NaKoleVysledekValidace =
  | { ok: true; dokument: NaKoleDokument }
  | { ok: false; chyby: readonly NaKoleValidacniChyba[] };

const VZOR_ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const VZOR_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const VZOR_CASU = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const STAVY = new Set(["otevreno", "od", "zavreno", "nezjisteno"]);

class Sber {
  readonly chyby: NaKoleValidacniChyba[] = [];

  pridat(cesta: string, zprava: string): void {
    this.chyby.push({ cesta, zprava });
  }
}

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

function overNezname(
  zaznam: Record<string, unknown>,
  povolene: readonly string[],
  cesta: string,
  sber: Sber,
): void {
  const mnozina = new Set<string>(povolene);
  for (const klic of Object.keys(zaznam)) {
    if (!mnozina.has(klic)) {
      sber.pridat(cesta, `Neznámý údaj „${klic}“.`);
    }
  }
}

function maZakazanyZnak(text: string, povolitNovyRadek: boolean): boolean {
  for (const znak of text) {
    const kod = znak.charCodeAt(0);
    if (povolitNovyRadek && (kod === 10 || kod === 13)) continue;
    if (kod < 32 || kod === 127) return true;
  }
  return false;
}

function cistText(
  hodnota: unknown,
  cesta: string,
  nejvic: number,
  sber: Sber,
  povolitNovyRadek = false,
): string | null {
  if (typeof hodnota !== "string") {
    sber.pridat(cesta, "Text musí být řetězec.");
    return null;
  }
  const text = hodnota.trim();
  if (text.length === 0) {
    sber.pridat(cesta, "Text nesmí být prázdný.");
    return null;
  }
  if (text.length > nejvic) {
    sber.pridat(cesta, `Text může mít nejvýš ${nejvic} znaků.`);
    return null;
  }
  if (maZakazanyZnak(text, povolitNovyRadek)) {
    sber.pridat(cesta, "Text obsahuje nepovolený znak.");
    return null;
  }
  return text;
}

/** Starší dokument, záloha i Učení klíč nemají. Chybějící údaj je prázdná lokalita. */
function cistInterniLokalitu(
  hodnota: unknown,
  cesta: string,
  sber: Sber,
): string | null | undefined {
  if (hodnota === undefined || hodnota === null) return null;
  return cistVolitelnyText(hodnota, cesta, NA_KOLE_MEZE.interniLokalita, sber);
}

function cistVolitelnyText(
  hodnota: unknown,
  cesta: string,
  nejvic: number,
  sber: Sber,
  povolitNovyRadek = false,
): string | null | undefined {
  if (hodnota === null) return null;
  const text = cistText(hodnota, cesta, nejvic, sber, povolitNovyRadek);
  return text === null ? undefined : text;
}

function cistId(hodnota: unknown, cesta: string, sber: Sber): string | null {
  if (typeof hodnota !== "string" || !VZOR_ID.test(hodnota) || hodnota.length > NA_KOLE_MEZE.id) {
    sber.pridat(
      cesta,
      "Identifikátor musí mít 1–80 znaků: malá písmena, číslice a spojovník uprostřed.",
    );
    return null;
  }
  return hodnota;
}

function jeDatum(hodnota: string): boolean {
  const nalez = VZOR_DATA.exec(hodnota);
  if (!nalez) return false;
  const rok = Number(nalez[1]);
  const mesic = Number(nalez[2]);
  const den = Number(nalez[3]);
  if (rok < 2000 || rok > 2100) return false;
  const kontrola = new Date(Date.UTC(rok, mesic - 1, den));
  return (
    kontrola.getUTCFullYear() === rok &&
    kontrola.getUTCMonth() === mesic - 1 &&
    kontrola.getUTCDate() === den
  );
}

function cistDatum(hodnota: unknown, cesta: string, sber: Sber): string | null {
  if (typeof hodnota !== "string" || !jeDatum(hodnota)) {
    sber.pridat(cesta, "Datum není platné. Tvar je RRRR-MM-DD.");
    return null;
  }
  return hodnota;
}

function cistVolitelneDatum(hodnota: unknown, cesta: string, sber: Sber): string | null | undefined {
  if (hodnota === null) return null;
  const datum = cistDatum(hodnota, cesta, sber);
  return datum === null ? undefined : datum;
}

function minuty(cas: string): number | null {
  const nalez = VZOR_CASU.exec(cas);
  if (!nalez) return null;
  return Number(nalez[1]) * 60 + Number(nalez[2]);
}

function cistCas(hodnota: unknown, cesta: string, sber: Sber): string | null {
  if (typeof hodnota !== "string" || minuty(hodnota) === null) {
    sber.pridat(cesta, "Čas musí být ve tvaru HH:MM.");
    return null;
  }
  return hodnota;
}

const MINUT_DNE = 24 * 60;

/** Konec v minutách od půlnoci dne, kdy interval začal. Přes půlnoc přičte další den. */
function konecVMinutach(od: string, konec: string): number | null {
  const zacatek = minuty(od);
  const casKonec = minuty(konec);
  if (zacatek === null || casKonec === null || casKonec === zacatek) return null;
  return casKonec < zacatek ? casKonec + MINUT_DNE : casKonec;
}

function cistIntervaly(
  hodnota: unknown,
  cesta: string,
  sber: Sber,
): readonly NaKoleInterval[] | null {
  if (!Array.isArray(hodnota) || hodnota.length === 0) {
    sber.pridat(cesta, "Otevřeno potřebuje aspoň jeden interval.");
    return null;
  }
  if (hodnota.length > NA_KOLE_MEZE.intervalu) {
    sber.pridat(cesta, `Den může mít nejvýš ${NA_KOLE_MEZE.intervalu} intervalů.`);
    return null;
  }

  const intervaly: NaKoleInterval[] = [];
  let platne = true;
  hodnota.forEach((polozka, index) => {
    const cestaIntervalu = `${cesta}[${index}]`;
    if (!jeObjekt(polozka)) {
      sber.pridat(cestaIntervalu, "Interval musí být objekt.");
      platne = false;
      return;
    }
    overNezname(polozka, ["od", "do"], cestaIntervalu, sber);
    const od = cistCas(polozka.od, `${cestaIntervalu}.od`, sber);
    const konec = cistCas(polozka.do, `${cestaIntervalu}.do`, sber);
    if (!od || !konec) {
      platne = false;
      return;
    }
    if (minuty(od) === minuty(konec)) {
      sber.pridat(
        cestaIntervalu,
        "Začátek a konec nesmí být stejný čas. Celých 24 hodin to neznamená.",
      );
      platne = false;
      return;
    }
    intervaly.push({ od, do: konec });
  });
  if (!platne) return null;

  const serazene = [...intervaly].sort((a, b) => {
    const rozdil = (minuty(a.od) ?? 0) - (minuty(b.od) ?? 0);
    if (rozdil !== 0) return rozdil;
    return (konecVMinutach(a.od, a.do) ?? 0) - (konecVMinutach(b.od, b.do) ?? 0);
  });
  for (let index = 1; index < serazene.length; index += 1) {
    const predchozi = konecVMinutach(serazene[index - 1].od, serazene[index - 1].do) ?? 0;
    const dalsi = minuty(serazene[index].od) ?? 0;
    if (dalsi < predchozi) {
      sber.pridat(cesta, "Intervaly se překrývají.");
      return null;
    }
  }
  return serazene;
}

function cistStav(hodnota: unknown, cesta: string, sber: Sber): NaKoleStavDne | null {
  if (!jeObjekt(hodnota) || typeof hodnota.stav !== "string" || !STAVY.has(hodnota.stav)) {
    sber.pridat(cesta, "Stav dne musí být otevřeno, od, zavřeno nebo nezjištěno.");
    return null;
  }

  if (hodnota.stav === "otevreno") {
    overNezname(hodnota, ["stav", "intervaly"], cesta, sber);
    const intervaly = cistIntervaly(hodnota.intervaly, `${cesta}.intervaly`, sber);
    return intervaly ? { stav: "otevreno", intervaly } : null;
  }
  if (hodnota.stav === "od") {
    overNezname(hodnota, ["stav", "od"], cesta, sber);
    const od = cistCas(hodnota.od, `${cesta}.od`, sber);
    return od ? { stav: "od", od } : null;
  }
  if (hodnota.stav === "zavreno") {
    overNezname(hodnota, ["stav"], cesta, sber);
    return { stav: "zavreno" };
  }
  overNezname(hodnota, ["stav"], cesta, sber);
  return { stav: "nezjisteno" };
}

function cistTyden(hodnota: unknown, cesta: string, sber: Sber): NaKoleTyden | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Týden musí obsahovat pondělí až neděli.");
    return null;
  }
  overNezname(hodnota, NA_KOLE_DNY, cesta, sber);
  const tyden = {} as NaKoleTyden;
  let platny = true;
  for (const den of NA_KOLE_DNY) {
    if (!(den in hodnota)) {
      sber.pridat(`${cesta}.${den}`, "Den v týdnu chybí.");
      platny = false;
      continue;
    }
    const stav = cistStav(hodnota[den], `${cesta}.${den}`, sber);
    if (!stav) platny = false;
    else tyden[den] = stav;
  }
  return platny ? tyden : null;
}

function cistPlatnost(hodnota: unknown, cesta: string, sber: Sber): NaKolePlatnostBezneho | null {
  if (!jeObjekt(hodnota) || (hodnota.typ !== "neomezena" && hodnota.typ !== "omezena")) {
    sber.pridat(cesta, "Platnost běžného provozu musí být neomezená, nebo omezená od–do.");
    return null;
  }
  if (hodnota.typ === "neomezena") {
    overNezname(hodnota, ["typ"], cesta, sber);
    return { typ: "neomezena" };
  }
  overNezname(hodnota, ["typ", "od", "do"], cesta, sber);
  const od = cistDatum(hodnota.od, `${cesta}.od`, sber);
  const konec = cistDatum(hodnota.do, `${cesta}.do`, sber);
  if (!od || !konec) return null;
  if (konec < od) {
    sber.pridat(cesta, "Konec platnosti musí být stejný den nebo později.");
    return null;
  }
  return { typ: "omezena", od, do: konec };
}

function cistBezny(hodnota: unknown, cesta: string, sber: Sber): NaKoleBeznyProvoz | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Běžný provoz musí být objekt.");
    return null;
  }
  overNezname(hodnota, ["platnost", "tyden"], cesta, sber);
  const platnost = cistPlatnost(hodnota.platnost, `${cesta}.platnost`, sber);
  const tyden = cistTyden(hodnota.tyden, `${cesta}.tyden`, sber);
  if (!platnost || !tyden) return null;
  return { platnost, tyden };
}

function cistRozsah(
  odHodnota: unknown,
  doHodnota: unknown,
  cesta: string,
  sber: Sber,
): { od: string; do: string } | null {
  const od = cistDatum(odHodnota, `${cesta}.od`, sber);
  const konec = cistDatum(doHodnota, `${cesta}.do`, sber);
  if (!od || !konec) return null;
  if (konec < od) {
    sber.pridat(cesta, "Konec rozsahu musí být stejný den nebo později.");
    return null;
  }
  return { od, do: konec };
}

function cistSezonu(hodnota: unknown, cesta: string, sber: Sber): NaKoleSezona | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Sezona musí být objekt.");
    return null;
  }
  overNezname(hodnota, ["id", "od", "do", "tyden"], cesta, sber);
  const id = cistId(hodnota.id, `${cesta}.id`, sber);
  const rozsah = cistRozsah(hodnota.od, hodnota.do, cesta, sber);
  const tyden = cistTyden(hodnota.tyden, `${cesta}.tyden`, sber);
  if (!id || !rozsah || !tyden) return null;
  return { id, od: rozsah.od, do: rozsah.do, tyden };
}

function cistVyjimku(hodnota: unknown, cesta: string, sber: Sber): NaKoleVyjimka | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Výjimka musí být objekt.");
    return null;
  }
  overNezname(hodnota, ["id", "od", "do", "udaj"], cesta, sber);
  const id = cistId(hodnota.id, `${cesta}.id`, sber);
  const rozsah = cistRozsah(hodnota.od, hodnota.do, cesta, sber);
  const udaj = cistStav(hodnota.udaj, `${cesta}.udaj`, sber);
  if (!id || !rozsah || !udaj) return null;
  return { id, od: rozsah.od, do: rozsah.do, udaj };
}

function jeHttpsAdresa(hodnota: string): boolean {
  if (hodnota.length > NA_KOLE_MEZE.odkaz) return false;
  let url: URL;
  try {
    url = new URL(hodnota);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.username === "" && url.password === "";
}

function jeOdkazMapy(hodnota: string): boolean {
  if (!jeHttpsAdresa(hodnota)) return false;
  const host = new URL(hodnota).hostname.toLowerCase();
  return host === "mapy.com" || host === "www.mapy.com";
}

function cistOdkazZdroje(hodnota: unknown, cesta: string, sber: Sber): string | null | undefined {
  if (hodnota === null) return null;
  if (typeof hodnota !== "string" || !jeHttpsAdresa(hodnota)) {
    sber.pridat(cesta, "Odkaz zdroje musí být https adresa, nebo null.");
    return undefined;
  }
  return hodnota;
}

function cistOdkazMapy(hodnota: unknown, cesta: string, sber: Sber): string | null | undefined {
  if (hodnota === null) return null;
  if (typeof hodnota !== "string" || !jeOdkazMapy(hodnota)) {
    sber.pridat(cesta, "Odkaz musí vést na https://mapy.com, nebo být null.");
    return undefined;
  }
  return hodnota;
}

function cistZdroj(hodnota: unknown, cesta: string, sber: Sber): NaKoleZdroj | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Zdroj musí být objekt.");
    return null;
  }
  overNezname(hodnota, ["id", "nazev", "odkaz", "poznamka"], cesta, sber);
  const id = cistId(hodnota.id, `${cesta}.id`, sber);
  const nazev = cistText(hodnota.nazev, `${cesta}.nazev`, NA_KOLE_MEZE.nazevZdroje, sber);
  const odkaz = cistOdkazZdroje(hodnota.odkaz, `${cesta}.odkaz`, sber);
  const poznamka = cistVolitelnyText(
    hodnota.poznamka,
    `${cesta}.poznamka`,
    NA_KOLE_MEZE.poznamkaZdroje,
    sber,
    true,
  );
  if (!id || !nazev || odkaz === undefined || poznamka === undefined) return null;
  return { id, nazev, odkaz, poznamka };
}

function cistKontrola(hodnota: unknown, cesta: string, sber: Sber): NaKoleKontrola | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Kontrola musí být objekt.");
    return null;
  }
  overNezname(hodnota, ["posledniOvereni", "nejblizsiKontrola", "pravidelnost"], cesta, sber);
  const posledniOvereni = cistVolitelneDatum(
    hodnota.posledniOvereni,
    `${cesta}.posledniOvereni`,
    sber,
  );
  const nejblizsiKontrola = cistVolitelneDatum(
    hodnota.nejblizsiKontrola,
    `${cesta}.nejblizsiKontrola`,
    sber,
  );
  const pravidelnost = hodnota.pravidelnost;
  const povolena =
    pravidelnost === "individualni" ||
    (typeof pravidelnost === "number" &&
      (NA_KOLE_INTERVALY_KONTROLY as readonly number[]).includes(pravidelnost));
  if (!povolena) {
    sber.pridat(cesta + ".pravidelnost", "Pravidelnost kontroly musí být 7, 14, 30, 90, nebo individuální.");
  }
  if (posledniOvereni === undefined || nejblizsiKontrola === undefined || !povolena) return null;
  return {
    posledniOvereni,
    nejblizsiKontrola,
    pravidelnost: pravidelnost as NaKolePravidelnostKontroly,
  };
}

function cistVyber(hodnota: unknown, cesta: string, sber: Sber): NaKoleVyber | null {
  if (!jeObjekt(hodnota) || typeof hodnota.zarazeno !== "boolean") {
    sber.pridat(cesta, "Zařazení do Výběru musí říct ano, nebo ne.");
    return null;
  }
  if (!hodnota.zarazeno) {
    overNezname(hodnota, ["zarazeno"], cesta, sber);
    return { zarazeno: false };
  }
  overNezname(hodnota, ["zarazeno", "poradi"], cesta, sber);
  const poradi = hodnota.poradi;
  if (typeof poradi !== "number" || !Number.isInteger(poradi) || poradi < 1 || poradi > 9999) {
    sber.pridat(`${cesta}.poradi`, "Pořadí ve Výběru musí být celé číslo od 1.");
    return null;
  }
  return { zarazeno: true, poradi };
}

function cistPole<T>(
  hodnota: unknown,
  cesta: string,
  nejvic: number,
  nazev: string,
  sber: Sber,
  cistPolozku: (polozka: unknown, cestaPolozky: string) => T | null,
): readonly T[] | null {
  if (!Array.isArray(hodnota)) {
    sber.pridat(cesta, `${nazev} musí být seznam.`);
    return null;
  }
  if (hodnota.length > nejvic) {
    sber.pridat(cesta, `${nazev} může mít nejvýš ${nejvic} položek.`);
    return null;
  }
  const polozky: T[] = [];
  let platne = true;
  hodnota.forEach((polozka, index) => {
    const prectena = cistPolozku(polozka, `${cesta}[${index}]`);
    if (!prectena) platne = false;
    else polozky.push(prectena);
  });
  return platne ? polozky : null;
}

function stejneId(polozky: readonly { id: string }[], cesta: string, sber: Sber): void {
  const videne = new Set<string>();
  for (const polozka of polozky) {
    if (videne.has(polozka.id)) {
      sber.pridat(cesta, `Identifikátor je použitý víckrát: ${polozka.id}.`);
    }
    videne.add(polozka.id);
  }
}

function prekryvajiSe(aOd: string, aDo: string, bOd: string, bDo: string): boolean {
  return aOd <= bDo && bOd <= aDo;
}

function overPrekryvy(
  polozky: readonly { id: string; od: string; do: string }[],
  cesta: string,
  nazev: string,
  sber: Sber,
): void {
  for (let levy = 0; levy < polozky.length; levy += 1) {
    for (let pravy = levy + 1; pravy < polozky.length; pravy += 1) {
      const a = polozky[levy];
      const b = polozky[pravy];
      if (prekryvajiSe(a.od, a.do, b.od, b.do)) {
        sber.pridat(cesta, `${nazev} se překrývají: ${a.id} a ${b.id}.`);
      }
    }
  }
}

function posunDatum(iso: string, dny: number): string | null {
  const nalez = VZOR_DATA.exec(iso);
  if (!nalez) return null;
  const datum = new Date(
    Date.UTC(Number(nalez[1]), Number(nalez[2]) - 1, Number(nalez[3]) + dny),
  );
  const rok = datum.getUTCFullYear();
  if (rok < 2000 || rok > 2100) return null;
  const mesic = String(datum.getUTCMonth() + 1).padStart(2, "0");
  const den = String(datum.getUTCDate()).padStart(2, "0");
  return `${rok}-${mesic}-${den}`;
}

function indexDne(iso: string): number {
  const nalez = VZOR_DATA.exec(iso);
  if (!nalez) return 0;
  const den = new Date(
    Date.UTC(Number(nalez[1]), Number(nalez[2]) - 1, Number(nalez[3]), 12),
  ).getUTCDay();
  return (den + 6) % 7;
}

function presahDoDalsihoDne(stav: NaKoleStavDne): number {
  if (stav.stav !== "otevreno") return 0;
  let nejdelsi = 0;
  for (const interval of stav.intervaly) {
    const konec = konecVMinutach(interval.od, interval.do);
    if (konec !== null && konec > MINUT_DNE) {
      nejdelsi = Math.max(nejdelsi, konec - MINUT_DNE);
    }
  }
  return nejdelsi;
}

/** Zavřeno a nezjištěno nový provoz nezahajují, proto platný přesah neruší. */
function presahKoliduje(presah: number, dalsi: NaKoleStavDne): boolean {
  if (presah <= 0 || dalsi.stav === "nezjisteno" || dalsi.stav === "zavreno") return false;
  if (dalsi.stav === "od") return (minuty(dalsi.od) ?? 0) < presah;
  return dalsi.intervaly.some((interval) => (minuty(interval.od) ?? 0) < presah);
}

function jeVRozsahu(iso: string, od: string, konec: string): boolean {
  return iso >= od && iso <= konec;
}

type RozvrhMista = {
  bezny: NaKoleBeznyProvoz;
  sezony: readonly NaKoleSezona[];
  vyjimky: readonly NaKoleVyjimka[];
};

function stavNaDatum(misto: RozvrhMista, iso: string): NaKoleStavDne | null {
  for (const vyjimka of misto.vyjimky) {
    if (jeVRozsahu(iso, vyjimka.od, vyjimka.do)) return vyjimka.udaj;
  }
  for (const sezona of misto.sezony) {
    if (jeVRozsahu(iso, sezona.od, sezona.do)) {
      return sezona.tyden[NA_KOLE_DNY[indexDne(iso)]];
    }
  }
  const platnost = misto.bezny.platnost;
  if (platnost.typ === "omezena" && !jeVRozsahu(iso, platnost.od, platnost.do)) return null;
  return misto.bezny.tyden[NA_KOLE_DNY[indexDne(iso)]];
}

function cestaStavu(misto: RozvrhMista, iso: string, cesta: string): string | null {
  const den = NA_KOLE_DNY[indexDne(iso)];
  for (let index = 0; index < misto.vyjimky.length; index += 1) {
    const vyjimka = misto.vyjimky[index];
    if (jeVRozsahu(iso, vyjimka.od, vyjimka.do)) return `${cesta}.vyjimky[${index}]`;
  }
  for (let index = 0; index < misto.sezony.length; index += 1) {
    const sezona = misto.sezony[index];
    if (jeVRozsahu(iso, sezona.od, sezona.do)) {
      return `${cesta}.sezony[${index}].tyden.${den}`;
    }
  }
  const platnost = misto.bezny.platnost;
  if (platnost.typ === "omezena" && !jeVRozsahu(iso, platnost.od, platnost.do)) return null;
  return `${cesta}.bezny.tyden.${den}`;
}

function jePravidelnyDen(misto: RozvrhMista, iso: string): boolean {
  if (misto.vyjimky.some((vyjimka) => jeVRozsahu(iso, vyjimka.od, vyjimka.do))) return false;
  if (misto.sezony.some((sezona) => jeVRozsahu(iso, sezona.od, sezona.do))) return false;
  const platnost = misto.bezny.platnost;
  if (platnost.typ === "omezena" && !jeVRozsahu(iso, platnost.od, platnost.do)) return false;
  return true;
}

function overitPresahy(misto: RozvrhMista, cesta: string, sber: Sber): void {
  const hlasene = new Set<string>();

  const zkontroluj = (iso: string) => {
    const dalsi = posunDatum(iso, 1);
    const stav = stavNaDatum(misto, iso);
    if (!dalsi || !stav) return;
    const stavDalsi = stavNaDatum(misto, dalsi);
    if (!stavDalsi) return;
    if (!presahKoliduje(presahDoDalsihoDne(stav), stavDalsi)) return;
    const cestaStavuDne = cestaStavu(misto, iso, cesta);
    if (!cestaStavuDne || hlasene.has(cestaStavuDne)) return;
    hlasene.add(cestaStavuDne);
    sber.pridat(
      cestaStavuDne,
      `Interval přes půlnoc se překrývá s provozem dne ${dalsi}.`,
    );
  };

  const projdi = (od: string, konec: string) => {
    const pred = posunDatum(od, -1);
    if (pred) zkontroluj(pred);
    let datum: string | null = od;
    while (datum && datum <= konec) {
      zkontroluj(datum);
      datum = posunDatum(datum, 1);
    }
  };

  if (misto.bezny.platnost.typ === "omezena") {
    projdi(misto.bezny.platnost.od, misto.bezny.platnost.do);
  } else {
    for (let offset = 0; offset < 7; offset += 1) {
      for (let tyden = -1500; tyden <= 1500; tyden += 1) {
        const datum = posunDatum("2026-11-30", tyden * 7 + offset);
        if (!datum) continue;
        const dalsi = posunDatum(datum, 1);
        if (!dalsi || !jePravidelnyDen(misto, datum) || !jePravidelnyDen(misto, dalsi)) continue;
        zkontroluj(datum);
        break;
      }
    }
  }

  for (const sezona of misto.sezony) projdi(sezona.od, sezona.do);
  for (const vyjimka of misto.vyjimky) projdi(vyjimka.od, vyjimka.do);
}

function cistMisto(hodnota: unknown, cesta: string, sber: Sber): NaKoleMisto | null {
  if (!jeObjekt(hodnota)) {
    sber.pridat(cesta, "Místo musí být objekt.");
    return null;
  }
  overNezname(
    hodnota,
    [
      "id",
      "nazev",
      "interniLokalita",
      "mistopis",
      "odkazMapy",
      "verejne",
      "vyber",
      "kategorieNarocnosti",
      "zdroje",
      "poznamka",
      "kontrola",
      "bezny",
      "sezony",
      "vyjimky",
    ],
    cesta,
    sber,
  );

  const id = cistId(hodnota.id, `${cesta}.id`, sber);
  const nazev = cistText(hodnota.nazev, `${cesta}.nazev`, NA_KOLE_MEZE.nazev, sber);
  const interniLokalita = cistInterniLokalitu(
    hodnota.interniLokalita,
    `${cesta}.interniLokalita`,
    sber,
  );
  const mistopis = cistVolitelnyText(hodnota.mistopis, `${cesta}.mistopis`, NA_KOLE_MEZE.mistopis, sber);
  const odkazMapy = cistOdkazMapy(hodnota.odkazMapy, `${cesta}.odkazMapy`, sber);
  const verejne = hodnota.verejne;
  if (typeof verejne !== "boolean") {
    sber.pridat(`${cesta}.verejne`, "Veřejná viditelnost musí být ano, nebo ne.");
  }
  const kategorie = hodnota.kategorieNarocnosti;
  if (kategorie !== 1 && kategorie !== 2 && kategorie !== 3) {
    sber.pridat(
      `${cesta}.kategorieNarocnosti`,
      "Náročnost správy musí být 1, 2, nebo 3.",
    );
  }
  const vyber = cistVyber(hodnota.vyber, `${cesta}.vyber`, sber);
  const zdroje = cistPole(hodnota.zdroje, `${cesta}.zdroje`, NA_KOLE_MEZE.zdroju, "Zdroje", sber, (polozka, cestaPolozky) =>
    cistZdroj(polozka, cestaPolozky, sber),
  );
  const poznamka = cistVolitelnyText(
    hodnota.poznamka,
    `${cesta}.poznamka`,
    NA_KOLE_MEZE.poznamka,
    sber,
    true,
  );
  const kontrola = cistKontrola(hodnota.kontrola, `${cesta}.kontrola`, sber);
  const bezny = cistBezny(hodnota.bezny, `${cesta}.bezny`, sber);
  const sezony = cistPole(hodnota.sezony, `${cesta}.sezony`, NA_KOLE_MEZE.sezon, "Sezony", sber, (polozka, cestaPolozky) =>
    cistSezonu(polozka, cestaPolozky, sber),
  );
  const vyjimky = cistPole(
    hodnota.vyjimky,
    `${cesta}.vyjimky`,
    NA_KOLE_MEZE.vyjimek,
    "Výjimky",
    sber,
    (polozka, cestaPolozky) => cistVyjimku(polozka, cestaPolozky, sber),
  );

  if (zdroje) stejneId(zdroje, `${cesta}.zdroje`, sber);
  if (sezony) {
    stejneId(sezony, `${cesta}.sezony`, sber);
    overPrekryvy(sezony, `${cesta}.sezony`, "Sezony", sber);
  }
  if (vyjimky) {
    stejneId(vyjimky, `${cesta}.vyjimky`, sber);
    overPrekryvy(vyjimky, `${cesta}.vyjimky`, "Výjimky", sber);
  }
  if (bezny && sezony && vyjimky) {
    overitPresahy({ bezny, sezony, vyjimky }, cesta, sber);
  }

  if (
    !id ||
    !nazev ||
    interniLokalita === undefined ||
    mistopis === undefined ||
    odkazMapy === undefined ||
    typeof verejne !== "boolean" ||
    !vyber ||
    (kategorie !== 1 && kategorie !== 2 && kategorie !== 3) ||
    !zdroje ||
    poznamka === undefined ||
    !kontrola ||
    !bezny ||
    !sezony ||
    !vyjimky ||
    sber.chyby.some((chyba) => chyba.cesta === cesta || chyba.cesta.startsWith(`${cesta}.`))
  ) {
    return null;
  }

  return {
    id,
    nazev,
    interniLokalita,
    mistopis,
    odkazMapy,
    verejne,
    vyber,
    kategorieNarocnosti: kategorie,
    zdroje,
    poznamka,
    kontrola,
    bezny,
    sezony,
    vyjimky,
  };
}

export function validovatNaKoleDokument(vstup: unknown): NaKoleVysledekValidace {
  const sber = new Sber();
  if (!jeObjekt(vstup)) {
    sber.pridat("", "Dokument musí být objekt.");
    return { ok: false, chyby: sber.chyby };
  }
  overNezname(vstup, ["verze", "mista"], "", sber);
  if (vstup.verze !== NA_KOLE_VERZE_DOKUMENTU) {
    sber.pridat("verze", "Verze dokumentu musí být 1.");
  }
  const mista = cistPole(vstup.mista, "mista", NA_KOLE_MEZE.mist, "Místa", sber, (polozka, cesta) =>
    cistMisto(polozka, cesta, sber),
  );

  if (mista) {
    stejneId(mista, "mista", sber);
    const poradi = new Map<number, string>();
    mista.forEach((misto, index) => {
      if (!misto.vyber.zarazeno) return;
      const drzitel = poradi.get(misto.vyber.poradi);
      if (drzitel) {
        sber.pridat(
          `mista[${index}].vyber.poradi`,
          `Pořadí ${misto.vyber.poradi} ve Výběru už má místo ${drzitel}.`,
        );
      }
      poradi.set(misto.vyber.poradi, misto.id);
    });
  }

  if (!mista || vstup.verze !== NA_KOLE_VERZE_DOKUMENTU || sber.chyby.length > 0) {
    return { ok: false, chyby: sber.chyby };
  }

  return {
    ok: true,
    dokument: {
      verze: NA_KOLE_VERZE_DOKUMENTU,
      mista,
    },
  };
}
