/**
 * Základní měření návštěvnosti NA KOLE.
 * Spuštění: npm run test:na-kole-analytika-navsteva
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRANA_NAVSTEVA_MIN_ODCHOD_MS } from "../src/lib/brana/analytika/navsteva-klient";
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
import { okamzikZPrahy } from "../src/lib/brana/cas";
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
  cistTeloNavstevy,
  prirustekZNavstevy,
  teloPresahujeLimit,
  type TeloNavstevy,
} from "../src/lib/na-kole/analytika/prijem";
import { radkyDnesnihoSouhrnu } from "../src/lib/na-kole/analytika/souhrn";
import { ANALYTIKA_MAX_DOKLADU, NAVSTEVA_MIN_ODCHOD_MS, prazdnyDenAnalytiky, type DenAnalytiky } from "../src/lib/na-kole/analytika/typy";
import { cistMesic } from "../src/lib/na-kole/analytika/validace";
import { serializovatZalohu, sestavitZalohuZCteni } from "../src/lib/na-kole/analytika/zaloha";
import { zapsatPrirustek } from "../src/lib/na-kole/analytika/zapis";
import { cistRozsah } from "../src/lib/na-kole/analytika/cteni";
import { vytvoritPametAnalytiky, type PametAnalytiky } from "../src/lib/na-kole/analytika/zkouska";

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

  overit("mimo test se úložiště neotevírá", post.indexOf("jeNaKoleTestovaciBeh") < post.indexOf("vytvoritBlobAnalytiky"));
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
  overit("měření je zapnuté jen v testovacím běhu", stranka.includes("mereni={jeNaKoleTestovaciBeh()}"));
  overit("správa jen čte dnešní souhrn", sprava.includes("radkyDnesnihoSouhrnu") && sprava.includes("nacist(") && !sprava.includes("zapsatPrirustek"));
  overit("správa neukazuje graf", !sprava.includes("graf") && !sprava.includes("<button"));
}

async function beh(): Promise<void> {
  hlavni();
  await zapis();
  zdroje();
  if (selhani > 0) {
    console.error(`Ověření návštěvnosti skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření návštěvnosti NA KOLE prošla.");
}

void beh();
