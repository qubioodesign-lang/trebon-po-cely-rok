/**
 * Základní měření návštěvnosti NA KOLE.
 * Spuštění: npm run test:na-kole-analytika-navsteva
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BRANA_NAVSTEVA_MIN_ODCHOD_MS,
  KLIC_BRANA_UZ_NAVSTIVIL,
  oznacitPrvniPrijatouNavstevu,
} from "../src/lib/brana/analytika/navsteva-klient";
import { klasifikovatOblast } from "../src/lib/brana/analytika/oblast";
import { klasifikovatZarizeniZUserAgent } from "../src/lib/brana/analytika/zarizeni";
import {
  HLAVICKA_VERCEL_DELKA,
  HLAVICKA_VERCEL_SIRKA,
  HLAVICKA_VERCEL_ZEME,
  klasifikovatOblastZHlavicek,
} from "../src/lib/brana/analytika/vercel-geo";
import { zjistitSpusteni } from "../src/lib/brana/analytika/navsteva-klient";
import {
  jeBranaAnalytikaVyloucena,
  jeHostProDomenovouCookie,
  KLIC_BRANA_VYLOUCIT_ANALYTIKU,
  sestavitBranaCookieVylouceni,
} from "../src/lib/brana/analytika/vylouceni-zarizeni";
import { obslouzitStiskSdileni } from "../src/lib/brana/analytika/sdileni-klik";
import { BRANA_SDILENA_ADRESA } from "../src/lib/brana/sdileni";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import { branaOdkazNaTrebon, TREBON_PRODUKCNI_URL } from "../src/lib/brana/cesty";
import { odkazNaTrebonSPolozkou, TEXT_POZVANKY_TREBON } from "../src/lib/brana/pozvanka-prolnuti";
import { adresaSdileniNaKole, CESTA_SDILENI_NA_KOLE, sdiletNaKole } from "../src/lib/na-kole/sdileni";
import { rozpoznatZdrojNavstevyNaKole } from "../src/lib/na-kole/analytika/zdroj";
import { zobrazeniPlovoucihoPredelu } from "../src/lib/na-kole/pohledy";
import { maSeOznacitNavstevnika } from "../src/lib/na-kole/analytika/odeslani";
import {
  KLIC_DOKLADU_NA_KOLE,
  KLIC_NAVSTEVNIKA_NA_KOLE,
  KLIC_NAVSTEVY_NA_KOLE,
  KLIC_SKRYTI_NA_KOLE,
  nacistDruhNavstevnikaNaKole,
  dokladProDalsiPokus,
  oznacitOdchodNaKole,
  oznacitPrijatouNavstevuNaKole,
  rozhodnoutNavstevuNaKole,
  uvolnitNavstevuPoNeautorizaci,
  type UlozisteNavstevy,
} from "../src/lib/na-kole/analytika/navsteva";
import {
  SPOLECNE_ZKUSEBNI_OD,
  cistDavkuAnalytiky,
  cistTeloNavstevy,
  cistUdalostAnalytiky,
  doplnitPuvodSpolecne,
  prirustekSetrvaniMesta,
  prirustekSpolecnyZKulturniDavky,
  prirustekSpolecnyZUdalosti,
  prumerDobySetrvaniCelkem,
  prirustekZNavstevy,
  prirustekZUdalosti,
  teloPresahujeLimit,
  type TeloNavstevy,
} from "../src/lib/na-kole/analytika/prijem";
import { radkyDnesnihoSouhrnu } from "../src/lib/na-kole/analytika/souhrn";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import { ANALYTIKA_MAX_DOKLADU, NAVSTEVA_MIN_ODCHOD_MS, prazdnyDenAnalytiky, SPOLECNE_MERENI_OD, type DenAnalytiky } from "../src/lib/na-kole/analytika/typy";
import {
  cistMesic,
  hodnotaSpolecnehoDne,
  kliceSpolecnychUkazatelu,
  prirustekZeSpolecnehoRozhodnuti,
  sestavitPrirustek,
  soucetSpolecnehoOkna,
  souctySpolecnePoMesicich,
} from "../src/lib/na-kole/analytika/validace";
import { serializovatZalohu, sestavitZalohuZCteni } from "../src/lib/na-kole/analytika/zaloha";
import {
  DOBA_SETRVANI_STROP_MS,
  dokladHlaseniPoZmeneNavstevy,
  otevritUsek,
  oznacitNovouNavstevuSetrvani,
  pocatecniStavSetrvani,
  potvrditDavkuSetrvani,
  precistHlaseniSetrvani,
  pripravitDavkuSetrvani,
  rozhodnoutHlaseniSetrvani,
  ulozitHlaseniSetrvani,
  uzavritUsek,
} from "../src/lib/na-kole/analytika/setrvani";
import { zapsatPrirustek, zapsatSpolecnyPrirustek } from "../src/lib/na-kole/analytika/zapis";
import { cistRozsah } from "../src/lib/na-kole/analytika/cteni";
import { vytvoritPametAnalytiky, type PametAnalytiky } from "../src/lib/na-kole/analytika/zkouska";
import {
  oznacitOdchodSpolecneNavstevy,
  prazdnyStavSpolecneNavstevy,
  rozhodnoutSpolecnouNavstevu,
  type StavSpolecneNavstevy,
} from "../src/lib/na-kole/analytika/spolecna-navsteva";
import {
  KLIC_FRONTY_SPOLECNE,
  KLIC_SPOLECNE_NAVSTEVY,
  odeslatCekajiciSpolecne,
  oznacitOdchodSpolecneVOkne,
  oznacitOdchodSpolecneVPanelu,
  precistDosavadniNavstevu,
  pridatCekajiciSpolecne,
  zaznamenatSpolecnouCast,
  zaznamenatSpolecnouCastVOkne,
} from "../src/lib/na-kole/analytika/spolecna-navsteva-panel";

const TREBON = { sirka: 49.0037, delka: 14.7706 };
const PRAHA = { sirka: 50.0875, delka: 14.4213 };
const DOKLAD = "0123456789abcdef";
const DALSI = "fedcba9876543210";
const HONOR = "Mozilla/5.0 (Linux; Android 12; HONOR 70) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";
const TED = okamzikZPrahy(2099, 6, 15, 12, 0);
const DEN = "2099-06-15";
const MESIC = "2099-06";

let selhani = 0;

function overit(nazev: string, skutecnost: unknown, ocekavano?: unknown): void {
  const ok =
    ocekavano === undefined
      ? skutecnost === true
      : JSON.stringify(skutecnost) === JSON.stringify(ocekavano);
  if (!ok) {
    selhani += 1;
    console.error(`NE  ${nazev}`);
    console.error("  skutečnost:", skutecnost);
    if (ocekavano !== undefined) console.error("  očekáváno:", ocekavano);
    return;
  }
  console.log(`OK  ${nazev}`);
}

function panel(): UlozisteNavstevy & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (klic) => data.get(klic) ?? null,
    setItem: (klic, hodnota) => {
      data.set(klic, hodnota);
    },
    removeItem: (klic) => {
      data.delete(klic);
    },
  };
}

function rozbityPanel(): UlozisteNavstevy {
  return {
    getItem() {
      throw new Error("úložiště chybí");
    },
    setItem() {
      throw new Error("úložiště chybí");
    },
    removeItem() {
      throw new Error("úložiště chybí");
    },
  };
}

function rozhodnout(
  uloziste: UlozisteNavstevy | null,
  ted: number,
  doklad = DOKLAD,
  spusteni: "ikona" | "prohlizec" = "prohlizec",
) {
  return rozhodnoutNavstevuNaKole({ uloziste, ted, spusteni, doklad });
}

function telo(navstevnik?: "novy" | "vracejici", doklad = DOKLAD, spusteni: "ikona" | "prohlizec" = "prohlizec"): TeloNavstevy {
  const vysledek: TeloNavstevy = { typ: "navsteva", spusteni, doklad };
  if (navstevnik) vysledek.navstevnik = navstevnik;
  return vysledek;
}

function denZPameti(pamet: PametAnalytiky): DenAnalytiky | null {
  const text = pamet.text(MESIC);
  if (!text) return null;
  return cistMesic(JSON.parse(text) as unknown, MESIC)?.dny[DEN] ?? null;
}

function hodnoty(den: DenAnalytiky | null) {
  if (!den) return null;
  return radkyDnesnihoSouhrnu(den).map((radek) => [radek.nazev, radek.hodnota]);
}

function ostatniJsouNula(den: DenAnalytiky): boolean {
  const prazdny = prazdnyDenAnalytiky();
  const kopie: DenAnalytiky = {
    ...den,
    navstevy: 0,
    novi: 0,
    vracejici: 0,
    spusteni: { ikona: 0, prohlizec: 0 },
    zarizeni: { ...prazdny.zarizeni },
    oblast: { ...prazdny.oblast },
    zdroje: { ...prazdny.zdroje },
    qrDesktop: 0,
  };
  return JSON.stringify(kopie) === JSON.stringify(prazdny);
}

function hlavni(): void {
  overit("doba návštěvy je stejná jako u kulturní BRÁNY", NAVSTEVA_MIN_ODCHOD_MS, BRANA_NAVSTEVA_MIN_ODCHOD_MS);
  overit("značka běhu je vlastní", KLIC_NAVSTEVY_NA_KOLE, "na_kole_analytika_navsteva");
  overit("trvalá značka je vlastní", KLIC_NAVSTEVNIKA_NA_KOLE, "na_kole_analytika_uz_navstivil");
  overit("značka odchodu je vlastní", KLIC_SKRYTI_NA_KOLE, "na_kole_analytika_skryto");
  overit("doklad je vlastní", KLIC_DOKLADU_NA_KOLE, "na_kole_analytika_doklad");

  const sezeni = panel();
  const prvni = rozhodnout(sezeni, 1_000);
  overit("první vstup do popředí zakládá návštěvu", prvni.zaznamenat === true && prvni.doklad, DOKLAD);
  overit("značka běhu se zapíše před odesláním", sezeni.data.get(KLIC_NAVSTEVY_NA_KOLE), "1");
  overit("trvalá značka se při rozhodnutí nezapíše", sezeni.data.has(KLIC_NAVSTEVNIKA_NA_KOLE), false);
  overit("obnovení stránky novou návštěvu nezaloží", rozhodnout(sezeni, 2_000).zaznamenat, false);
  overit("běžící návštěva si doklad znovu nepůjčuje", dokladProDalsiPokus(sezeni), null);
  uvolnitNavstevuPoNeautorizaci(sezeni);
  overit("po 401 zůstane doklad pro opakování", dokladProDalsiPokus(sezeni), DOKLAD);
  const poNeautorizaci = rozhodnout(sezeni, 4_000, dokladProDalsiPokus(sezeni) ?? DALSI);
  overit("obnovení po 401 návštěvu odešle znovu", poNeautorizaci.zaznamenat === true && poNeautorizaci.doklad, DOKLAD);
  overit("opakování po 401 se podruhé nepočítá", rozhodnout(sezeni, 5_000).zaznamenat, false);
  overit("další pohled novou návštěvu nezaloží", rozhodnout(sezeni, 3_000, DALSI).zaznamenat, false);

  const odchod = 10_000;
  oznacitOdchodNaKole(sezeni, odchod);
  oznacitOdchodNaKole(sezeni, odchod + 5_000);
  overit("opakovaný odchod čas neposouvá", sezeni.data.get(KLIC_SKRYTI_NA_KOLE), String(odchod));
  const navratDriv = panel();
  rozhodnout(navratDriv, odchod);
  oznacitOdchodNaKole(navratDriv, odchod);
  overit(
    "po 29 minutách v pozadí návštěva pokračuje",
    rozhodnout(navratDriv, odchod + NAVSTEVA_MIN_ODCHOD_MS - 1).zaznamenat,
    false,
  );
  const navratPozde = panel();
  rozhodnout(navratPozde, odchod);
  oznacitOdchodNaKole(navratPozde, odchod);
  const poPulhodine = rozhodnout(navratPozde, odchod + NAVSTEVA_MIN_ODCHOD_MS, DALSI);
  overit("po 30 minutách v pozadí začne nová návštěva", poPulhodine, {
    zaznamenat: true,
    spusteni: "prohlizec",
    doklad: DALSI,
  });
  overit("nová návštěva nese nový doklad", navratPozde.data.get(KLIC_DOKLADU_NA_KOLE), DALSI);

  const bezZnacky = panel();
  overit("chybějící značka zakládá návštěvu", rozhodnout(bezZnacky, 1).zaznamenat, true);
  overit("bez úložiště se návštěva neodešle", rozhodnout(null, 1).zaznamenat, false);
  overit("rozbité úložiště se nepředstírá", rozhodnout(rozbityPanel(), 1), {
    zaznamenat: false,
    duvod: "uloziste-nedostupne",
  });

  const trvale = panel();
  overit("prázdné úložiště znamená nového návštěvníka", nacistDruhNavstevnikaNaKole(trvale), "novy");
  overit("chybějící úložiště návštěvníka neurčí", nacistDruhNavstevnikaNaKole(null) === undefined);
  overit("rozbité úložiště návštěvníka neurčí", nacistDruhNavstevnikaNaKole(rozbityPanel()) === undefined);
  overit("neúspěch značku nezapíše", maSeOznacitNavstevnika(false, "novy"), false);
  overit("vracející se se znovu nezapíše", maSeOznacitNavstevnika(true, "vracejici"), false);
  overit("neurčený druh se nezapíše", maSeOznacitNavstevnika(true, undefined), false);
  overit("přijetí nového návštěvníka značku zapíše", oznacitPrijatouNavstevuNaKole(trvale));
  overit("po přijetí je návštěvník vracející se", nacistDruhNavstevnikaNaKole(trvale), "vracejici");
  overit("značka nemá čas ani identifikátor", trvale.data.get(KLIC_NAVSTEVNIKA_NA_KOLE), "1");

  overit(
    "ikona je jen samostatné zobrazení",
    zjistitSpusteni({ matchMedia: () => ({ matches: true }) }),
    "ikona",
  );
  overit(
    "iOS samostatná ikona je ikona",
    zjistitSpusteni({ navigator: { standalone: true } }),
    "ikona",
  );
  overit("běžné okno je prohlížeč", zjistitSpusteni({ matchMedia: () => ({ matches: false }) }), "prohlizec");

  const vyloucene = panel();
  vyloucene.setItem(KLIC_BRANA_VYLOUCIT_ANALYTIKU, "1");
  const cookieNahledu = {
    cist: () => "",
    zapsat() {
      /* zkouška cookie nezapisuje */
    },
    hostname: () => "trebon-po-cely-rok.vercel.app",
    jeHttps: () => true,
  };
  overit(
    "místní značka kulturní BRÁNY vyloučí i NA KOLE",
    jeBranaAnalytikaVyloucena(vyloucene, cookieNahledu),
  );
  overit("náhled na vercel.app doménovou cookie nedostane", jeHostProDomenovouCookie("trebon-po-cely-rok.vercel.app"), false);
  overit(
    "cookie se na testovací doméně nesestaví",
    sestavitBranaCookieVylouceni(true, "trebon-po-cely-rok.vercel.app", true),
    null,
  );
  overit("produkční doména cookie dál umí", jeHostProDomenovouCookie("www.trebonpocelyrok.cz"));
  overit("prázdná značka zařízení nevyloučí", jeBranaAnalytikaVyloucena(panel(), cookieNahledu), false);

  overit("Honor v Chrome je Android", klasifikovatZarizeniZUserAgent(HONOR), "android");
  overit("notebook s Windows je počítač", klasifikovatZarizeniZUserAgent(WINDOWS), "pocitac");
  overit("iPhone je iOS", klasifikovatZarizeniZUserAgent(IPHONE), "ios");
  overit("prázdná hlavička je ostatní", klasifikovatZarizeniZUserAgent(""), "ostatni");
  overit(
    "Třeboň podle ORP je Třeboňsko",
    klasifikovatOblast({ zeme: "CZ", zemepisnaSirka: TREBON.sirka, zemepisnaDelka: TREBON.delka }),
    "trebonsko",
  );
  overit(
    "Praha je mimo Třeboňsko",
    klasifikovatOblast({ zeme: "CZ", zemepisnaSirka: PRAHA.sirka, zemepisnaDelka: PRAHA.delka }),
    "mimo_trebonsko",
  );
  overit("chybějící hlavičky jsou neurčené", klasifikovatOblastZHlavicek({ get: () => null }), "neurceno");

  const prijate = cistTeloNavstevy(telo("novy"));
  overit("platná návštěva se přijme", prijate !== null);
  overit("zařízení v těle se odmítne", cistTeloNavstevy({ ...telo(), zarizeni: "android" }), null);
  overit("User-Agent v těle se odmítne", cistTeloNavstevy({ ...telo(), userAgent: HONOR }), null);
  overit("čas odesílatele se odmítne", cistTeloNavstevy({ ...telo(), okamzik: TED.toISOString() }), null);
  overit("neznámý zdroj návštěvy se odmítne", cistTeloNavstevy({ ...telo(), zdroj: "facebook" }), null);
  overit("QR jako zdroj návštěvy se přijme", cistTeloNavstevy({ ...telo(), zdroj: "qr" })?.zdroj, "qr");
  overit("jiná událost se odmítne", cistTeloNavstevy({ ...telo(), typ: "pohled" }), null);
  overit("krátký doklad se odmítne", cistTeloNavstevy({ ...telo(), doklad: "abc" }), null);
  overit("velké tělo se odmítne", teloPresahujeLimit("x".repeat(1025)));
  overit("běžné tělo se vejde", teloPresahujeLimit(JSON.stringify(telo("novy"))), false);

  const prirustek = prirustekZNavstevy(
    telo("novy", DOKLAD, "prohlizec"),
    klasifikovatZarizeniZUserAgent(HONOR),
    klasifikovatOblast({ zeme: "CZ", zemepisnaSirka: TREBON.sirka, zemepisnaDelka: TREBON.delka }),
    TED,
  );
  const textPrirustku = JSON.stringify(prirustek);
  overit("přírůstek neobsahuje User-Agent", !textPrirustku.includes("HONOR") && !textPrirustku.includes("Mozilla"));
  overit("přírůstek neobsahuje souřadnice", !textPrirustku.includes(String(TREBON.sirka)));
  overit(
    "hlavičky polohy se do přírůstku nedostanou",
    !textPrirustku.includes(HLAVICKA_VERCEL_ZEME) &&
      !textPrirustku.includes(HLAVICKA_VERCEL_SIRKA) &&
      !textPrirustku.includes(HLAVICKA_VERCEL_DELKA),
  );
}

