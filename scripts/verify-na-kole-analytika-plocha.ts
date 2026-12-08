/**
 * Nabídka Přidat na plochu v analytice NA KOLE.
 * Spuštění: npm run test:na-kole-analytika-plocha
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { maSePocitatNabidkaPlochy, smiOdeslatZobrazeniPlochy } from "../src/lib/brana/analytika/odeslani-navstevy";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import { cistUdalostAnalytiky, prirustekZUdalosti } from "../src/lib/na-kole/analytika/prijem";
import { podilPlochyZaStejneObdobi, textPodiluPlochy } from "../src/lib/na-kole/analytika/plocha-pomer";
import { ZBYVAJICI_INTEGRACE_PLOCHY_NA_KOLE, rozhodnoutZapisPlochyNaKole } from "../src/lib/na-kole/analytika/plocha";
import { skupinyDnesnihoChovani } from "../src/lib/na-kole/analytika/souhrn";
import { prazdnyDenAnalytiky } from "../src/lib/na-kole/analytika/typy";
import { cistMesic } from "../src/lib/na-kole/analytika/validace";
import { zapsatPrirustek } from "../src/lib/na-kole/analytika/zapis";
import { zaznamenatPlochuNaKole } from "../src/lib/na-kole/analytika/zapis-plochy";
import { vytvoritPametAnalytiky } from "../src/lib/na-kole/analytika/zkouska";

const TED = okamzikZPrahy(2099, 6, 15, 12, 0);
const DEN = "2099-06-15";
const MESIC = "2099-06";
const DOKLAD = "0123456789abcdef";
const DALSI = "fedcba9876543210";
const TRETI = "abcdef0123456789";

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

function stejneDefinice(): void {
  const cesty = ["PROMPT", "IOS_INSTALACE", "ZATIM_NEDOSTUPNA", "CHROME_INTENT"];
  for (const facebook of [false, true]) {
    for (const cesta of cesty) {
      const pocitat = maSePocitatNabidkaPlochy(facebook, cesta);
      const prvni = rozhodnoutZapisPlochyNaKole({
        typ: "plochaZobrazeni",
        typCesty: cesta,
        facebookNaAndroidu: facebook,
        zobrazeniUzOdeslano: false,
      });
      const druhe = rozhodnoutZapisPlochyNaKole({
        typ: "plochaZobrazeni",
        typCesty: cesta,
        facebookNaAndroidu: facebook,
        zobrazeniUzOdeslano: true,
      });
      const klik = rozhodnoutZapisPlochyNaKole({
        typ: "plochaKlik",
        typCesty: cesta,
        facebookNaAndroidu: facebook,
        zobrazeniUzOdeslano: false,
      });
      overit(
        `zobrazení ${cesta} facebook ${facebook} je stejné jako u kulturní BRÁNY`,
        prvni.zapsat,
        smiOdeslatZobrazeniPlochy(false, pocitat),
      );
      overit(`druhé zobrazení ${cesta} se neopakuje`, druhe.zapsat, false);
      overit(`klepnutí ${cesta} facebook ${facebook} se počítá jen mimo vynechané cesty`, klik.zapsat, pocitat);
    }
  }
}

function pomer(): void {
  overit(
    "sedm dní má podíl klepnutí k návštěvám téhož období",
    podilPlochyZaStejneObdobi([
      { navstevy: 10, plochaKlik: 2 },
      { navstevy: 5, plochaKlik: 1 },
    ]),
    20,
  );
  overit(
    "podíl smí být nad 100 procent",
    podilPlochyZaStejneObdobi([{ navstevy: 2, plochaKlik: 5 }]),
    250,
  );
  overit(
    "nula návštěv nedá procento",
    podilPlochyZaStejneObdobi([{ navstevy: 0, plochaKlik: 4 }]),
    null,
  );
  overit("prázdné období nedá procento", podilPlochyZaStejneObdobi([]), null);
  overit("text nuly je není", textPodiluPlochy(null), "není");
  overit("text dvaceti procent", textPodiluPlochy(20), "20 %");
  overit("text zlomku má jedno desetinné místo", textPodiluPlochy((100 * 1) / 3), "33,3 %");

  const prazdne = skupinyDnesnihoChovani(prazdnyDenAnalytiky()).find((skupina) => skupina.nazev === "Přidat na plochu");
  overit(
    "nula návštěv ukáže nuly a žádné procento",
    prazdne?.radky.map((radek) => radek.hodnota),
    [0, 0, 0, "není"],
  );
  const den = prazdnyDenAnalytiky();
  den.navstevy = 10;
  den.plochaZobrazeni = 4;
  den.plochaKlik = 2;
  den.plochaZavreni = 1;
  const plne = skupinyDnesnihoChovani(den).find((skupina) => skupina.nazev === "Přidat na plochu");
  overit(
    "přehled ukáže tři počty a procento téhož dne",
    plne?.radky.map((radek) => radek.hodnota),
    [4, 2, 1, "20 %"],
  );
}

async function zapis(): Promise<void> {
  const pamet = vytvoritPametAnalytiky();
  const zobrazeni = cistUdalostAnalytiky({ typ: "plochaZobrazeni", doklad: DOKLAD });
  const klik = cistUdalostAnalytiky({ typ: "plochaKlik", doklad: DALSI });
  const zavreni = cistUdalostAnalytiky({ typ: "plochaZavreni", doklad: TRETI });
  if (zobrazeni?.typ !== "plochaZobrazeni" || klik?.typ !== "plochaKlik" || zavreni?.typ !== "plochaZavreni") {
    overit("události plochy se přijmou", false);
    return;
  }
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(zobrazeni, "pocitac", "neurceno", TED), TED, DOKLAD);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(klik, "pocitac", "neurceno", TED), TED, DALSI);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(zavreni, "pocitac", "neurceno", TED), TED, TRETI);
  const po = denUlozeny(pamet);
  overit("každá událost zvýší jen svůj počet", po?.plochaZobrazeni === 1 && po.plochaKlik === 1 && po.plochaZavreni === 1);
  overit("událost plochy nezaloží návštěvu", po?.navstevy, 0);
  overit("klepnutí nezmění špendlík ani sdílení", po?.spendlikKlik === 0 && po?.sdileniKlik === 0 && po?.nakouknout === 0);

  const opakovani = await zapsatPrirustek(
    pamet.io,
    prirustekZUdalosti(klik, "pocitac", "neurceno", TED),
    TED,
    klik.doklad,
  );
  overit("stejné klepnutí se podruhé nepřičte", opakovani.stav === "ulozeno" && opakovani.uzPrijato, true);
  overit("klepnutí zůstalo jedno", denUlozeny(pamet)?.plochaKlik, 1);
  overit(
    "cizí údaj v události plochy se odmítne",
    cistUdalostAnalytiky({ typ: "plochaKlik", doklad: DOKLAD, instalace: true }),
    null,
  );
}

function denUlozeny(pamet: ReturnType<typeof vytvoritPametAnalytiky>) {
  const text = pamet.text(MESIC);
  if (!text) return null;
  return cistMesic(JSON.parse(text) as unknown, MESIC)?.dny[DEN] ?? null;
}

function uloziste() {
  const data = new Map<string, string>();
  return {
    getItem: (klic: string) => data.get(klic) ?? null,
    setItem: (klic: string, hodnota: string) => {
      data.set(klic, hodnota);
    },
    removeItem: (klic: string) => {
      data.delete(klic);
    },
  };
}

async function pockat(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function odeslaniAVylouceni(): Promise<void> {
  const schranka = uloziste();
  const puvodniOkno = Object.getOwnPropertyDescriptor(globalThis, "window");
  const puvodniLokalni = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const puvodniFetch = globalThis.fetch;
  const tela: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { sessionStorage: schranka },
  });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: schranka });
  globalThis.fetch = (async (_url: string, pozadavek?: { body?: BodyInit | null }) => {
    tela.push(String(pozadavek?.body ?? ""));
    return { ok: true, status: 200 };
  }) as typeof fetch;

  try {
    let nevyhodilo = true;
    try {
      zaznamenatPlochuNaKole("plochaZobrazeni", "CHROME_INTENT", false);
      zaznamenatPlochuNaKole("plochaKlik", "PROMPT", true);
    } catch {
      nevyhodilo = false;
    }
    await pockat();
    overit("vynechané cesty nic neodešlou a nevyhodí se", nevyhodilo && tela.length === 0);

    zaznamenatPlochuNaKole("plochaZobrazeni", "PROMPT", false);
    zaznamenatPlochuNaKole("plochaZobrazeni", "PROMPT", false);
    await pockat();
    overit("zobrazení se odešle jednou za načtení", tela.length, 1);
    overit("odeslané zobrazení je událost plochy", tela[0]?.includes('"typ":"plochaZobrazeni"'), true);

    zaznamenatPlochuNaKole("plochaKlik", "IOS_INSTALACE", false);
    zaznamenatPlochuNaKole("plochaZavreni", "ZATIM_NEDOSTUPNA", false);
    await pockat();
    await pockat();
    await pockat();
    overit("klepnutí a zavření jsou samostatné události", tela.length, 3);
    overit("klepnutí není značka instalace", tela[1]?.includes('"typ":"plochaKlik"') && !tela[1]?.includes("instalace"));
    overit("zavření je vlastní událost", tela[2]?.includes('"typ":"plochaZavreni"'), true);

    schranka.setItem("brana_vyloucit_analytiku", "1");
    zaznamenatPlochuNaKole("plochaKlik", "PROMPT", false);
    await pockat();
    overit("vyloučené zařízení další klepnutí neodešle", tela.length, 3);
  } finally {
    globalThis.fetch = puvodniFetch;
    if (puvodniOkno) Object.defineProperty(globalThis, "window", puvodniOkno);
    else delete (globalThis as { window?: unknown }).window;
    if (puvodniLokalni) Object.defineProperty(globalThis, "localStorage", puvodniLokalni);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

function soubory(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const vyzva = cist("src/components/brana/BranaVyzvaPlocha.tsx");
  const instalace = cist("src/lib/brana/pwa-instalace.ts");
  const obrazovka = cist("src/components/na-kole/NaKoleObrazovka.tsx");
  const zapis = cist("src/lib/na-kole/analytika/zapis-plochy.ts");
  const akce = cist("src/lib/na-kole/analytika/akce.ts");
  const sprava = cist("src/app/na-kole/admin/analytika/page.tsx");
  const teloZapisu = zapis.slice(zapis.indexOf("export function zaznamenatPlochuNaKole"));
  const zaznamAkce = akce.slice(akce.indexOf("export async function zaznamenatAkciNaKole"));
  const aplikace = souboryV(join(root, "src/app"));

  const rozhodnuti = vyzva.slice(
    vyzva.indexOf("function odeslatRozhodnutiPlochy"),
    vyzva.indexOf("type BranaVyzvaPlochaProps"),
  );
  const dialog = vyzva.slice(
    vyzva.indexOf('if (okamzita.typ === "PROMPT")'),
    vyzva.indexOf('if (okamzita.typ === "IOS_INSTALACE")'),
  );
  const prechod = vyzva.slice(
    vyzva.indexOf('if (okamzita.typ === "CHROME_INTENT")'),
    vyzva.indexOf("jeFacebookNaAndroidu() &&"),
  );
  const facebook = vyzva.slice(
    vyzva.indexOf("jeFacebookNaAndroidu() &&"),
    vyzva.indexOf('odeslatRozhodnutiPlochy("plochaKlik", "ZATIM_NEDOSTUPNA")'),
  );
  const poInstalaci = vyzva.slice(vyzva.indexOf("return priAppInstalled"), vyzva.indexOf("const zavrit"));
  overit(
    "událost patří jedné části a kulturní odeslání zůstává",
    rozhodnuti.indexOf("odeslatPlochuBezPreruseni") < rozhodnuti.indexOf("jeCestaKola") &&
      rozhodnuti.includes("zaznamenatPlochuNaKole(typ, typCesty, jeFacebookNaAndroidu())") &&
      rozhodnuti.indexOf("zaznamenatPlochuNaKole") < rozhodnuti.indexOf("return;") &&
      rozhodnuti.indexOf("return;") < rozhodnuti.indexOf("zaraditPlochuMesta(typ)") &&
      !rozhodnuti.includes("await"),
  );
  overit(
    "dialog se nečeká a přechod do Chromu analytiku nevolá",
    dialog.includes('odeslatRozhodnutiPlochy("plochaKlik", okamzita.typ)') &&
      dialog.indexOf("odeslatRozhodnutiPlochy") < dialog.indexOf("await vyvolatInstalacniDialog") &&
      !dialog.includes("await odeslat") &&
      !dialog.includes("await zaznamenat") &&
      prechod.includes("window.location.href = okamzita.url") &&
      !prechod.includes("odeslatPlochu") &&
      !prechod.includes("zaznamenatPlochuNaKole") &&
      facebook.includes("otevritFacebookInstalacniVrstvu();") &&
      !facebook.includes("odeslatPlochu") &&
      !poInstalaci.includes("zaznamenatPlochuNaKole") &&
      !poInstalaci.includes("plochaKlik"),
  );
  overit("instalační mechanismus se měřením nemění", !instalace.includes("plocha") && !instalace.includes("na_kole"));
  overit("veřejná obrazovka nabídku nezakládá", !obrazovka.includes("zaznamenatPlochuNaKole") && !obrazovka.includes("plochaZobrazeni"));
  overit(
    "rozhodnutí plochy je před zápisem a na síť se nečeká",
    teloZapisu.indexOf("rozhodnoutZapisPlochyNaKole") < teloZapisu.indexOf("zaznamenatAkciNaKole") &&
      teloZapisu.includes(".then(() => zaznamenatAkciNaKole") &&
      !teloZapisu.includes("await zaznamenatAkciNaKole"),
  );
  overit("vyloučení akce je před dokladem", zaznamAkce.indexOf("jeBranaAnalytikaVyloucena()") < zaznamAkce.indexOf("novyDokladAnalytiky"));
  overit("správa jen čte souhrn", sprava.includes("NaKoleAdminAnalytikaGrafy") && !sprava.includes("zapsatPrirustek") && !sprava.includes("ulozit"));
  overit("zbývající integrace plochy je zapsaná", ZBYVAJICI_INTEGRACE_PLOCHY_NA_KOLE.length, 3);
  overit(
    "veřejné cesty zapisovač nevolají",
    aplikace.every((cesta) => !readFileSync(cesta, "utf8").includes("zaznamenatPlochuNaKole")),
  );
}

function souboryV(adresar: string): string[] {
  if (!existsSync(adresar)) return [];
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar)) {
    const cesta = join(adresar, polozka);
    if (statSync(cesta).isDirectory()) nalezene.push(...souboryV(cesta));
    else nalezene.push(cesta);
  }
  return nalezene;
}

async function beh(): Promise<void> {
  stejneDefinice();
  pomer();
  await zapis();
  await odeslaniAVylouceni();
  soubory();
  if (selhani > 0) {
    console.error(`Ověření plochy NA KOLE skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření plochy NA KOLE prošla.");
}

void beh();
