/**
 * Pohledy, scrollování a doba setrvání NA KOLE.
 * Spuštění: npm run test:na-kole-analytika-chovani
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import { KLIC_NAVSTEVY_NA_KOLE, type UlozisteNavstevy } from "../src/lib/na-kole/analytika/navsteva";
import { KLIC_POHLEDU_NA_KOLE, rozhodnoutOtevreniPohleduNaKole, vratitPohledNaKole } from "../src/lib/na-kole/analytika/pohled";
import { cistUdalostAnalytiky, prirustekZUdalosti } from "../src/lib/na-kole/analytika/prijem";
import {
  pocatecniStavProchazeni,
  posouditKrokProchazeni,
  prijmoutProchazeniNaKole,
  smazatProchazeniNaKole,
  vratitProchazeniNaKole,
  type MereniSeznamu,
} from "../src/lib/na-kole/analytika/prochazeni";
import { skupinyDnesnihoChovani } from "../src/lib/na-kole/analytika/souhrn";
import {
  DOBA_SETRVANI_STROP_MS,
  nacistStavSetrvani,
  otevritUsek,
  oznacitNovouNavstevuSetrvani,
  potvrditDavkuSetrvani,
  pripravitDavkuSetrvani,
  serializovatStavSetrvani,
  uzavritUsek,
  type StavSetrvani,
} from "../src/lib/na-kole/analytika/setrvani";
import { prazdnyDenAnalytiky } from "../src/lib/na-kole/analytika/typy";
import { cistDen, cistMesic } from "../src/lib/na-kole/analytika/validace";
import { zapsatPrirustek } from "../src/lib/na-kole/analytika/zapis";
import { vytvoritPametAnalytiky, type PametAnalytiky } from "../src/lib/na-kole/analytika/zkouska";

const TED = okamzikZPrahy(2099, 6, 15, 12, 0);
const DEN = "2099-06-15";
const MESIC = "2099-06";
const DOKLAD = "0123456789abcdef";
const DALSI = "fedcba9876543210";
const TRETI = "abcdef0123456789";
const PORT = 500;

let selhani = 0;

function overit(nazev: string, skutecnost: unknown, ocekavano?: unknown): void {
  const ok = ocekavano === undefined ? skutecnost === true : JSON.stringify(skutecnost) === JSON.stringify(ocekavano);
  if (!ok) {
    selhani += 1;
    console.error(`NE  ${nazev}`);
    console.error("  skutečnost:", skutecnost);
    if (ocekavano !== undefined) console.error("  očekáváno:", ocekavano);
    return;
  }
  console.log(`OK  ${nazev}`);
}

function panel(): UlozisteNavstevy {
  const data = new Map<string, string>();
  return {
    getItem: (klic) => data.get(klic) ?? null,
    setItem: (klic, hodnota) => {
      data.set(klic, hodnota);
    },
    removeItem: (klic) => {
      data.delete(klic);
    },
  };
}

function denZPameti(pamet: PametAnalytiky) {
  const text = pamet.text(MESIC);
  if (!text) return null;
  return cistMesic(JSON.parse(text) as unknown, MESIC)?.dny[DEN] ?? null;
}

function rozmery(seznamSpodek: number, scrollTop: number): MereniSeznamu {
  return { pripraveno: true, seznamSpodek, portSpodek: PORT, scrollTop };
}

function projed(kroky: Array<{ duvod: "obsah" | "scroll" | "resize" | "render"; mereni: MereniSeznamu }>) {
  let stav = pocatecniStavProchazeni();
  const vysledek: Array<{ delsi: boolean; konec: boolean }> = [];
  for (const krok of kroky) {
    const dalsi = posouditKrokProchazeni(stav, krok.mereni, krok.duvod);
    stav = dalsi.stav;
    vysledek.push({ delsi: dalsi.delsi, konec: dalsi.konec });
  }
  return vysledek;
}

function doklady(poradi: string[]): () => string | null {
  const zbyva = [...poradi];
  return () => zbyva.shift() ?? null;
}

function usek(stav: StavSetrvani, od: number, kam: number): StavSetrvani {
  return uzavritUsek(otevritUsek(stav, od), kam);
}

function pohledy(): void {
  const uloziste = panel();
  const prvni = rozhodnoutOtevreniPohleduNaKole(uloziste, "dnes", true);
  overit("první pohled návštěvy je první", prvni?.raz, "prvni");
  overit("obnovení stejného pohledu se nepočítá", rozhodnoutOtevreniPohleduNaKole(uloziste, "dnes", false), null);
  overit("jiný pohled je další", rozhodnoutOtevreniPohleduNaKole(uloziste, "zitra", false)?.raz, "dalsi");
  overit("návrat na Dnes je další, ne první", rozhodnoutOtevreniPohleduNaKole(uloziste, "dnes", false)?.raz, "dalsi");
  overit("změna pohledu nezaloží značku návštěvy", uloziste.getItem(KLIC_NAVSTEVY_NA_KOLE), null);
  const znovu = rozhodnoutOtevreniPohleduNaKole(uloziste, "dnes", true);
  overit("nová návštěva stejného pohledu je znovu první", znovu?.raz, "prvni");
  vratitPohledNaKole(uloziste, znovu?.predchozi ?? null);
  overit(
    "po 401 se stejné otevření pošle znovu",
    rozhodnoutOtevreniPohleduNaKole(uloziste, "dnes", true)?.raz,
    "prvni",
  );
  overit("neznámý pohled se nepočítá", rozhodnoutOtevreniPohleduNaKole(uloziste, "vyhled", false), null);
  overit("značka pohledu je vlastní", uloziste.getItem(KLIC_POHLEDU_NA_KOLE), "dnes");
}

function scrollovani(): void {
  const kratky = projed([{ duvod: "obsah", mereni: rozmery(400, 0) }]);
  overit("krátký obsah není delší seznam", kratky[0]?.delsi, false);
  const kratkyScroll = projed([
    { duvod: "obsah", mereni: rozmery(400, 0) },
    { duvod: "scroll", mereni: rozmery(400, 20) },
  ]);
  overit("krátký obsah nemá konec ani po posunu", kratkyScroll[1]?.konec, false);

  const dlouhy = projed([
    { duvod: "obsah", mereni: rozmery(900, 0) },
    { duvod: "scroll", mereni: rozmery(800, 0) },
    { duvod: "resize", mereni: rozmery(500, 400) },
    { duvod: "scroll", mereni: rozmery(800, 100) },
    { duvod: "scroll", mereni: rozmery(500, 400) },
    { duvod: "scroll", mereni: rozmery(480, 500) },
  ]);
  overit("delší seznam se pozná při otevření", dlouhy[0]?.delsi, true);
  overit("konec bez posunu se nepočítá", dlouhy[1]?.konec, false);
  overit("změna rozměru sama konec nezaloží", dlouhy[2]?.konec, false);
  overit("posun, dokud konec není vidět, nestačí", dlouhy[3]?.konec, false);
  overit("dosažený konec se počítá jednou", dlouhy[4]?.konec, true);
  overit("další posun konec nezvedne", dlouhy[5]?.konec, false);

  const uloziste = panel();
  const poprve = prijmoutProchazeniNaKole(uloziste, "vikend", { delsi: true, konec: true });
  overit("delší seznam a konec jdou spolu", poprve.metriky, ["delsi", "konec"]);
  overit(
    "stejný pohled a návštěva se podruhé nepočítá",
    prijmoutProchazeniNaKole(uloziste, "vikend", { delsi: true, konec: true }).metriky,
    [],
  );
  const jiny = prijmoutProchazeniNaKole(uloziste, "tyden", { delsi: true, konec: false });
  overit("jiný pohled má vlastní scroll", jiny.metriky, ["delsi"]);
  overit("konec bez uloženého delšího seznamu se neodešle", prijmoutProchazeniNaKole(panel(), "dnes", { delsi: false, konec: true }).metriky, []);
  vratitProchazeniNaKole(uloziste, jiny.predchozi);
  overit(
    "po 401 se scroll pohledu pošle znovu",
    prijmoutProchazeniNaKole(uloziste, "tyden", { delsi: true, konec: false }).metriky,
    ["delsi"],
  );
  smazatProchazeniNaKole(uloziste);
  overit(
    "nová návštěva může scrollovat znovu",
    prijmoutProchazeniNaKole(uloziste, "vikend", { delsi: true, konec: false }).metriky,
    ["delsi"],
  );
}

function setrvani(): void {
  const prvniUsek = usek(nacistStavSetrvani(null), 1_000, 11_000);
  const pripraveno = pripravitDavkuSetrvani(prvniUsek, doklady([DOKLAD]));
  overit("první odeslaná doba započte návštěvu", pripraveno.davka, { ms: 10_000, pocet: 1, doklad: DOKLAD });
  const potvrzeno = potvrditDavkuSetrvani(pripraveno.stav);
  const druhy = usek(potvrzeno, 20_000, 25_000);
  const pokracovani = pripravitDavkuSetrvani(druhy, doklady([DALSI]));
  overit("další úsek stejné návštěvy už počet nezvedne", pokracovani.davka?.pocet, 0);
  overit("další úsek přičte jen nové milisekundy", pokracovani.davka?.ms, 5_000);
  const znovu = pripravitDavkuSetrvani(pokracovani.stav, doklady([TRETI]));
  overit("nepotvrzená dávka se opakuje stejným dokladem", znovu.davka?.doklad, DALSI);

  const celaHodina = usek(nacistStavSetrvani(null), 0, DOBA_SETRVANI_STROP_MS + 60_000);
  overit("otevřená záložka se omezí na hodinu", celaHodina.nahromadenoMs, DOBA_SETRVANI_STROP_MS);
  const predStropem = usek(nacistStavSetrvani(null), 0, DOBA_SETRVANI_STROP_MS - 1_000);
  const presStrop = uzavritUsek(otevritUsek(predStropem, 10_000), 20_000);
  overit("přesah stropu se uřízne", presStrop.nahromadenoMs, DOBA_SETRVANI_STROP_MS);

  const zpet = uzavritUsek(otevritUsek(nacistStavSetrvani(null), 5_000), 4_000);
  overit("záporný skok hodin se nepřičte", zpet.nahromadenoMs, 0);
  const pauza = usek(usek(nacistStavSetrvani(null), 0, 3_000), 50_000, 54_000);
  overit("čas mezi úseky se nepočítá", pauza.nahromadenoMs, 7_000);
  const bezOtevreni = uzavritUsek(nacistStavSetrvani(null), 9_000);
  overit("zavření bez otevřeného úseku je nula", bezOtevreni.nahromadenoMs, 0);

  const rozdelany = otevritUsek(nacistStavSetrvani(null), 1_000);
  const nacteny = nacistStavSetrvani(serializovatStavSetrvani(rozdelany));
  overit("obnovení stránky nespočítá čas, kdy neběžela", uzavritUsek(nacteny, 9_000).nahromadenoMs, 0);

  let predana = pripravitDavkuSetrvani(usek(nacistStavSetrvani(null), 0, 4_000), doklady([DOKLAD])).stav;
  predana = { ...predana, nahromadenoMs: 2_000 };
  const nova = oznacitNovouNavstevuSetrvani(predana);
  const staleStara = pripravitDavkuSetrvani(nova, doklady([TRETI]));
  overit("nová návštěva nemíchá svou dobu do staré dávky", staleStara.davka, { ms: 4_000, pocet: 1, doklad: DOKLAD });
  const poStare = potvrditDavkuSetrvani({ ...staleStara.stav, nahromadenoMs: 2_000 });
  overit("po potvrzení má nová návštěva vlastní počet", poStare.pocetUznan, false);
  const davkaNove = pripravitDavkuSetrvani(poStare, doklady([TRETI]));
  overit("doba nové návštěvy se počítá zvlášť", davkaNove.davka, { ms: 2_000, pocet: 1, doklad: TRETI });
}

async function zapis(): Promise<void> {
  const pamet = vytvoritPametAnalytiky();
  const navsteva = cistUdalostAnalytiky({
    typ: "navsteva",
    spusteni: "prohlizec",
    navstevnik: "novy",
    doklad: DOKLAD,
    pohled: "dnes",
    raz: "prvni",
  });
  overit("návštěva může nést první pohled", navsteva?.typ, "navsteva");
  if (navsteva?.typ !== "navsteva") return;
  const prvni = await zapsatPrirustek(pamet.io, prirustekZUdalosti(navsteva, "pocitac", "neurceno", TED), TED, DOKLAD);
  overit("návštěva s pohledem se zapíše", prvni.stav, "ulozeno");
  overit("první Dnes je jedna a návštěva taky", denZPameti(pamet)?.pohledy.dnes.prvni, 1);
  overit("návštěva zůstala jedna", denZPameti(pamet)?.navstevy, 1);

  const pohled = cistUdalostAnalytiky({ typ: "pohled", pohled: "zitra", raz: "dalsi", doklad: DALSI });
  if (pohled?.typ !== "pohled") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(pohled, "android", "trebonsko", TED), TED, DALSI);
  const den = denZPameti(pamet);
  overit("další pohled nezaloží návštěvu", den?.navstevy, 1);
  overit("další pohled nezvedne zařízení", den?.zarizeni.android, 0);
  overit("Zítra další je jedna", den?.pohledy.zitra.dalsi, 1);
  overit("Dnes první se obnovením nezvedlo", den?.pohledy.dnes.prvni, 1);

  const konecBezDelsiho = cistUdalostAnalytiky({ typ: "prochazeni", pohled: "dnes", metrika: "konec", doklad: TRETI });
  if (konecBezDelsiho?.typ !== "prochazeni") return;
  const odmitnuty = await zapsatPrirustek(
    pamet.io,
    prirustekZUdalosti(konecBezDelsiho, "pocitac", "neurceno", TED),
    TED,
    TRETI,
  );
  overit("konec bez delšího seznamu se nezapíše", odmitnuty.stav, "odmitnuto");

  const delsi = cistUdalostAnalytiky({ typ: "prochazeni", pohled: "dnes", metrika: "delsi", doklad: "1111111111111111" });
  const konec = cistUdalostAnalytiky({ typ: "prochazeni", pohled: "dnes", metrika: "konec", doklad: "2222222222222222" });
  if (delsi?.typ !== "prochazeni" || konec?.typ !== "prochazeni") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(delsi, "pocitac", "neurceno", TED), TED, delsi.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(konec, "pocitac", "neurceno", TED), TED, konec.doklad);
  overit("konec je nejvýš jednou", denZPameti(pamet)?.prochazeni.dnes.konec, 1);
  const rozbity = prazdnyDenAnalytiky();
  rozbity.prochazeni.dnes.konec = 1;
  overit("uložený den s koncem navíc zůstane nečitelný", cistDen(rozbity), null);
  overit("delší seznam je nejvýš jednou", denZPameti(pamet)?.prochazeni.dnes.delsi, 1);

  const doba = cistUdalostAnalytiky({ typ: "setrvani", ms: 10_000, pocet: 1, doklad: "3333333333333333" });
  const znovu = cistUdalostAnalytiky({ typ: "setrvani", ms: 10_000, pocet: 1, doklad: "3333333333333333" });
  const dalsiDoba = cistUdalostAnalytiky({ typ: "setrvani", ms: 4_000, pocet: 0, doklad: "4444444444444444" });
  if (doba?.typ !== "setrvani" || znovu?.typ !== "setrvani" || dalsiDoba?.typ !== "setrvani") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(doba, "pocitac", "neurceno", TED), TED, doba.doklad);
  const opakovani = await zapsatPrirustek(pamet.io, prirustekZUdalosti(znovu, "pocitac", "neurceno", TED), TED, znovu.doklad);
  overit("stejná doba se podruhé nepřičte", opakovani.stav === "ulozeno" && opakovani.uzPrijato, true);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(dalsiDoba, "pocitac", "neurceno", TED), TED, dalsiDoba.doklad);
  const poDobe = denZPameti(pamet);
  overit("součet doby je 14000", poDobe?.dobaSetrvaniSoucetMs, 14_000);
  overit("do průměru šla jedna návštěva", poDobe?.dobaSetrvaniPocet, 1);
  if (!poDobe) return;
  const skupiny = skupinyDnesnihoChovani(poDobe);
  const dobaRadky = skupiny.find((skupina) => skupina.nazev === "Doba setrvání")?.radky;
  overit("průměr je celočíselný podíl", dobaRadky?.[2]?.hodnota, 14_000);
  const bezDoby = skupinyDnesnihoChovani(prazdnyDenAnalytiky()).find((skupina) => skupina.nazev === "Doba setrvání");
  overit("bez doby je průměr prázdný", bezDoby?.radky[2]?.hodnota, "není");

  const prazdnaDoba = cistUdalostAnalytiky({ typ: "setrvani", ms: 0, pocet: 0, doklad: DOKLAD });
  const presStrop = cistUdalostAnalytiky({ typ: "setrvani", ms: DOBA_SETRVANI_STROP_MS + 1, pocet: 1, doklad: DOKLAD });
  const spatnyPohled = cistUdalostAnalytiky({ typ: "pohled", pohled: "7-dni", raz: "prvni", doklad: DOKLAD });
  overit("prázdná doba se odmítne", prazdnaDoba, null);
  overit("doba přes hodinu se odmítne", presStrop, null);
  overit("cizí pohled se odmítne", spatnyPohled, null);
}

function zdroje(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const mereni = cist("src/lib/na-kole/analytika/mereni.ts");
  const prochazeni = cist("src/lib/na-kole/analytika/prochazeni.ts");
  const obrazovka = cist("src/components/na-kole/NaKoleObrazovka.tsx");
  const swipe = cist("src/components/na-kole/NaKoleSwipe.tsx");
  const sprava = cist("src/app/na-kole/admin/analytika/page.tsx");
  const brana = cist("src/lib/brana/analytika/prochazeni-obsahu.ts");
  const zacit = mereni.slice(mereni.indexOf("const zacit"));
  const zmerit = mereni.slice(mereni.indexOf("const zmeritProchazeni"));

  overit("vyloučení platí před návštěvou i scrollem", zacit.indexOf("vylouceno()") < zacit.indexOf("zahajitNavstevu") && zmerit.indexOf("vylouceno()") < zmerit.indexOf("nactiRozmeryNaKole"));
  overit("měření nespouští kulturní zápis", !mereni.includes("prijmoutMetrikyProchazeni") && !mereni.includes("nastavitBranaVylouceni"));
  overit("scroll má vlastní značku", prochazeni.includes("na_kole_analytika_prochazeni") && !prochazeni.includes("brana_analytika_prochazeni"));
  overit("kulturní princip scrollu zůstal nedotčený", brana.includes("brana_analytika_prochazeni") && !brana.includes("na_kole_analytika"));
  overit("klik i gesto mění stejný pohled", obrazovka.includes("pohled={pohled}") && obrazovka.includes("onClick") && swipe.includes("router.push"));
  overit("odchod do pozadí, rozmazání a pagehide dobu zastaví", mereni.includes("visibilitychange") && mereni.includes("blur") && mereni.includes("pagehide") && mereni.includes("hasFocus"));
  overit("správa ukazuje nové počítadla a nezapisuje", sprava.includes("skupinyDnesnihoChovani") && !sprava.includes("zapsatPrirustek") && !sprava.includes("<button"));
}

async function beh(): Promise<void> {
  pohledy();
  scrollovani();
  setrvani();
  await zapis();
  zdroje();
  if (selhani > 0) {
    console.error(`Ověření chování NA KOLE skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření chování NA KOLE prošla.");
}

void beh();