async function zapis(): Promise<void> {
  const pamet = vytvoritPametAnalytiky();
  const prvni = await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED),
    TED,
    DOKLAD,
  );
  overit("první návštěva se zapíše", prvni.stav, "ulozeno");
  overit("počítadla po první návštěvě", hodnoty(denZPameti(pamet)), [
    ["Návštěvy", 1],
    ["Noví", 1],
    ["Vracející se", 0],
    ["Ikona", 0],
    ["Prohlížeč", 1],
    ["Android", 1],
    ["iOS", 0],
    ["Počítač", 0],
    ["Ostatní zařízení", 0],
    ["Třeboňsko", 1],
    ["Mimo Třeboňsko", 0],
    ["Neurčeno", 0],
  ]);
  const den = denZPameti(pamet);
  overit("nezavedené ukazatele zůstaly na nule", den !== null && ostatniJsouNula(den));

  const opakovani = await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED),
    TED,
    DOKLAD,
  );
  overit("opakované odeslání je přijaté bez přičtení", opakovani.stav === "ulozeno" && opakovani.uzPrijato, true);
  overit("návštěva zůstala jedna", denZPameti(pamet)?.navstevy, 1);

  const druha = await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(telo("vracejici", DALSI, "ikona"), "pocitac", "mimo_trebonsko", TED),
    TED,
    DALSI,
  );
  overit("druhá návštěva se přičte", druha.stav, "ulozeno");
  overit("počítadla po druhé návštěvě", hodnoty(denZPameti(pamet)), [
    ["Návštěvy", 2],
    ["Noví", 1],
    ["Vracející se", 1],
    ["Ikona", 1],
    ["Prohlížeč", 1],
    ["Android", 1],
    ["iOS", 0],
    ["Počítač", 1],
    ["Ostatní zařízení", 0],
    ["Třeboňsko", 1],
    ["Mimo Třeboňsko", 1],
    ["Neurčeno", 0],
  ]);

  const bezDruhu = await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(telo(undefined, "aaaaaaaaaaaaaaaa"), "ostatni", "neurceno", TED),
    TED,
    "aaaaaaaaaaaaaaaa",
  );
  overit("návštěva bez rozpoznání se zapíše", bezDruhu.stav, "ulozeno");
  overit("noví ani vracející se se nepředstírají", denZPameti(pamet)?.novi, 1);
  overit("vracející se zůstali na jedné", denZPameti(pamet)?.vracejici, 1);
  overit("neurčená oblast se přičetla", denZPameti(pamet)?.oblast.neurceno, 1);
  overit("návštěvy jsou tři", denZPameti(pamet)?.navstevy, 3);

  const nedostupne = vytvoritPametAnalytiky();
  let zapisu = 0;
  nedostupne.io.nacist = async () => {
    throw new Error("síť");
  };
  const puvodniUlozit = nedostupne.io.ulozit.bind(nedostupne.io);
  nedostupne.io.ulozit = async (...argumenty) => {
    zapisu += 1;
    return puvodniUlozit(...argumenty);
  };
  const vypadek = await zapsatPrirustek(
    nedostupne.io,
    prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED),
    TED,
    DOKLAD,
  );
  overit("nedostupné úložiště návštěvu nezapíše", vypadek.stav, "nedostupne");
  overit("při výpadku se nic neukládá", zapisu, 0);

  const poskozena = vytvoritPametAnalytiky();
  await zapsatPrirustek(
    poskozena.io,
    prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED),
    TED,
    DOKLAD,
  );
  const drive = poskozena.text(MESIC);
  poskozena.vlozit(MESIC, drive?.replace(`"${DOKLAD}"`, `"${DOKLAD}","${DOKLAD}"`) ?? "{");
  const odmitnuto = await zapsatPrirustek(
    poskozena.io,
    prirustekZNavstevy(telo("novy", DALSI), "android", "trebonsko", TED),
    TED,
    DALSI,
  );
  overit("poškozené doklady se nepřepíšou", odmitnuto.stav, "neplatnyDokument");
  overit("poškozený text zůstal", poskozena.text(MESIC)?.includes(`"${DOKLAD}","${DOKLAD}"`));

  const stare = vytvoritPametAnalytiky();
  await zapsatPrirustek(stare.io, prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED), TED);
  const bezPole = stare.text(MESIC) ?? "";
  overit("starší měsíc bez dokladů zůstává platný", !bezPole.includes("prijateDoklady") && cistMesic(JSON.parse(bezPole)) !== null);
  const doplneni = await zapsatPrirustek(
    stare.io,
    prirustekZNavstevy(telo("vracejici", DOKLAD), "ios", "neurceno", TED),
    TED,
    DOKLAD,
  );
  overit("doklad se doplní do staršího měsíce", doplneni.stav, "ulozeno");
  overit("starší měsíc má dvě návštěvy", denZPameti(stare)?.navstevy, 2);

  const otaceni = vytvoritPametAnalytiky();
  for (let poradi = 1; poradi <= ANALYTIKA_MAX_DOKLADU + 1; poradi += 1) {
    const doklad = poradi.toString(16).padStart(16, "0");
    const vysledek = await zapsatPrirustek(
      otaceni.io,
      prirustekZNavstevy(telo("novy", doklad), "android", "trebonsko", TED),
      TED,
      doklad,
    );
    if (vysledek.stav !== "ulozeno" || vysledek.uzPrijato) {
      overit(`doklad ${poradi} se zapíše poprvé`, false);
    }
  }
  overit("okno dokladů pojme jen poslední dávku", denZPameti(otaceni)?.navstevy, ANALYTIKA_MAX_DOKLADU + 1);
  const nejstarsi = "0000000000000001";
  const znovuStary = await zapsatPrirustek(
    otaceni.io,
    prirustekZNavstevy(telo("novy", nejstarsi), "android", "trebonsko", TED),
    TED,
    nejstarsi,
  );
  overit(
    "doklad mimo okno se může započítat znovu",
    znovuStary.stav === "ulozeno" && znovuStary.uzPrijato !== true,
  );
  const nejnovejsi = (ANALYTIKA_MAX_DOKLADU + 1).toString(16).padStart(16, "0");
  const znovuNovy = await zapsatPrirustek(
    otaceni.io,
    prirustekZNavstevy(telo("novy", nejnovejsi), "android", "trebonsko", TED),
    TED,
    nejnovejsi,
  );
  overit("doklad v okně se znovu nezapočítá", znovuNovy.stav === "ulozeno" && znovuNovy.uzPrijato, true);

  const soubeh = vytvoritPametAnalytiky();
  let cteni = 0;
  let otevrit: () => void = () => undefined;
  const bran = new Promise<void>((resolve) => {
    otevrit = resolve;
  });
  const puvodni = soubeh.io.nacist.bind(soubeh.io);
  soubeh.io.nacist = async (mesic) => {
    const vysledek = await puvodni(mesic);
    cteni += 1;
    if (cteni === 1) await bran;
    if (cteni === 2) otevrit();
    return vysledek;
  };
  const soucasne = await Promise.all([
    zapsatPrirustek(soubeh.io, prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED), TED, DOKLAD),
    zapsatPrirustek(soubeh.io, prirustekZNavstevy(telo("novy"), "android", "trebonsko", TED), TED, DOKLAD),
  ]);
  overit(
    "souběh téhož dokladu jednou přičte a jednou pozná opakování",
    soucasne.filter((vysledek) => vysledek.stav === "ulozeno" && vysledek.uzPrijato).length === 1 &&
      soucasne.every((vysledek) => vysledek.stav === "ulozeno"),
  );
  overit("souběh nezvedne návštěvu dvakrát", denZPameti(soubeh)?.navstevy, 1);

  const podklady = await cistRozsah(pamet.io, MESIC, MESIC);
  const zaloha = podklady.ok ? sestavitZalohuZCteni(podklady.polozky, TED) : null;
  const textZalohy = zaloha?.ok ? serializovatZalohu(zaloha.zaloha) : "";
  overit("záloha vysvětluje doklad a není to osoba", textZalohy.includes("prijateDoklady") && !textZalohy.includes("navstevnikId"));
  overit("záloha dál počítá jen s částí NA KOLE", textZalohy.includes("CELKEM") && !textZalohy.includes("\"cast\": \"ve-meste\""));
}

function zdroje(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const route = cist("src/app/api/na-kole/analytika/route.ts");
  const post = route.slice(route.indexOf("export async function POST"));
  const odeslani = cist("src/lib/na-kole/analytika/odeslani.ts");
  const branaOdeslani = cist("src/lib/brana/analytika/odeslani-navstevy.ts");
  const rozpoznani = cist("src/components/na-kole/NaKoleRozpoznaniNavstevy.tsx");
  const obrazovka = cist("src/components/na-kole/NaKoleObrazovka.tsx");
  const stranka = cist("src/components/na-kole/NaKoleStranka.tsx");
  const sprava = cist("src/app/na-kole/admin/analytika/page.tsx");

  overit(
    "vypnuté měření úložiště neotevírá",
    post.indexOf("jeSpolecneMereniZapnute") < post.indexOf("request.text") &&
      post.indexOf("jeSpolecneMereniZapnute") < post.indexOf("vytvoritBlobAnalytiky"),
  );
  overit("cizí metoda se odmítne", route.includes("{ status: 405 }"));
  overit("odpověď nevrací počítadla", post.includes("{ uspech: true }") && !post.includes("navstevy"));
  overit("endpoint není kulturní analytika", !route.includes("/api/brana/analytika") && !route.includes("data/brana-analytika"));
  overit("společný celek se nepočítá", !route.includes("ve-meste"));
  overit("odeslání čte vyloučení a nenastavuje ho", odeslani.includes("jeBranaAnalytikaVyloucena()") && !odeslani.includes("nastavitBranaVylouceni"));
  const odeslaniBeh = odeslani.slice(odeslani.indexOf("async function zahajitNavstevu"));
  const mereni = cist("src/lib/na-kole/analytika/mereni.ts");
  overit(
    "vyloučení je dřív než založení návštěvy",
    odeslaniBeh.indexOf("jeBranaAnalytikaVyloucena()") < odeslaniBeh.indexOf("rozhodnoutNavstevuNaKole"),
  );
  overit("požadavek nese cookie náhledu", odeslani.includes('credentials: "same-origin"') && !odeslani.includes('credentials: "omit"'));
  overit("401 uvolní návštěvu k opakování", odeslani.includes("status === 401") && odeslani.includes("uvolnitNavstevuPoNeautorizaci"));
  overit("kulturní odeslání zůstalo beze změny režimu", branaOdeslani.includes('credentials: "omit"'));
  overit("návrat do popředí se znovu posoudí", mereni.includes("visibilitychange") && mereni.includes("oznacitOdchodNaKole"));
  overit("selhání odeslání se spolkne", mereni.includes(".catch(() => undefined)"));
  overit("rozpoznání nic nevykresluje a nečeká na obsah", rozpoznani.includes("useEffect") && rozpoznani.includes("return null"));
  overit("obrazovka nemá vlastní značku návštěvy", obrazovka.includes("mereni ?") && !obrazovka.includes("sessionStorage"));
  overit(
    "měření NA KOLE jde přes společný přepínač a srdce zůstávají ve zkušebním běhu",
    stranka.includes("mereni={jeSpolecneMereniZapnute()}") &&
      stranka.includes("textPoctuSrdciNaKole(vztah, jeNaKoleTestovaciBeh())") &&
      !stranka.includes("na-kole/analytika"),
  );
  overit("správa jen čte podklady grafů", sprava.includes("nacistPodkladyGrafuNaKole") && !sprava.includes("zapsatPrirustek") && !sprava.includes("ulozit"));
  const obal = cist("src/components/na-kole/admin/SpolecnaAnalytikaGrafy.tsx");
  overit(
    "správa má stažení historie",
    sprava.includes("SpolecnaAnalytikaGrafy") && obal.includes("<StazeniHistorie />"),
  );
}

function spolecnaNavsteva(): void {
  const cas = TED.getTime();
  const root = fileURLToPath(new URL("..", import.meta.url));
  const zdroj = readFileSync(join(root, "src/lib/na-kole/analytika/spolecna-navsteva.ts"), "utf8");
  overit(
    "rozhodnutí neotevírá kulturní historii ani úložiště",
    !zdroj.includes("data/brana-analytika") &&
      !zdroj.includes("localStorage") &&
      !zdroj.includes("sessionStorage") &&
      !zdroj.includes("put("),
  );

  const prvniMesto = rozhodnoutSpolecnouNavstevu({
    stav: prazdnyStavSpolecneNavstevy(),
    cast: "mesto",
    ted: cas,
  });
  overit("přímý vstup do města založí jen CELKEM a VE MĚSTĚ", {
    celkem: prvniMesto.celkem,
    cast: prvniMesto.cast,
    prechod: prvniMesto.prechod,
    navstevnik: prvniMesto.navstevnik,
    zdroj: prvniMesto.zdroj,
    posledni: prvniMesto.stav.posledni,
  }, {
    celkem: true,
    cast: true,
    prechod: null,
    navstevnik: "novy",
    zdroj: true,
    posledni: "mesto",
  });

  const primoKolo = rozhodnoutSpolecnouNavstevu({
    stav: prazdnyStavSpolecneNavstevy(),
    cast: "kolo",
    ted: cas,
    uzNavstivil: true,
  });
  overit("přímý vstup na kolo založí CELKEM a NA KOLE bez přechodu", {
    celkem: primoKolo.celkem,
    cast: primoKolo.cast,
    prechod: primoKolo.prechod,
    navstevnik: primoKolo.navstevnik,
    mesto: primoKolo.stav.casti.mesto,
    kolo: primoKolo.stav.casti.kolo,
  }, {
    celkem: true,
    cast: true,
    prechod: null,
    navstevnik: "vracejici",
    mesto: false,
    kolo: true,
  });

  const obnoveni = rozhodnoutSpolecnouNavstevu({
    stav: prvniMesto.stav,
    cast: "mesto",
    ted: cas + 1_000,
    uzNavstivil: true,
  });
  overit("obnovení stejné části nic nepřidá", {
    celkem: obnoveni.celkem,
    cast: obnoveni.cast,
    prechod: obnoveni.prechod,
    navstevnik: obnoveni.navstevnik,
    zdroj: obnoveni.zdroj,
  }, {
    celkem: false,
    cast: false,
    prechod: null,
    navstevnik: null,
    zdroj: false,
  });

  const naKole = rozhodnoutSpolecnouNavstevu({ stav: obnoveni.stav, cast: "kolo", ted: cas + 2_000 });
  const zpet = rozhodnoutSpolecnouNavstevu({ stav: naKole.stav, cast: "mesto", ted: cas + 3_000 });
  const znovuKolo = rozhodnoutSpolecnouNavstevu({ stav: zpet.stav, cast: "kolo", ted: cas + 4_000 });
  overit("první přechod do NA KOLE část započte jednou", {
    celkem: naKole.celkem,
    cast: naKole.cast,
    prechod: naKole.prechod,
    zdroj: naKole.zdroj,
  }, { celkem: false, cast: true, prechod: "mesto-kolo", zdroj: false });
  overit("návrat do města je přechod a ne druhá návštěva města", {
    celkem: zpet.celkem,
    cast: zpet.cast,
    prechod: zpet.prechod,
  }, { celkem: false, cast: false, prechod: "kolo-mesto" });
  overit("opakované přepnutí započte přechod znovu a část nechá jednou", {
    celkem: znovuKolo.celkem,
    cast: znovuKolo.cast,
    prechod: znovuKolo.prechod,
    kolo: znovuKolo.stav.casti.kolo,
    mesto: znovuKolo.stav.casti.mesto,
  }, { celkem: false, cast: false, prechod: "mesto-kolo", kolo: true, mesto: true });

  const odchod = oznacitOdchodSpolecneNavstevy(prvniMesto.stav, cas + 10_000);
  const druhyOdchod = oznacitOdchodSpolecneNavstevy(odchod, cas + 20_000);
  overit("opakovaný odchod do pozadí čas neposouvá", druhyOdchod.skryto, cas + 10_000);
  const predHranici = rozhodnoutSpolecnouNavstevu({
    stav: odchod,
    cast: "kolo",
    ted: cas + 10_000 + NAVSTEVA_MIN_ODCHOD_MS - 1,
  });
  overit("návrat před třiceti minutami zůstává stejná návštěva", predHranici.celkem, false);
  overit("návrat před hranicí je přechod, ne nový CELKEM", predHranici.prechod, "mesto-kolo");
  const poHranici = rozhodnoutSpolecnouNavstevu({
    stav: odchod,
    cast: "kolo",
    ted: cas + 10_000 + NAVSTEVA_MIN_ODCHOD_MS,
    uzNavstivil: true,
  });
  overit("po třiceti minutách vznikne nová návštěva bez přechodu", {
    celkem: poHranici.celkem,
    cast: poHranici.cast,
    prechod: poHranici.prechod,
    navstevnik: poHranici.navstevnik,
    mesto: poHranici.stav.casti.mesto,
  }, {
    celkem: true,
    cast: true,
    prechod: null,
    navstevnik: "vracejici",
    mesto: false,
  });

  const kopie = structuredClone(prvniMesto.stav) as StavSpolecneNavstevy;
  const duplikat = rozhodnoutSpolecnouNavstevu({ stav: kopie, cast: "mesto", ted: cas + 5_000 });
  overit("duplikovaná záložka se stejnou částí návštěvu nezdvojí", {
    celkem: duplikat.celkem,
    cast: duplikat.cast,
    prechod: duplikat.prechod,
  }, { celkem: false, cast: false, prechod: null });
  const samostatna = rozhodnoutSpolecnouNavstevu({
    stav: prazdnyStavSpolecneNavstevy(),
    cast: "mesto",
    ted: cas,
    uzNavstivil: true,
  });
  overit("samostatně otevřená záložka založí vlastní CELKEM", samostatna.celkem && samostatna.navstevnik === "vracejici");

  const pred = prvniMesto.stav;
  rozhodnoutSpolecnouNavstevu({ stav: pred, cast: "kolo", ted: cas });
  overit("rozhodnutí původní stav nemění", pred.posledni === "mesto" && pred.casti.kolo === false);
  overit("neplatný čas rozhodnutí nechá stav", rozhodnoutSpolecnouNavstevu({
    stav: prazdnyStavSpolecneNavstevy(),
    cast: "mesto",
    ted: Number.NaN,
  }).celkem, false);
}

function spolecnyPanel(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const panelZdroj = cist("src/lib/na-kole/analytika/spolecna-navsteva-panel.ts");
  const napojeni = cist("src/lib/brana/analytika/napojeni-navstevy.ts");
  const mereni = cist("src/lib/na-kole/analytika/mereni.ts");
  const okno = panelZdroj.slice(panelZdroj.indexOf("export function zaznamenatSpolecnouCastVOkne"));
  const odesilac = panelZdroj.slice(panelZdroj.indexOf("export async function odeslatCekajiciSpolecne"));
  overit(
    "panel neposílá kulturní soubor",
    !panelZdroj.includes("data/brana-analytika") &&
      !panelZdroj.includes("put(") &&
      panelZdroj.includes("CESTA_NAVSTEVY_NA_KOLE") &&
      panelZdroj.includes("keepalive: true") &&
      panelZdroj.includes('credentials: "same-origin"'),
  );
  overit(
    "vypnuté odeslání frontu nezaloží",
    okno.includes("odesilat = false") &&
      okno.indexOf("if (!odesilat) return") >= 0 &&
      okno.indexOf("if (!odesilat) return") < okno.indexOf("pridatCekajiciSpolecne"),
  );
  overit(
    "doklad se maže až po potvrzení",
    odesilac.indexOf("odpoved?.ok === true") >= 0 &&
      odesilac.indexOf("odpoved?.ok === true") < odesilac.indexOf("dalsi.doklad !== polozka.doklad"),
  );
  overit(
    "panel značku návštěvníka nezapisuje",
    !panelZdroj.includes("setItem(KLIC_BRANA_UZ_NAVSTIVIL") &&
      !panelZdroj.includes("setItem(KLIC_NAVSTEVNIKA_NA_KOLE"),
  );

  const cas = TED.getTime();
  const trvale = panel();
  const sezeni = panel();
  const predZapisem = precistDosavadniNavstevu(trvale);
  const prvni = zaznamenatSpolecnouCast("mesto", cas, predZapisem, sezeni);
  oznacitPrvniPrijatouNavstevu(trvale);
  overit("nový návštěvník zůstane nový i po pozdějším zápisu značky", prvni.navstevnik, "novy");
  overit("pozdější značka už čtení mění", precistDosavadniNavstevu(trvale));
  overit(
    "společné úložiště značku neobsahuje",
    sezeni.data.has(KLIC_BRANA_UZ_NAVSTIVIL) === false && sezeni.data.has(KLIC_NAVSTEVNIKA_NA_KOLE) === false,
  );

  const jenKolo = panel();
  jenKolo.setItem(KLIC_NAVSTEVNIKA_NA_KOLE, "1");
  const jenMesto = panel();
  jenMesto.setItem(KLIC_BRANA_UZ_NAVSTIVIL, "1");
  overit("dosavadní návštěvník NA KOLE zůstává vracející se", precistDosavadniNavstevu(jenKolo));
  overit("dosavadní návštěvník města zůstává vracející se", precistDosavadniNavstevu(jenMesto));

  const naKole = zaznamenatSpolecnouCast("kolo", cas + 1_000, true, sezeni);
  const obnoveni = zaznamenatSpolecnouCast("kolo", cas + 2_000, true, sezeni);
  overit("přechod ve stejné záložce založí jen jednu část kola", {
    celkem: naKole.celkem,
    cast: naKole.cast,
    prechod: naKole.prechod,
  }, { celkem: false, cast: true, prechod: "mesto-kolo" });
  overit(
    "obnovení stránky společnou návštěvu nezdvojí",
    obnoveni.celkem === false && obnoveni.cast === false && obnoveni.prechod === null,
  );

  oznacitOdchodSpolecneVPanelu(cas + 3_000, sezeni);
  oznacitOdchodSpolecneVPanelu(cas + 4_000, sezeni);
  const ulozeno = JSON.parse(sezeni.data.get(KLIC_SPOLECNE_NAVSTEVY) ?? "{}") as { skryto?: number };
  overit("opakovaný odchod v panelu čas neposouvá", ulozeno.skryto, cas + 3_000);

  const predHraniciUloziste = panel();
  const poHraniciUloziste = panel();
  const skrytyStav = sezeni.data.get(KLIC_SPOLECNE_NAVSTEVY) ?? "";
  predHraniciUloziste.setItem(KLIC_SPOLECNE_NAVSTEVY, skrytyStav);
  poHraniciUloziste.setItem(KLIC_SPOLECNE_NAVSTEVY, skrytyStav);
  const predHranici = zaznamenatSpolecnouCast(
    "mesto",
    cas + 3_000 + NAVSTEVA_MIN_ODCHOD_MS - 1,
    true,
    predHraniciUloziste,
  );
  const poHranici = zaznamenatSpolecnouCast(
    "kolo",
    cas + 3_000 + NAVSTEVA_MIN_ODCHOD_MS,
    true,
    poHraniciUloziste,
  );
  overit(
    "návrat z pozadí před hranicí je přechod",
    predHranici.celkem === false && predHranici.prechod === "kolo-mesto",
  );
  overit("návrat z pozadí po hranici je nová návštěva", {
    celkem: poHranici.celkem,
    prechod: poHranici.prechod,
    navstevnik: poHranici.navstevnik,
  }, { celkem: true, prechod: null, navstevnik: "vracejici" });

  let shodilo = false;
  try {
    zaznamenatSpolecnouCast("mesto", cas, false, rozbityPanel());
    oznacitOdchodSpolecneVPanelu(cas, rozbityPanel());
    zaznamenatSpolecnouCast("mesto", cas, false, null);
    zaznamenatSpolecnouCastVOkne("mesto", cas);
    oznacitOdchodSpolecneVOkne(cas);
    const odpad = panel();
    odpad.setItem(KLIC_SPOLECNE_NAVSTEVY, "{");
    const zOdpadu = zaznamenatSpolecnouCast("mesto", cas, false, odpad);
    overit("poškozený stav panelu založí návštěvu", zOdpadu.celkem === true && zOdpadu.navstevnik === "novy");
  } catch {
    shodilo = true;
  }
  overit("nedostupné sessionStorage společné rozhodnutí neshodí", shodilo, false);

  const spusteni = napojeni.slice(napojeni.indexOf("export function spustitRozpoznaniNavstevyVOkne"));
  const kulturniNavrat = napojeni.slice(
    napojeni.indexOf("const priViditelnosti"),
    napojeni.indexOf('document.addEventListener("visibilitychange", priViditelnosti)'),
  );
  const zacit = mereni.slice(mereni.indexOf("const zacit = async"), mereni.indexOf("const zmeritProchazeni"));
  const mestoPredOdeslanim = spusteni.indexOf('zaznamenatSpolecnouCastVOkne("mesto"');
  const kulturniOdeslani = spusteni.indexOf("napojitRozpoznaniNavstevy");
  const vylouceniMesta = spusteni.indexOf("jeOdeslaniBranaAnalytikyPovoleno");
  const koloPredNavstevou = zacit.indexOf('zaznamenatSpolecnouCastVOkne("kolo"');
  const navstevaKola = zacit.indexOf("await zahajitNavstevu");
  const vylouceniKola = zacit.indexOf("vylouceno()");
  overit(
    "společné rozhodnutí města je před kulturním odesláním",
    mestoPredOdeslanim >= 0 && kulturniOdeslani >= 0 && mestoPredOdeslanim < kulturniOdeslani,
  );
  overit(
    "vyloučení je před společným stavem města",
    vylouceniMesta >= 0 && mestoPredOdeslanim >= 0 && vylouceniMesta < mestoPredOdeslanim,
  );
  overit("kulturní odeslání návštěvy zůstalo napojené", napojeni.includes("return odeslatRozpoznanouNavstevu"));
  overit(
    "návrat z pozadí kulturní návštěvu znovu neodešle",
    kulturniNavrat.includes("zaznamenatSpolecnouCastVOkne") &&
      !kulturniNavrat.includes("napojitRozpoznaniNavstevy") &&
      !kulturniNavrat.includes("odeslatRozpoznanouNavstevu"),
  );
  overit(
    "společné rozhodnutí kola je před návštěvou NA KOLE",
    koloPredNavstevou >= 0 && navstevaKola >= 0 && koloPredNavstevou < navstevaKola,
  );
  overit(
    "vyloučení NA KOLE je před společným stavem",
    vylouceniKola >= 0 && koloPredNavstevou >= 0 && vylouceniKola < koloPredNavstevou,
  );
  const hlavni = cist("src/components/brana/BranaHlavni.tsx");
  const rozpoznaniMesta = cist("src/components/brana/BranaRozpoznaniNavstevy.tsx");
  const kulturniOdesilac = cist("src/lib/brana/analytika/odeslani-navstevy.ts");
  const trasa = cist("src/app/api/na-kole/analytika/route.ts");
  overit(
    "město posílá společnou návštěvu jen při zapnutém měření",
    hlavni.includes("spolecneOdeslani={jeSpolecneMereniZapnute()}") &&
      hlavni.includes("smerNaKoleOtevreny={jeVerejneOtevreniNaKole()}") &&
      cist("src/lib/na-kole/verejne-otevreni.ts").includes(
        "return jeNaKoleTestovaciBeh() || jeNaKoleProdukcniBeh()",
      ) &&
      !hlavni.includes("na-kole/analytika") &&
      rozpoznaniMesta.includes("spolecneOdeslani = false") &&
      napojeni.includes("spolecneOdeslani = false"),
  );
  overit(
    "NA KOLE společnou návštěvu posílá a kulturní odeslání se nečeká",
    mereni.includes('zaznamenatSpolecnouCastVOkne("kolo", Date.now(), true)') &&
      !spusteni.includes("await zaznamenatSpolecnouCastVOkne") &&
      !spusteni.includes("await odeslatCekajiciSpolecne"),
  );
  const kulturniOdeslaniOkna = napojeni.slice(napojeni.indexOf("const odeslat: BranaAnalytikaOdesilac"));
  const sdileniOkna = napojeni.slice(napojeni.indexOf("export function zaznamenatKlikSdileniVOkne"));
  overit(
    "kulturní odeslání dál vynechává cookies",
    kulturniOdesilac.includes('credentials: "omit"') && napojeni.includes("return odeslatRozpoznanouNavstevu"),
  );
  overit(
    "pohled a scroll se přiřadí bez čekání na společný zápis",
    kulturniOdeslaniOkna.includes("if (spolecneOdeslani) zaraditMestskeUkazatele(pozadavek.body)") &&
      kulturniOdeslaniOkna.includes("return fetch(url, pozadavek)") &&
      !napojeni.includes("await odeslatCekajiciSpolecne") &&
      sdileniOkna.includes("jeSpolecneMereniZapnute()") &&
      !sdileniOkna.includes("await zaraditMestskeUkazatele") &&
      !sdileniOkna.includes("await odeslatKlikSdileni"),
  );
  const zapnuti = cist("src/lib/na-kole/analytika/zapnuti.ts");
  overit(
    "zkušební den je pevný a produkční zahájení je 12. 12. 2026",
    SPOLECNE_ZKUSEBNI_OD === "2026-12-08" &&
      SPOLECNE_MERENI_OD === "2026-12-12" &&
      zapnuti.includes("SPOLECNE_ZKUSEBNI_OD") &&
      zapnuti.includes("SPOLECNE_MERENI_OD !== null") &&
      trasa.includes("hraniceSpolecnehoMereni()") &&
      trasa.includes("prirazeni.den >= hranice") &&
      !trasa.includes("SPOLECNE_MERENI_OD") &&
      !trasa.includes("SPOLECNE_ZKUSEBNI_OD") &&
      !trasa.includes("dnesVPraze"),
  );
}

async function spolecneUlozeni(): Promise<void> {
  const zahajeni = "2099-06-15";
  const doklad = "abcdef0123456789";
  const klice = kliceSpolecnychUkazatelu();
  const ma = (klic: string) => klice.includes(klic);
  overit("produkční datum zahájení je 12. 12. 2026", SPOLECNE_MERENI_OD, "2026-12-12");
  overit(
    "společný den umí CELKEM, části a oba přechody",
    ma("celkem") && ma("casti.mesto") && ma("casti.kolo") && ma("prechody.mesto-kolo") && ma("prechody.kolo-mesto"),
  );
  overit(
    "společný den umí návštěvníka, ikonu, zařízení, oblast a zdroje",
    ma("novi") &&
      ma("vracejici") &&
      ma("spusteni.ikona") &&
      ma("spusteni.prohlizec") &&
      ma("zarizeni.android") &&
      ma("oblast.trebonsko") &&
      ma("oblast.mimo_trebonsko") &&
      ma("zdroje.qr") &&
      ma("zdroje.sdileni") &&
      ma("zdroje.trebondnes") &&
      ma("qrDesktop"),
  );
  overit(
    "společný den umí pohledy, scroll, setrvání, sdílení, Nakouknout a špendlík",
    ma("pohledy.mesto.7-dni.prvni") &&
      ma("pohledy.kolo.tyden.dalsi") &&
      ma("prochazeni.mesto.vyhled.konec") &&
      ma("prochazeni.kolo.dnes.delsi") &&
      ma("setrvani.mesto.soucetMs") &&
      ma("setrvani.kolo.pocet") &&
      ma("setrvani.navstevy") &&
      ma("sdileniKlik.mesto") &&
      ma("sdileniKlik.kolo") &&
      ma("nakouknout") &&
      ma("proklikTrebon") &&
      ma("spendlikKlik"),
  );
  overit(
    "společný den umí nabídku plochy po částech",
    ma("plocha.mesto.zobrazeni") &&
      ma("plocha.mesto.klik") &&
      ma("plocha.mesto.zavreni") &&
      ma("plocha.kolo.zobrazeni") &&
      ma("plocha.kolo.klik") &&
      ma("plocha.kolo.zavreni"),
  );

  const cas = TED.getTime();
  const otevreni = rozhodnoutSpolecnouNavstevu({ stav: prazdnyStavSpolecneNavstevy(), cast: "mesto", ted: cas });
  const skryto = oznacitOdchodSpolecneNavstevy(otevreni.stav, cas + 1_000);
  const navrat = rozhodnoutSpolecnouNavstevu({ stav: skryto, cast: "mesto", ted: cas + 2_000 });
  overit(
    "návrat z pozadí do stejné části není přechod",
    navrat.prechod === null && navrat.celkem === false && navrat.cast === false,
  );
  overit("návrat do stejné části nemá co uložit", prirustekZeSpolecnehoRozhodnuti(navrat), null);

  const pamet = vytvoritPametAnalytiky();
  const bezData = await zapsatSpolecnyPrirustek(pamet.io, { okamzik: TED, den: { celkem: 1 } }, TED, null);
  const predDnem = await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: okamzikZPrahy(2099, 6, 14, 12, 0), den: { celkem: 1 } },
    TED,
    zahajeni,
  );
  const prazdny = await zapsatSpolecnyPrirustek(pamet.io, { okamzik: TED, den: {} }, TED, zahajeni);
  overit(
    "odmítnuté společné zápisy úložiště neotevřou",
    bezData.stav === "odmitnuto" &&
      bezData.duvod === "nezahajeno" &&
      predDnem.stav === "odmitnuto" &&
      predDnem.duvod === "pred-zahajenim" &&
      prazdny.stav === "odmitnuto" &&
      pamet.cteni.length === 0 &&
      pamet.zapisy.length === 0,
  );

  const starsi = await zapsatPrirustek(
    pamet.io,
    sestavitPrirustek(TED, {
      navstevy: 3,
      novi: 3,
      spusteni: { prohlizec: 3 },
      zarizeni: { android: 3 },
      oblast: { trebonsko: 3 },
    }),
    TED,
  );
  const spolecnyDen = {
    celkem: 1,
    casti: { kolo: 1 },
    prechody: { "mesto-kolo": 1, "kolo-mesto": 0 },
    novi: 1,
    spusteni: { prohlizec: 1 },
    zarizeni: { android: 1 },
    oblast: { trebonsko: 1 },
    zdroje: { qr: 1 },
    qrDesktop: 1,
    pohledy: { mesto: { "7-dni": { prvni: 1 } }, kolo: { tyden: { dalsi: 1 } } },
    prochazeni: { kolo: { dnes: { delsi: 1 } } },
    setrvani: { mesto: { soucetMs: 1000, pocet: 1 } },
    sdileniKlik: { kolo: 1 },
    nakouknout: 1,
    spendlikKlik: 1,
    plocha: { mesto: { zobrazeni: 1, klik: 1 }, kolo: { zavreni: 1 } },
  };
  const zapsano = await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: TED, den: spolecnyDen },
    TED,
    zahajeni,
    doklad,
  );
  const dokument = cistMesic(JSON.parse(pamet.text("2099-06") ?? "null") as unknown);
  const podklad = dokument?.spolecne
    ? { stav: "platny" as const, dny: dokument.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit("starší návštěva NA KOLE zůstala na třech", starsi.stav === "ulozeno" && dokument?.dny["2099-06-15"]?.navstevy === 3);
  overit("společný přírůstek se uložil", zapsano.stav === "ulozeno");
  overit(
    "výslovná nula přechodu je nula",
    hodnotaSpolecnehoDne("2099-06-15", podklad, "prechody.kolo-mesto", zahajeni),
    { stav: "cislo", hodnota: 0 },
  );
  overit(
    "nezapsaná část města není nula",
    hodnotaSpolecnehoDne("2099-06-15", podklad, "casti.mesto", zahajeni),
    { stav: "chybi" },
  );
  overit(
    "chybějící ukazatel dne není nula",
    hodnotaSpolecnehoDne("2099-06-15", podklad, "vracejici", zahajeni),
    { stav: "chybi" },
  );
  overit(
    "Nakouknout se dá uložit",
    hodnotaSpolecnehoDne("2099-06-15", podklad, "nakouknout", zahajeni),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "plocha města se dá uložit po událostech",
    hodnotaSpolecnehoDne("2099-06-15", podklad, "plocha.mesto.klik", zahajeni),
    { stav: "cislo", hodnota: 1 },
  );

  const duplicita = await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: TED, den: { celkem: 1 } },
    TED,
    zahajeni,
    doklad,
  );
  const poDuplicite = cistMesic(JSON.parse(pamet.text("2099-06") ?? "null") as unknown);
  overit(
    "stejný doklad se podruhé nepřičte",
    duplicita.stav === "ulozeno" &&
      duplicita.uzPrijato === true &&
      poDuplicite?.spolecne?.dny["2099-06-15"]?.celkem === 1,
  );

  const pametKonfliktu = vytvoritPametAnalytiky();
  await zapsatPrirustek(
    pametKonfliktu.io,
    sestavitPrirustek(TED, { navstevy: 5, novi: 5, spusteni: { prohlizec: 5 } }),
    TED,
  );
  let prvniPokus = true;
  const puvodniUlozit = pametKonfliktu.io.ulozit.bind(pametKonfliktu.io);
  pametKonfliktu.io.ulozit = async (mesic, dokumentZapisu, etag) => {
    if (prvniPokus) {
      prvniPokus = false;
      const doc = JSON.parse(pametKonfliktu.text(mesic) ?? "null") as {
        dny: Record<string, { navstevy: number }>;
      };
      const den = doc.dny["2099-06-15"];
      if (den) den.navstevy += 1;
      pametKonfliktu.vlozit(mesic, JSON.stringify(doc));
      throw new BlobPreconditionFailedError();
    }
    return puvodniUlozit(mesic, dokumentZapisu, etag);
  };
  const poKonfliktu = await zapsatSpolecnyPrirustek(
    pametKonfliktu.io,
    { okamzik: TED, den: { celkem: 1 } },
    TED,
    zahajeni,
  );
  const dokumentKonfliktu = cistMesic(JSON.parse(pametKonfliktu.text("2099-06") ?? "null") as unknown);
  overit(
    "souběh zachová cizí přírůstek i společný součet",
    poKonfliktu.stav === "ulozeno" &&
      dokumentKonfliktu?.dny["2099-06-15"]?.navstevy === 6 &&
      dokumentKonfliktu.spolecne?.dny["2099-06-15"]?.celkem === 1,
  );

  const pametPoskozena = vytvoritPametAnalytiky();
  pametPoskozena.vlozit("2099-06", "{");
  const predPoskozenim = pametPoskozena.text("2099-06");
  const poskozeny = await zapsatSpolecnyPrirustek(
    pametPoskozena.io,
    { okamzik: TED, den: { celkem: 1 } },
    TED,
    zahajeni,
  );
  overit(
    "poškozený měsíc se nepřepíše",
    poskozeny.stav === "neplatnyDokument" && pametPoskozena.text("2099-06") === predPoskozenim,
  );

  overit(
    "chybějící měsíc není nula",
    hodnotaSpolecnehoDne("2099-07-01", { stav: "neexistuje" }, "celkem", zahajeni),
    { stav: "chybi" },
  );
  overit(
    "nedostupný měsíc není nula",
    hodnotaSpolecnehoDne("2099-06-15", { stav: "nedostupne" }, "celkem", zahajeni),
    { stav: "nedostupne" },
  );
  overit(
    "den před zahájením se nečte jako nula",
    hodnotaSpolecnehoDne("2099-06-14", podklad, "celkem", zahajeni),
    { stav: "nezahajeno" },
  );

  const tyden = ["2099-06-15", "2099-06-16", "2099-06-17", "2099-06-18", "2099-06-19", "2099-06-20", "2099-06-21"];
  overit(
    "neúplných sedm dní není nula",
    soucetSpolecnehoOkna(tyden, { "2099-06": podklad }, "celkem", zahajeni),
    { stav: "chybi" },
  );
  const konecTydne = okamzikZPrahy(2099, 6, 21, 12, 0);
  for (const den of tyden.slice(1)) {
    await zapsatSpolecnyPrirustek(
      pamet.io,
      { okamzik: okamzikZPrahy(2099, 6, Number(den.slice(8)), 12, 0), den: { celkem: 0 } },
      konecTydne,
      zahajeni,
    );
  }
  const poTydnu = cistMesic(JSON.parse(pamet.text("2099-06") ?? "null") as unknown);
  const podkladTydne = poTydnu?.spolecne
    ? { stav: "platny" as const, dny: poTydnu.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "úplných sedm dní sečte i nuly",
    soucetSpolecnehoOkna(tyden, { "2099-06": podkladTydne }, "celkem", zahajeni),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "okno před zahájením není nula",
    soucetSpolecnehoOkna(["2099-06-01", "2099-06-07"], { "2099-06": podkladTydne }, "celkem", zahajeni),
    { stav: "nezahajeno" },
  );
  overit(
    "rok po měsících neschová chybějící měsíc",
    souctySpolecnePoMesicich(
      ["2099-06-15", "2099-07-01"],
      { "2099-06": podkladTydne, "2099-07": { stav: "neexistuje" } },
      "celkem",
      zahajeni,
    ),
    [
      { mesic: "2099-06", stav: { stav: "cislo", hodnota: 1 } },
      { mesic: "2099-07", stav: { stav: "chybi" } },
    ],
  );

  const dalsiNavsteva = await zapsatPrirustek(
    pamet.io,
    sestavitPrirustek(konecTydne, { navstevy: 1, novi: 1, spusteni: { prohlizec: 1 } }),
    konecTydne,
  );
  const poNavsteve = cistMesic(JSON.parse(pamet.text("2099-06") ?? "null") as unknown);
  overit(
    "další návštěva NA KOLE společné součty nemaže",
    dalsiNavsteva.stav === "ulozeno" &&
      poNavsteve?.dny["2099-06-21"]?.navstevy === 1 &&
      poNavsteve.spolecne?.dny["2099-06-15"]?.celkem === 1 &&
      poNavsteve.dny["2099-06-15"]?.navstevy === 3,
  );

  const root = fileURLToPath(new URL("..", import.meta.url));
  const blob = readFileSync(join(root, "src/lib/na-kole/analytika/blob.ts"), "utf8");
  overit(
    "analytika používá soukromé volby a kulturní úložiště ne",
    blob.includes("jeNaKoleTestovaciBeh()") &&
      blob.includes("return volbySoukromehoUlozisteNaKole()") &&
      blob.includes('access: "private"') &&
      blob.indexOf("volbyAnalytiky()") < blob.indexOf("head(") &&
      blob.indexOf("volbyAnalytiky()") < blob.indexOf("put(") &&
      !blob.includes("data/brana-analytika") &&
      !blob.includes("BLOB_READ_WRITE_TOKEN") &&
      !blob.includes(", {}"),
  );
}

async function spolecneNapojeni(): Promise<void> {
  const uloziste = panel();
  const doklad = pridatCekajiciSpolecne(uloziste, { celkem: 1, casti: { mesto: 1 }, novi: 1 });
  overit("čekající doklad se zapíše před odesláním", typeof doklad === "string" && doklad.length === 16);
  let pokusu = 0;
  await odeslatCekajiciSpolecne(uloziste, async () => {
    pokusu += 1;
    return { ok: false };
  });
  await odeslatCekajiciSpolecne(uloziste, async () => {
    pokusu += 1;
    throw new Error("síť");
  });
  const poSelhani = JSON.parse(uloziste.data.get(KLIC_FRONTY_SPOLECNE) ?? "[]") as { doklad: string }[];
  overit("nepotvrzený doklad ve frontě zůstane", pokusu === 2 && poSelhani.some((polozka) => polozka.doklad === doklad));

  let shodilo = false;
  try {
    pridatCekajiciSpolecne(rozbityPanel(), { celkem: 1 });
    await odeslatCekajiciSpolecne(rozbityPanel(), async () => {
      throw new Error("síť");
    });
    zaznamenatSpolecnouCastVOkne("mesto", TED.getTime(), true);
  } catch {
    shodilo = true;
  }
  overit("selhání společného odeslání stránku neshodí", shodilo, false);
  overit(
    "selhání stránky čekající doklad nesmaže",
    (JSON.parse(uloziste.data.get(KLIC_FRONTY_SPOLECNE) ?? "[]") as { doklad: string }[]).some(
      (polozka) => polozka.doklad === doklad,
    ),
  );

  await odeslatCekajiciSpolecne(uloziste, async () => ({ ok: true }));
  overit(
    "potvrzený doklad z fronty zmizí",
    (JSON.parse(uloziste.data.get(KLIC_FRONTY_SPOLECNE) ?? "[]") as { doklad: string }[]).some(
      (polozka) => polozka.doklad === doklad,
    ),
    false,
  );

  const cesta = panel();
  const mesto = pridatCekajiciSpolecne(cesta, { celkem: 1, casti: { mesto: 1 }, novi: 1 });
  const tela: string[] = [];
  await odeslatCekajiciSpolecne(cesta, async (telo) => {
    tela.push(telo);
    return { ok: true };
  });
  const kolo = pridatCekajiciSpolecne(cesta, { casti: { kolo: 1 }, prechody: { "mesto-kolo": 1 } });
  await odeslatCekajiciSpolecne(cesta, async (telo) => {
    tela.push(telo);
    return { ok: true };
  });
  const dokladyCesty = tela.map((telo) => (JSON.parse(telo) as { doklad: string }).doklad);
  overit("přechod odešle každý doklad jednou", dokladyCesty, [mesto, kolo]);

  const sezeni = panel();
  const cas = TED.getTime();
  const prvni = zaznamenatSpolecnouCast("mesto", cas, false, sezeni);
  const den = prirustekZeSpolecnehoRozhodnuti(prvni);
  if (den) pridatCekajiciSpolecne(sezeni, den);
  const navrat = zaznamenatSpolecnouCast("mesto", cas + 1_000, false, sezeni);
  overit("návrat do stejné části do fronty nic nepřidá", prirustekZeSpolecnehoRozhodnuti(navrat), null);
  overit(
    "fronta po návratu má jediný doklad",
    (JSON.parse(sezeni.data.get(KLIC_FRONTY_SPOLECNE) ?? "[]") as unknown[]).length,
    1,
  );

  const pamet = vytvoritPametAnalytiky();
  const den8 = okamzikZPrahy(2026, 12, 8, 12, 0);
  const den9 = okamzikZPrahy(2026, 12, 9, 12, 0);
  const spolecnyDoklad = "aaaaaaaaaaaaaaaa";
  const prvniDen = await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: den8, den: { celkem: 1, casti: { mesto: 1 }, novi: 1 } },
    den9,
    SPOLECNE_ZKUSEBNI_OD,
    spolecnyDoklad,
  );
  const opakovani = await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: den8, den: { celkem: 1, casti: { mesto: 1 }, novi: 1 } },
    den9,
    SPOLECNE_ZKUSEBNI_OD,
    spolecnyDoklad,
  );
  await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: den9, den: { celkem: 1, casti: { kolo: 1 }, novi: 1 } },
    den9,
    SPOLECNE_ZKUSEBNI_OD,
    "bbbbbbbbbbbbbbbb",
  );
  const dokument = cistMesic(JSON.parse(pamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podklad = dokument?.spolecne
    ? { stav: "platny" as const, dny: dokument.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "stejný doklad společnou návštěvu nezdvojí",
    prvniDen.stav === "ulozeno" && opakovani.stav === "ulozeno" && opakovani.uzPrijato === true,
  );
  overit(
    "starší zkušební den zůstane vidět i po dalším dni",
    hodnotaSpolecnehoDne("2026-12-08", podklad, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "další zkušební den se přičte zvlášť",
    hodnotaSpolecnehoDne("2026-12-09", podklad, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );

  const navsteva = telo("novy", "cccccccccccccccc");
  overit("návštěva části nemá společný stín CELKEM", prirustekSpolecnyZUdalosti(navsteva), null);
  const zapisNavstevy = await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(navsteva, "android", "trebonsko", den8),
    den8,
    navsteva.doklad,
    null,
  );
  const poNavsteve = cistMesic(JSON.parse(pamet.text("2026-12") ?? "null") as unknown, "2026-12");
  overit(
    "návštěva NA KOLE nezvedne společné CELKEM",
    zapisNavstevy.stav === "ulozeno" &&
      poNavsteve?.dny["2026-12-08"]?.navstevy === 1 &&
      poNavsteve.spolecne?.dny["2026-12-08"]?.celkem === 1,
  );

  const pohledPamet = vytvoritPametAnalytiky();
  const pohled = cistUdalostAnalytiky({
    typ: "pohled",
    pohled: "dnes",
    raz: "prvni",
    doklad: "dddddddddddddddd",
  });
  const stin = pohled ? prirustekSpolecnyZUdalosti(pohled) : null;
  const prvniPohled = pohled
    ? await zapsatPrirustek(
        pohledPamet.io,
        prirustekZUdalosti(pohled, "android", "trebonsko", den8),
        den8,
        pohled.doklad,
        stin,
      )
    : null;
  const druhyPohled = pohled
    ? await zapsatPrirustek(
        pohledPamet.io,
        prirustekZUdalosti(pohled, "android", "trebonsko", den8),
        den8,
        pohled.doklad,
        stin,
      )
    : null;
  const poPohledu = cistMesic(JSON.parse(pohledPamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladPohledu = poPohledu?.spolecne
    ? { stav: "platny" as const, dny: poPohledu.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "pohled NA KOLE se připíše ke kolu a ne k CELKEM",
    prvniPohled?.stav === "ulozeno" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladPohledu, "pohledy.kolo.dnes.prvni", SPOLECNE_ZKUSEBNI_OD).stav ===
        "cislo" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladPohledu, "celkem", SPOLECNE_ZKUSEBNI_OD).stav === "chybi" &&
      poPohledu?.dny["2026-12-08"]?.navstevy !== 1,
  );
  overit(
    "opakovaný doklad pohledu stín nezdvojí",
    druhyPohled?.stav === "ulozeno" &&
      druhyPohled.uzPrijato === true &&
      hodnotaSpolecnehoDne("2026-12-08", podkladPohledu, "pohledy.kolo.dnes.prvni", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );

  overit(
    "prohlížeč nesmí poslat zařízení ani oblast",
    cistDavkuAnalytiky({
      typ: "spolecne",
      doklad: "eeeeeeeeeeeeeeee",
      den: { celkem: 1, zarizeni: { android: 1 } },
    }),
    null,
  );
  overit(
    "server doplní zařízení jen u nové společné návštěvy",
    doplnitPuvodSpolecne({ celkem: 1, casti: { mesto: 1 } }, "android", "trebonsko").zarizeni?.android === 1 &&
      doplnitPuvodSpolecne({ casti: { kolo: 1 }, prechody: { "mesto-kolo": 1 } }, "android", "trebonsko").zarizeni ===
        undefined,
  );

  const navstevaMesta = prirustekSpolecnyZKulturniDavky({
    udalosti: [{ typ: "navsteva", spusteni: "prohlizec", navstevnik: "novy", zdroj: "qr", qrDesktop: true }],
  });
  const pohledMesta = prirustekSpolecnyZKulturniDavky({
    udalosti: [
      { typ: "navsteva", spusteni: "ikona", navstevnik: "vracejici", zdroj: "sdileni" },
      { typ: "pohled", pohled: "dnes", raz: "prvni" },
    ],
  });
  const scrollMesta = prirustekSpolecnyZKulturniDavky({
    udalosti: [
      { typ: "prochazeni", pohled: "vikend", metrika: "delsi" },
      { typ: "prochazeni", pohled: "vikend", metrika: "konec" },
    ],
  });
  overit("kulturní návštěva společný den nezaloží", navstevaMesta, null);
  overit("pohled města nezvedne CELKEM", pohledMesta, { pohledy: { mesto: { dnes: { prvni: 1 } } } });
  overit("scroll města se složí do jednoho dne a nezvedne CELKEM", scrollMesta, {
    prochazeni: { mesto: { vikend: { delsi: 1, konec: 1 } } },
  });
  overit(
    "kulturní setrvání se do společného dne nepřenáší",
    prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "setrvani", ms: 1_000, pocet: 1 }] }) === null,
  );
  const prijemZdroj = readFileSync(
    join(fileURLToPath(new URL("..", import.meta.url)), "src/lib/na-kole/analytika/prijem.ts"),
    "utf8",
  );
  const mereniZdroj = readFileSync(
    join(fileURLToPath(new URL("..", import.meta.url)), "src/lib/na-kole/analytika/mereni.ts"),
    "utf8",
  );
  const napojeniZdroj = readFileSync(
    join(fileURLToPath(new URL("..", import.meta.url)), "src/lib/brana/analytika/napojeni-navstevy.ts"),
    "utf8",
  );
  overit(
    "setrvání města používá stejná pravidla a kulturní historii nedoplňuje",
    napojeniZdroj.includes('const KLIC_SETRVANI_MESTA = "brana_setrvani_mesta"') &&
      napojeniZdroj.includes("const PRODLENI_ODESLANI_MS = 60_000") &&
      napojeniZdroj.includes('document.visibilityState === "visible" && document.hasFocus()') &&
      napojeniZdroj.includes('window.addEventListener("blur"') &&
      napojeniZdroj.includes("spolecneOdeslani ? spustitSetrvaniMesta") &&
      !napojeniZdroj.includes("na_kole_analytika_setrvani") &&
      !napojeniZdroj.includes("dobaZobrazeni") &&
      !napojeniZdroj.includes("data/brana-analytika") &&
      !prijemZdroj.includes("dobaZobrazeni") &&
      mereniZdroj.includes("KLIC_SETRVANI_NA_KOLE") &&
      mereniZdroj.includes("const PRODLENI_ODESLANI_MS = 60_000") &&
      mereniZdroj.includes('document.visibilityState === "visible" && document.hasFocus()'),
  );

  const usekMesta = uzavritUsek(otevritUsek(pocatecniStavSetrvani(), 0), 10_000);
  const usekKola = uzavritUsek(otevritUsek(pocatecniStavSetrvani(), 10_000), 18_000);
  const davkaMesta = pripravitDavkuSetrvani(usekMesta, () => "aaaaaaaaaaaaaaaa");
  const davkaKola = pripravitDavkuSetrvani(usekKola, () => "bbbbbbbbbbbbbbbb");
  const poPotvrzeni = potvrditDavkuSetrvani(davkaMesta.stav);
  const dalsiDavka = pripravitDavkuSetrvani(
    uzavritUsek(otevritUsek(poPotvrzeni, 20_000), 25_000),
    () => "cccccccccccccccc",
  );
  const novaDavka = pripravitDavkuSetrvani(
    uzavritUsek(
      otevritUsek(oznacitNovouNavstevuSetrvani(potvrditDavkuSetrvani(dalsiDavka.stav)), 30_000),
      38_000,
    ),
    () => "dddddddddddddddd",
  );
  const usekStropu = uzavritUsek(otevritUsek(pocatecniStavSetrvani(), 0), DOBA_SETRVANI_STROP_MS + 5_000);
  overit("úsek mimo popředí dobu nepřidá", uzavritUsek(pocatecniStavSetrvani(), 10_000).nahromadenoMs, 0);
  overit("přepnutí části nepřenese čas města na kolo", {
    mesto: davkaMesta.davka?.ms,
    kolo: davkaKola.davka?.ms,
  }, { mesto: 10_000, kolo: 8_000 });
  overit("první dávka města se do průměru počítá jednou", davkaMesta.davka?.pocet, 1);
  overit("návrat do stejné návštěvy počet nezvedne", dalsiDavka.davka?.pocet, 0);
  overit(
    "nové CELKEM obnoví počet i strop hodiny",
    novaDavka.davka?.pocet === 1 && usekStropu.nahromadenoMs === DOBA_SETRVANI_STROP_MS,
  );

  const denMestaPrvni = prirustekSetrvaniMesta(10_000, 1);
  const denMestaDruhy = prirustekSetrvaniMesta(5_000, 0);
  const denKola = prirustekSpolecnyZUdalosti({ typ: "setrvani", ms: 8_000, pocet: 1, doklad: "eeeeeeeeeeeeeeee" });
  overit("dávka města nezvedne CELKEM", denMestaPrvni, { setrvani: { mesto: { soucetMs: 10_000, pocet: 1 } } });
  overit("neplatná doba města se nepřenese", prirustekSetrvaniMesta(0, 1), null);

  const pametDoby = vytvoritPametAnalytiky();
  const casDoby = okamzikZPrahy(2026, 12, 8, 12, 0);
  await zapsatSpolecnyPrirustek(
    pametDoby.io,
    { okamzik: casDoby, den: { celkem: 1, casti: { mesto: 1, kolo: 1 } } },
    casDoby,
    SPOLECNE_ZKUSEBNI_OD,
    "1111111111111111",
  );
  if (denMestaPrvni && denMestaDruhy && denKola) {
    await zapsatSpolecnyPrirustek(
      pametDoby.io,
      { okamzik: casDoby, den: denMestaPrvni },
      casDoby,
      SPOLECNE_ZKUSEBNI_OD,
      "2222222222222222",
    );
    await zapsatSpolecnyPrirustek(
      pametDoby.io,
      { okamzik: casDoby, den: denMestaDruhy },
      casDoby,
      SPOLECNE_ZKUSEBNI_OD,
      "3333333333333333",
    );
    await zapsatSpolecnyPrirustek(
      pametDoby.io,
      { okamzik: casDoby, den: denMestaDruhy },
      casDoby,
      SPOLECNE_ZKUSEBNI_OD,
      "3333333333333333",
    );
    await zapsatSpolecnyPrirustek(
      pametDoby.io,
      { okamzik: casDoby, den: denKola },
      casDoby,
      SPOLECNE_ZKUSEBNI_OD,
      "4444444444444444",
    );
  }
  const poDobe = cistMesic(JSON.parse(pametDoby.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladDoby = poDobe?.spolecne
    ? { stav: "platny" as const, dny: poDobe.spolecne.dny }
    : { stav: "neexistuje" as const };
  const msMesta = hodnotaSpolecnehoDne("2026-12-08", podkladDoby, "setrvani.mesto.soucetMs", SPOLECNE_ZKUSEBNI_OD);
  const pocetMesta = hodnotaSpolecnehoDne("2026-12-08", podkladDoby, "setrvani.mesto.pocet", SPOLECNE_ZKUSEBNI_OD);
  const msKola = hodnotaSpolecnehoDne("2026-12-08", podkladDoby, "setrvani.kolo.soucetMs", SPOLECNE_ZKUSEBNI_OD);
  const pocetKola = hodnotaSpolecnehoDne("2026-12-08", podkladDoby, "setrvani.kolo.pocet", SPOLECNE_ZKUSEBNI_OD);
  overit(
    "obě části drží vlastní dobu a CELKEM zůstane jedna",
    msMesta.stav === "cislo" &&
      msMesta.hodnota === 15_000 &&
      pocetMesta.stav === "cislo" &&
      pocetMesta.hodnota === 1 &&
      msKola.stav === "cislo" &&
      msKola.hodnota === 8_000 &&
      pocetKola.stav === "cislo" &&
      pocetKola.hodnota === 1 &&
      hodnotaSpolecnehoDne("2026-12-08", podkladDoby, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "průměr CELKEM počítá návštěvu obou částí jednou",
    prumerDobySetrvaniCelkem(15_000, 8_000, 1),
    23_000,
  );
  overit("dvě hlásící návštěvy mají průměr z obou", prumerDobySetrvaniCelkem(15_000, 8_000, 2), 11_500);

  const davkaMestaZdroj = napojeniZdroj.slice(
    napojeniZdroj.indexOf("async function odeslatDavkuSetrvaniMesta"),
    napojeniZdroj.indexOf("function spustitSetrvaniMesta"),
  );
  const davkaKolaZdroj = mereniZdroj.slice(
    mereniZdroj.indexOf("async function odeslatSetrvani"),
    mereniZdroj.indexOf("export function spustitMereniNaKole"),
  );
  const navratMesta = napojeniZdroj.slice(
    napojeniZdroj.indexOf("const obnovitNavstevu"),
    napojeniZdroj.indexOf("obnovitNavstevu(novaNavsteva)"),
  );
  overit(
    "hlášení se přidrží před zápisem a přechod ho neuvolní",
    davkaMestaZdroj.indexOf("ulozitHlaseniSetrvani") < davkaMestaZdroj.indexOf("await fetch") &&
      davkaKolaZdroj.indexOf("ulozitHlaseniSetrvani") < davkaKolaZdroj.indexOf("await odeslatTeloAnalytiky") &&
      davkaKolaZdroj.includes("pocet: davka.pocet") &&
      navratMesta.indexOf("if (!jeNova) return") < navratMesta.indexOf("ulozitHlaseniSetrvani") &&
      napojeniZdroj.includes("setrvani?.priNavratu(navrat?.celkem === true)"),
  );

  const dokladKola = "aaaaaaaaaaaaaaaa";
  const dokladMesta = "bbbbbbbbbbbbbbbb";
  const schranka = panel();
  const prvniHlaseni = rozhodnoutHlaseniSetrvani(precistHlaseniSetrvani(schranka), { doklad: dokladKola, pocet: 1 });
  ulozitHlaseniSetrvani(schranka, prvniHlaseni.doklad);
  const poPrechodu = rozhodnoutHlaseniSetrvani(precistHlaseniSetrvani(schranka), { doklad: dokladMesta, pocet: 1 });
  ulozitHlaseniSetrvani(schranka, poPrechodu.doklad);
  const opakovaneHlaseni = rozhodnoutHlaseniSetrvani(precistHlaseniSetrvani(schranka), {
    doklad: dokladKola,
    pocet: 1,
  });
  overit(
    "přechod před potvrzením nechá jedničku prvnímu dokladu",
    prvniHlaseni.navstevy === 1 &&
      poPrechodu.navstevy === 0 &&
      opakovaneHlaseni.navstevy === 1 &&
      precistHlaseniSetrvani(schranka) === dokladKola,
  );
  const cekajici = pripravitDavkuSetrvani(uzavritUsek(otevritUsek(pocatecniStavSetrvani(), 0), 4_000), () => dokladKola);
  const predUvolnenim = cekajici.stav.ceka ? { ...cekajici.stav, poPotvrzeniVynulovat: true } : cekajici.stav;
  overit(
    "nepotvrzená dávka drží doklad i při nové návštěvě",
    dokladHlaseniPoZmeneNavstevy(predUvolnenim, dokladKola),
    dokladKola,
  );
  const poUvolneni = potvrditDavkuSetrvani(predUvolnenim);
  overit("opožděné potvrzení doklad uvolní", dokladHlaseniPoZmeneNavstevy(poUvolneni, dokladKola), null);
  overit(
    "rozbité úložiště hlášení shodí na prázdný doklad",
    precistHlaseniSetrvani(rozbityPanel()) === null,
  );

  const denMestaPoPrechodu = prirustekSetrvaniMesta(10_000, 1, poPrechodu.navstevy);
  const denKolaPoPrechodu = prirustekSpolecnyZUdalosti({
    typ: "setrvani",
    ms: 8_000,
    pocet: 1,
    doklad: dokladKola,
    navstevy: prvniHlaseni.navstevy,
  });
  const denKolaBezeNavstevy = prirustekZUdalosti(
    { typ: "setrvani", ms: 8_000, pocet: 1, doklad: dokladKola, navstevy: 1 },
    "android",
    "trebonsko",
    casDoby,
  );
  overit(
    "jednička průměru nezaloží návštěvu NA KOLE",
    denKolaBezeNavstevy.navstevy === 0 && denKolaBezeNavstevy.dobaSetrvaniPocet === 1,
  );
  const pametPrechodu = vytvoritPametAnalytiky();
  await zapsatSpolecnyPrirustek(
    pametPrechodu.io,
    { okamzik: casDoby, den: { celkem: 1, casti: { mesto: 1, kolo: 1 } } },
    casDoby,
    SPOLECNE_ZKUSEBNI_OD,
    "1111111111111111",
  );
  await zapsatSpolecnyPrirustek(
    pametPrechodu.io,
    { okamzik: casDoby, den: { celkem: 1 } },
    casDoby,
    SPOLECNE_ZKUSEBNI_OD,
    "2222222222222222",
  );
  if (denMestaPoPrechodu && denKolaPoPrechodu) {
    await zapsatSpolecnyPrirustek(
      pametPrechodu.io,
      { okamzik: casDoby, den: denMestaPoPrechodu },
      casDoby,
      SPOLECNE_ZKUSEBNI_OD,
      dokladMesta,
    );
    await zapsatPrirustek(pametPrechodu.io, denKolaBezeNavstevy, casDoby, dokladKola, denKolaPoPrechodu);
    await zapsatPrirustek(pametPrechodu.io, denKolaBezeNavstevy, casDoby, dokladKola, denKolaPoPrechodu);
  }
  const poPrechoduMesic = cistMesic(JSON.parse(pametPrechodu.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladPrechodu = poPrechoduMesic?.spolecne
    ? { stav: "platny" as const, dny: poPrechoduMesic.spolecne.dny }
    : { stav: "neexistuje" as const };
  const navstevyHlaseni = hodnotaSpolecnehoDne("2026-12-08", podkladPrechodu, "setrvani.navstevy", SPOLECNE_ZKUSEBNI_OD);
  const celkemPrechodu = hodnotaSpolecnehoDne("2026-12-08", podkladPrechodu, "celkem", SPOLECNE_ZKUSEBNI_OD);
  const msMestaPrechodu = hodnotaSpolecnehoDne(
    "2026-12-08",
    podkladPrechodu,
    "setrvani.mesto.soucetMs",
    SPOLECNE_ZKUSEBNI_OD,
  );
  const msKolaPrechodu = hodnotaSpolecnehoDne(
    "2026-12-08",
    podkladPrechodu,
    "setrvani.kolo.soucetMs",
    SPOLECNE_ZKUSEBNI_OD,
  );
  overit(
    "jmenovatel je počet hlášení, ne CELKEM ani součet částí",
    navstevyHlaseni.stav === "cislo" &&
      navstevyHlaseni.hodnota === 1 &&
      celkemPrechodu.stav === "cislo" &&
      celkemPrechodu.hodnota === 2 &&
      msMestaPrechodu.stav === "cislo" &&
      msKolaPrechodu.stav === "cislo" &&
      prumerDobySetrvaniCelkem(msMestaPrechodu.hodnota, msKolaPrechodu.hodnota, navstevyHlaseni.hodnota),
    18_000,
  );

  const mestoPamet = vytvoritPametAnalytiky();
  const denMesta = okamzikZPrahy(2026, 12, 8, 12, 0);
  await zapsatSpolecnyPrirustek(
    mestoPamet.io,
    { okamzik: denMesta, den: { celkem: 1, casti: { mesto: 1 }, novi: 1 } },
    denMesta,
    SPOLECNE_ZKUSEBNI_OD,
    "1111111111111111",
  );
  const zapisPohledu = pohledMesta
    ? await zapsatSpolecnyPrirustek(
        mestoPamet.io,
        { okamzik: denMesta, den: pohledMesta },
        denMesta,
        SPOLECNE_ZKUSEBNI_OD,
        "2222222222222222",
      )
    : null;
  const zapisScrollu = scrollMesta
    ? await zapsatSpolecnyPrirustek(
        mestoPamet.io,
        { okamzik: denMesta, den: scrollMesta },
        denMesta,
        SPOLECNE_ZKUSEBNI_OD,
        "3333333333333333",
      )
    : null;
  const opakovanyScroll = scrollMesta
    ? await zapsatSpolecnyPrirustek(
        mestoPamet.io,
        { okamzik: denMesta, den: scrollMesta },
        denMesta,
        SPOLECNE_ZKUSEBNI_OD,
        "3333333333333333",
      )
    : null;
  const poMeste = cistMesic(JSON.parse(mestoPamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladMesta = poMeste?.spolecne
    ? { stav: "platny" as const, dny: poMeste.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "pohled a scroll nechají CELKEM na jedné",
    zapisPohledu?.stav === "ulozeno" &&
      zapisScrollu?.stav === "ulozeno" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladMesta, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "pohled města se zapíše vedle CELKEM",
    hodnotaSpolecnehoDne("2026-12-08", podkladMesta, "pohledy.mesto.dnes.prvni", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "opakovaný doklad scrollu města součet nezdvojí",
    opakovanyScroll?.stav === "ulozeno" &&
      opakovanyScroll.uzPrijato === true &&
      hodnotaSpolecnehoDne("2026-12-08", podkladMesta, "prochazeni.mesto.vikend.konec", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
}

async function nakouknout(): Promise<void> {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const obrazovka = readFileSync(join(root, "src/components/na-kole/NaKoleObrazovka.tsx"), "utf8");
  const stranka = readFileSync(join(root, "src/components/na-kole/NaKoleStranka.tsx"), "utf8");
  const route = readFileSync(join(root, "src/app/api/na-kole/analytika/route.ts"), "utf8");
  const klik = obrazovka.slice(
    obrazovka.indexOf("function zaznamenatKlikNakouknout"),
    obrazovka.indexOf("export function NaKoleObrazovka"),
  );
  const predel = obrazovka.slice(
    obrazovka.indexOf("{castiSeznamu.predel ? ("),
    obrazovka.indexOf("{castiSeznamu.ostatni ? ("),
  );
  overit(
    "předěl zůstane mezi neprázdnými skupinami",
    zobrazeniPlovoucihoPredelu(2, 1).predel === true &&
      zobrazeniPlovoucihoPredelu(0, 3).predel === false &&
      zobrazeniPlovoucihoPredelu(4, 0).predel === false &&
      obrazovka.includes("zobrazeniPlovoucihoPredelu(vyber.length, ostatni.length)") &&
      predel.includes('className="na-kole-propojeni"') &&
      predel.includes("na-kole-propojeni-znacka") &&
      predel.includes('className="na-kole-propojeni-text"') &&
      predel.includes("na-kole-propojeni-popis") &&
      predel.includes("{TEXT_POZVANKY_TREBON}") &&
      predel.includes("href={odkazTrebon}") &&
      predel.includes("onClick={zaznamenatKlikNakouknout}") &&
      predel.includes('color: "inherit"') &&
      predel.includes('textDecoration: "none"') &&
      predel.includes('display: "block"'),
  );
  overit(
    "otevření odkazu nečeká na analytiku",
    klik.includes('void zaznamenatAkciNaKole("nakouknout")') &&
      klik.includes(".catch(() => undefined)") &&
      !klik.includes("await") &&
      !klik.includes("preventDefault"),
  );
  overit(
    "Nakouknout nezapisuje kulturní proklik",
    !obrazovka.includes("odeslatKlikNaTrebon") && !obrazovka.includes("proklikTrebon"),
  );
  overit(
    "cíl je kulturní adresa Třeboně",
    stranka.includes("odkazNaTrebonSPolozkou(branaOdkazNaTrebon(host), pozvanka?.id)") &&
      stranka.includes("odkazTrebon={"),
  );
  overit(
    "subdoména otevře Třeboň s položkou",
    odkazNaTrebonSPolozkou(branaOdkazNaTrebon("brana.trebonpocelyrok.cz:443"), "divadlo"),
    `${TREBON_PRODUKCNI_URL}?polozka=divadlo`,
  );
  overit(
    "mimo subdoménu zůstane kořen s položkou",
    odkazNaTrebonSPolozkou(branaOdkazNaTrebon("localhost:3000"), "a b"),
    "/?polozka=a%20b",
  );
  overit(
    "bez prolnutí se cíl nemění",
    odkazNaTrebonSPolozkou(branaOdkazNaTrebon("brana.trebonpocelyrok.cz"), undefined),
    TREBON_PRODUKCNI_URL,
  );
  overit("text pozvánky zůstane Nakouknout do Třeboně", TEXT_POZVANKY_TREBON, "Nakouknout do Třeboně");

  const post = route.slice(route.indexOf("export async function POST"));
  overit(
    "společný stín kliknutí je až od zkušebního dne",
    post.includes("prirustekSpolecnyZUdalosti(telo)") && post.includes("prirazeni.den >= hranice"),
  );
  overit("kulturní proklik je vlastní počet a nezvedne CELKEM", prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "proklikTrebon" }] }), {
    proklikTrebon: 1,
  });
  const obrazovkaMesta = readFileSync(join(root, "src/components/brana/BranaObrazovka.tsx"), "utf8");
  const napojeniProkliku = readFileSync(join(root, "src/lib/brana/analytika/napojeni-navstevy.ts"), "utf8");
  const obsluhaProkliku = obrazovkaMesta.slice(
    obrazovkaMesta.indexOf("function zaznamenatKlikNaTrebon"),
    obrazovkaMesta.indexOf("function zalomPredlozky"),
  );
  const funkceProkliku = napojeniProkliku.slice(napojeniProkliku.indexOf("export function zaznamenatKlikNaTrebonVOkne"));
  overit(
    "zápatí zůstane odkazem a na proklik se nečeká",
    obrazovkaMesta.includes("onClick={zaznamenatKlikNaTrebon}") &&
      obrazovkaMesta.includes('className="brana-pata-odkaz"') &&
      obrazovkaMesta.includes("href={trebonHref}") &&
      obsluhaProkliku.includes("void zaznamenatKlikNaTrebonVOkne()") &&
      obsluhaProkliku.includes(".catch(() => undefined)") &&
      !obsluhaProkliku.includes("await") &&
      !obrazovkaMesta.includes("preventDefault"),
  );
  overit(
    "společný proklik se nečeká a kulturní odeslání zůstává",
    funkceProkliku.includes('zaraditMestskeUkazatele(JSON.stringify({ udalosti: [{ typ: "proklikTrebon" }] }))') &&
      funkceProkliku.includes("jeSpolecneMereniZapnute()") &&
      funkceProkliku.includes("return odeslatKlikNaTrebon(odeslat)") &&
      !funkceProkliku.includes("await"),
  );
  const stinProkliku = prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "proklikTrebon" }] });
  const pametProkliku = vytvoritPametAnalytiky();
  const casProkliku = okamzikZPrahy(2026, 12, 8, 16, 0);
  await zapsatSpolecnyPrirustek(
    pametProkliku.io,
    { okamzik: casProkliku, den: { celkem: 1, casti: { mesto: 1 } } },
    casProkliku,
    SPOLECNE_ZKUSEBNI_OD,
    "ddddddddddddddd1",
  );
  const prvniProklik = stinProkliku
    ? await zapsatSpolecnyPrirustek(
        pametProkliku.io,
        { okamzik: casProkliku, den: stinProkliku },
        casProkliku,
        SPOLECNE_ZKUSEBNI_OD,
        "ddddddddddddddd2",
      )
    : null;
  const druhyProklik = stinProkliku
    ? await zapsatSpolecnyPrirustek(
        pametProkliku.io,
        { okamzik: casProkliku, den: stinProkliku },
        casProkliku,
        SPOLECNE_ZKUSEBNI_OD,
        "ddddddddddddddd2",
      )
    : null;
  const poProkliku = cistMesic(JSON.parse(pametProkliku.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladProkliku = poProkliku?.spolecne
    ? { stav: "platny" as const, dny: poProkliku.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "proklik se započte jednou a Nakouknout ani CELKEM nezvedne",
    prvniProklik?.stav === "ulozeno" &&
      druhyProklik?.stav === "ulozeno" &&
      druhyProklik.uzPrijato === true &&
      hodnotaSpolecnehoDne("2026-12-08", podkladProkliku, "proklikTrebon", SPOLECNE_ZKUSEBNI_OD).stav === "cislo" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladProkliku, "nakouknout", SPOLECNE_ZKUSEBNI_OD).stav === "chybi" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladProkliku, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );

  const udalost = cistUdalostAnalytiky({ typ: "nakouknout", doklad: "aaaaaaaaaaaaaaaa" });
  const stinKlik = udalost ? prirustekSpolecnyZUdalosti(udalost) : null;
  overit("kliknutí přidá jedno Nakouknout a ne CELKEM", stinKlik, { nakouknout: 1 });

  const denKlik = okamzikZPrahy(2026, 12, 8, 15, 0);
  const pamet = vytvoritPametAnalytiky();
  const navsteva = telo("vracejici", "bbbbbbbbbbbbbbbb");
  await zapsatPrirustek(
    pamet.io,
    prirustekZNavstevy(navsteva, "android", "trebonsko", denKlik),
    denKlik,
    navsteva.doklad,
    null,
  );
  await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: denKlik, den: { celkem: 1, casti: { kolo: 1 } } },
    denKlik,
    SPOLECNE_ZKUSEBNI_OD,
    "ccccccccccccccc1",
  );
  const prvniKlik = udalost
    ? await zapsatPrirustek(
        pamet.io,
        prirustekZUdalosti(udalost, "android", "trebonsko", denKlik),
        denKlik,
        udalost.doklad,
        stinKlik,
      )
    : null;
  const druhyKlik = udalost
    ? await zapsatPrirustek(
        pamet.io,
        prirustekZUdalosti(udalost, "android", "trebonsko", denKlik),
        denKlik,
        udalost.doklad,
        stinKlik,
      )
    : null;
  const poKliku = cistMesic(JSON.parse(pamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladKliku = poKliku?.spolecne
    ? { stav: "platny" as const, dny: poKliku.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "kliknutí se započte jednou vedle návštěvy",
    prvniKlik?.stav === "ulozeno" &&
      druhyKlik?.stav === "ulozeno" &&
      druhyKlik.uzPrijato === true &&
      poKliku?.dny["2026-12-08"]?.nakouknout === 1 &&
      poKliku.dny["2026-12-08"]?.navstevy === 1,
  );
  overit(
    "společné Nakouknout je jedna",
    hodnotaSpolecnehoDne("2026-12-08", podkladKliku, "nakouknout", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "CELKEM po kliknutí zůstane jedna",
    hodnotaSpolecnehoDne("2026-12-08", podkladKliku, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );

  const start = rozhodnoutSpolecnouNavstevu({
    stav: prazdnyStavSpolecneNavstevy(),
    cast: "kolo",
    ted: 1_000,
    uzNavstivil: true,
  });
  const skryty = oznacitOdchodSpolecneNavstevy(start.stav, 2_000);
  const navrat = rozhodnoutSpolecnouNavstevu({
    stav: skryty,
    cast: "kolo",
    ted: 2_000 + BRANA_NAVSTEVA_MIN_ODCHOD_MS - 1,
    uzNavstivil: true,
  });
  overit(
    "návrat do původní části kola není nová návštěva",
    {
      celkem: navrat.celkem,
      prechod: navrat.prechod,
      posledni: navrat.stav.posledni,
    },
    { celkem: false, prechod: null, posledni: "kolo" },
  );
}

async function sdileni(): Promise<void> {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const modul = cist("src/lib/na-kole/sdileni.ts");
  const obrazovka = cist("src/components/na-kole/NaKoleObrazovka.tsx");
  const kulturni = cist("src/lib/brana/sdileni.ts");
  const napojeni = cist("src/lib/brana/analytika/napojeni-navstevy.ts");
  const hlavicka = obrazovka.slice(
    obrazovka.indexOf('<header className="na-kole-horni-lista">'),
    obrazovka.indexOf("<BranaPrepinacCasti"),
  );
  const klikMesta = napojeni.slice(napojeni.indexOf("export function zaznamenatKlikSdileniVOkne"));
  overit(
    "sdílená adresa je vždy DNES a neobsahuje produkční host",
    CESTA_SDILENI_NA_KOLE === "/na-kole?z=sdileni" &&
      adresaSdileniNaKole("https://nahled.example") === "https://nahled.example/na-kole?z=sdileni" &&
      adresaSdileniNaKole("https://nahled.example/") === "https://nahled.example/na-kole?z=sdileni" &&
      !modul.includes("brana.trebonpocelyrok.cz") &&
      !modul.includes("www.trebonpocelyrok.cz") &&
      !modul.includes("/na-kole/zitra") &&
      !modul.includes("/na-kole/vikend") &&
      !modul.includes("/na-kole/tyden"),
  );
  overit(
    "kulturní sdílení zůstalo na své adrese",
    kulturni.includes(BRANA_SDILENA_ADRESA) && BRANA_SDILENA_ADRESA === "https://www.trebonpocelyrok.cz/brana?z=sdileni",
  );
  overit(
    "hlavička ponechá ikonu a slot",
    hlavicka.includes('className="na-kole-ikona-misto"') &&
      hlavicka.includes("<BranaIkonaSdileni />") &&
      hlavicka.includes('type="button"') &&
      hlavicka.includes('aria-label="Sdílet"') &&
      hlavicka.includes('className="flex h-full w-full items-center justify-center text-white"') &&
      hlavicka.includes("onClick={() => void handleSdilet()}") &&
      !obrazovka.includes("BranaTlacitkoSdileni") &&
      !obrazovka.includes("BRANA_SDILENA_ADRESA"),
  );
  overit(
    "vypnuté měření záznam nezavolá a sdílení ano",
    obrazovka.includes("prijima: mereni") &&
      obrazovka.includes("sdilet: () => sdiletNaKole()") &&
      obrazovka.includes('void zaznamenatAkciNaKole("sdileni")'),
  );
  overit(
    "kulturní stisk se přiřadí jen ve zkušebním běhu",
    klikMesta.includes("jeSpolecneMereniZapnute()") &&
      klikMesta.includes('zaraditMestskeUkazatele(JSON.stringify({ udalosti: [{ typ: "sdileni" }] }))') &&
      klikMesta.includes("return odeslatKlikSdileni(odeslat)") &&
      !klikMesta.includes("await zaraditMestskeUkazatele"),
  );

  const volani: Array<{ title?: string; url?: string }> = [];
  const schranka: string[] = [];
  const puvod = "https://nahled.example";
  for (const pohled of ["/na-kole/zitra", "/na-kole/vikend?vzhled=noc", "/na-kole/tyden"]) {
    volani.length = 0;
    const vysledek = await sProhlizecemSdileni(
      {
        share: async (data: { title?: string; url?: string }) => {
          volani.push(data);
        },
        clipboard: {
          writeText: async (text: string) => {
            schranka.push(text);
          },
        },
      },
      `${puvod}${pohled}`,
      () => sdiletNaKole(),
    );
    overit(`pohled ${pohled} sdílí DNES`, vysledek === "sdileno" && volani.at(-1)?.url, `${puvod}/na-kole?z=sdileni`);
  }
  overit("titulek sdílení zůstane BRÁNA do Třeboně", volani.at(-1)?.title, "BRÁNA do Třeboně");

  schranka.length = 0;
  let zruseno = false;
  try {
    await sProhlizecemSdileni(
      {
        share: async () => {
          throw new DOMException("zrušeno", "AbortError");
        },
        clipboard: {
          writeText: async (text: string) => {
            schranka.push(text);
          },
        },
      },
      `${puvod}/na-kole/zitra`,
      () => sdiletNaKole(),
    );
  } catch (error) {
    zruseno = error instanceof DOMException && error.name === "AbortError";
  }
  overit("zrušení nabídky schránku nevolá", zruseno && schranka.length === 0);

  const zaloha = await sProhlizecemSdileni(
    {
      share: async () => {
        throw new DOMException("nelze", "NotAllowedError");
      },
      clipboard: {
        writeText: async (text: string) => {
          schranka.push(text);
        },
      },
    },
    `${puvod}/na-kole/tyden`,
    () => sdiletNaKole(),
  );
  overit("záloha schránky je také DNES", zaloha === "zkopirovano" && schranka.at(-1), `${puvod}/na-kole?z=sdileni`);

  let probehloSdileni = false;
  let probehlZaznam = false;
  await obslouzitStiskSdileni({
    prijima: false,
    sdilet: async () => {
      probehloSdileni = true;
    },
    zaznamenat: () => {
      probehlZaznam = true;
    },
  });
  overit("vypnutá analytika sdílení provede a stisk nezaznamená", probehloSdileni && !probehlZaznam);

  overit("příchod čte značku sdílení", rozpoznatZdrojNavstevyNaKole("?z=sdileni"), { zdroj: "sdileni" });
  overit("jiné období bez značky příchod není", rozpoznatZdrojNavstevyNaKole("?vzhled=noc"), null);
  const stisk = cistUdalostAnalytiky({ typ: "sdileni", doklad: "aaaaaaaaaaaaaaaa" });
  const prichod = cistUdalostAnalytiky({
    typ: "navsteva",
    spusteni: "prohlizec",
    doklad: "bbbbbbbbbbbbbbbb",
    zdroj: "sdileni",
  });
  const stinStisku = stisk ? prirustekSpolecnyZUdalosti(stisk) : null;
  overit("stisk kola je samostatný a není příchod", stinStisku, { sdileniKlik: { kolo: 1 } });
  overit("návštěva části společný stisk nepřenese", prichod ? prirustekSpolecnyZUdalosti(prichod) : "chybi", null);
  overit(
    "kulturní stisk je jedno sdílení města",
    prirustekSpolecnyZKulturniDavky({
      udalosti: [
        { typ: "pohled", pohled: "dnes", raz: "prvni" },
        { typ: "sdileni" },
        { typ: "navsteva", spusteni: "prohlizec", navstevnik: "novy", zdroj: "sdileni" },
      ],
    }),
    { pohledy: { mesto: { dnes: { prvni: 1 } } }, sdileniKlik: { mesto: 1 } },
  );

  const denSdileni = okamzikZPrahy(2026, 12, 8, 16, 0);
  const pamet = vytvoritPametAnalytiky();
  await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: denSdileni, den: { celkem: 1, casti: { kolo: 1 }, zdroje: { sdileni: 1 } } },
    denSdileni,
    SPOLECNE_ZKUSEBNI_OD,
    "ccccccccccccccc1",
  );
  const prvniStisk = stisk
    ? await zapsatPrirustek(
        pamet.io,
        prirustekZUdalosti(stisk, "android", "trebonsko", denSdileni),
        denSdileni,
        stisk.doklad,
        stinStisku,
      )
    : null;
  const druhyStisk = stisk
    ? await zapsatPrirustek(
        pamet.io,
        prirustekZUdalosti(stisk, "android", "trebonsko", denSdileni),
        denSdileni,
        stisk.doklad,
        stinStisku,
      )
    : null;
  const zapisPrichodu =
    prichod?.typ === "navsteva"
      ? await zapsatPrirustek(
          pamet.io,
          prirustekZNavstevy(prichod, "android", "trebonsko", denSdileni),
          denSdileni,
          prichod.doklad,
          null,
        )
      : null;
  const poSdileni = cistMesic(JSON.parse(pamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladSdileni = poSdileni?.spolecne
    ? { stav: "platny" as const, dny: poSdileni.spolecne.dny }
    : { stav: "neexistuje" as const };
  overit(
    "stisk se započte jednou a příchod zvlášť",
    prvniStisk?.stav === "ulozeno" &&
      druhyStisk?.stav === "ulozeno" &&
      druhyStisk.uzPrijato === true &&
      zapisPrichodu?.stav === "ulozeno" &&
      poSdileni?.dny["2026-12-08"]?.sdileniKlik === 1 &&
      poSdileni.dny["2026-12-08"]?.zdroje.sdileni === 1 &&
      poSdileni.dny["2026-12-08"]?.navstevy === 1,
  );
  overit(
    "společný stisk kola je jedna",
    hodnotaSpolecnehoDne("2026-12-08", podkladSdileni, "sdileniKlik.kolo", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
  overit(
    "společný příchod je jedna a CELKEM zůstane",
    hodnotaSpolecnehoDne("2026-12-08", podkladSdileni, "zdroje.sdileni", SPOLECNE_ZKUSEBNI_OD).stav === "cislo" &&
      hodnotaSpolecnehoDne("2026-12-08", podkladSdileni, "celkem", SPOLECNE_ZKUSEBNI_OD),
    { stav: "cislo", hodnota: 1 },
  );
}

async function sProhlizecemSdileni<T>(
  navigator: Record<string, unknown>,
  href: string,
  akce: () => Promise<T>,
): Promise<T> {
  const okno = Object.getOwnPropertyDescriptor(globalThis, "window");
  const puvodni = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const adresa = new URL(href);
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { href, origin: adresa.origin } },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: navigator,
  });
  try {
    return await akce();
  } finally {
    if (okno) Object.defineProperty(globalThis, "window", okno);
    else delete (globalThis as { window?: unknown }).window;
    if (puvodni) Object.defineProperty(globalThis, "navigator", puvodni);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
}

async function plochaCasti(): Promise<void> {
  overit(
    "zobrazení města je jen město",
    prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "plochaZobrazeni" }] }),
    { plocha: { mesto: { zobrazeni: 1 } } },
  );
  overit(
    "klepnutí města je jen město",
    prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "plochaKlik" }] }),
    { plocha: { mesto: { klik: 1 } } },
  );
  overit(
    "zavření města je jen město",
    prirustekSpolecnyZKulturniDavky({ udalosti: [{ typ: "plochaZavreni" }] }),
    { plocha: { mesto: { zavreni: 1 } } },
  );
  const zobrazeni = cistUdalostAnalytiky({ typ: "plochaZobrazeni", doklad: "aaaaaaaaaaaaaaaa" });
  const klik = cistUdalostAnalytiky({ typ: "plochaKlik", doklad: "bbbbbbbbbbbbbbbb" });
  const zavreni = cistUdalostAnalytiky({ typ: "plochaZavreni", doklad: "ccccccccccccccc1" });
  overit("zobrazení kola je jen kolo", zobrazeni ? prirustekSpolecnyZUdalosti(zobrazeni) : null, {
    plocha: { kolo: { zobrazeni: 1 } },
  });
  overit("klepnutí kola je jen kolo", klik ? prirustekSpolecnyZUdalosti(klik) : null, {
    plocha: { kolo: { klik: 1 } },
  });
  overit("zavření kola je jen kolo", zavreni ? prirustekSpolecnyZUdalosti(zavreni) : null, {
    plocha: { kolo: { zavreni: 1 } },
  });

  const denPlochy = okamzikZPrahy(2026, 12, 8, 17, 0);
  const pamet = vytvoritPametAnalytiky();
  await zapsatSpolecnyPrirustek(
    pamet.io,
    { okamzik: denPlochy, den: { celkem: 1, casti: { mesto: 1, kolo: 1 } } },
    denPlochy,
    SPOLECNE_ZKUSEBNI_OD,
    "dddddddddddddddd",
  );
  const mesto = prirustekSpolecnyZKulturniDavky({
    udalosti: [{ typ: "plochaZobrazeni" }, { typ: "plochaKlik" }, { typ: "plochaZavreni" }],
  });
  const zapisMesta = mesto
    ? await zapsatSpolecnyPrirustek(
        pamet.io,
        { okamzik: denPlochy, den: mesto },
        denPlochy,
        SPOLECNE_ZKUSEBNI_OD,
        "eeeeeeeeeeeeeeee",
      )
    : null;
  const stinKola = zobrazeni ? prirustekSpolecnyZUdalosti(zobrazeni) : null;
  const zapisKola =
    zobrazeni && stinKola
      ? await zapsatPrirustek(
          pamet.io,
          prirustekZUdalosti(zobrazeni, "android", "trebonsko", denPlochy),
          denPlochy,
          zobrazeni.doklad,
          stinKola,
        )
      : null;
  const opakovani =
    zobrazeni && stinKola
      ? await zapsatPrirustek(
          pamet.io,
          prirustekZUdalosti(zobrazeni, "android", "trebonsko", denPlochy),
          denPlochy,
          zobrazeni.doklad,
          stinKola,
        )
      : null;
  const poPloze = cistMesic(JSON.parse(pamet.text("2026-12") ?? "null") as unknown, "2026-12");
  const podkladPlochy = poPloze?.spolecne
    ? { stav: "platny" as const, dny: poPloze.spolecne.dny }
    : { stav: "neexistuje" as const };
  const hodnota = (klic: string) =>
    hodnotaSpolecnehoDne("2026-12-08", podkladPlochy, klic, SPOLECNE_ZKUSEBNI_OD);
  overit(
    "plocha se započte jednou a CELKEM zůstane",
    zapisMesta?.stav === "ulozeno" &&
      zapisKola?.stav === "ulozeno" &&
      opakovani?.stav === "ulozeno" &&
      opakovani.uzPrijato === true &&
      hodnota("celkem"),
    { stav: "cislo", hodnota: 1 },
  );
  overit("město má své tři události", hodnota("plocha.mesto.zobrazeni").stav === "cislo" && hodnota("plocha.mesto.klik"), {
    stav: "cislo",
    hodnota: 1,
  });
  overit("zavření města je jedna", hodnota("plocha.mesto.zavreni"), { stav: "cislo", hodnota: 1 });
  overit("kolo má jen své zobrazení", hodnota("plocha.kolo.zobrazeni"), { stav: "cislo", hodnota: 1 });
  overit("kolo nemá městské klepnutí", hodnota("plocha.kolo.klik"), { stav: "chybi" });
  overit("město nemá kolové zavření navíc", hodnota("plocha.mesto.zavreni"), { stav: "cislo", hodnota: 1 });
}

async function beh(): Promise<void> {
  hlavni();
  await zapis();
  zdroje();
  spolecnaNavsteva();
  spolecnyPanel();
  await spolecneUlozeni();
  await spolecneNapojeni();
  await nakouknout();
  await sdileni();
  await plochaCasti();
  if (selhani > 0) {
    console.error(`Ověření návštěvnosti skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření návštěvnosti NA KOLE prošla.");
}

void beh();
