/**
 * Izolované ověření společné identity PWA a instalace NA KOLE.
 * Fiktivní adresy. Bez sítě, bez Blobu, bez prohlížeče.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { jeBranaSubdomenaHost } from "../src/lib/brana/cesty";
import { BRANA_PWA_DEN_BARVA, BRANA_PWA_NOC_BARVA } from "../src/lib/brana/konstanty";
import { sestavitFacebookOtevreniVChromu, sestavitOtevreniVChromuIntentUrl } from "../src/lib/brana/otevrit-v-chromu";
import { urcitBranaVyzvaViditelnost } from "../src/lib/brana/pwa-instalacni-stav";
import {
  BRANA_VYZVA_ZDVORILOST_MS,
  jeVyzvaPlochyZavrena,
  maZajemVyzvyPlochy,
  pohledVyzvyZPathname,
  sledovatPohledVyzvyPlochy,
  smiSeZobrazitVyzvaPlochy,
  zavritVyzvuPlochy,
  zbyvajiciZdvorilostVyzvyPlochy,
} from "../src/lib/brana/vyzva-plocha";

const root = process.cwd();
let ok = 0;

function stejne(nazev: string, skutecnost: boolean): void {
  if (!skutecnost) {
    console.error("CHYBA " + nazev);
    process.exitCode = 1;
    return;
  }
  ok += 1;
  console.log("OK  " + nazev);
}

function cist(cesta: string): string {
  return readFileSync(join(root, cesta), "utf8");
}

function pocet(text: string, hledane: string): number {
  return text.split(hledane).length - 1;
}

const kulturni: Array<[string, string]> = [
  ["/", "dnes"],
  ["/brana", "dnes"],
  ["/brana/", "dnes"],
  ["/zitra", "zitra"],
  ["/brana/zitra", "zitra"],
  ["/vikend", "vikend"],
  ["/brana/vikend", "vikend"],
  ["/7-dni", "7-dni"],
  ["/brana/7-dni", "7-dni"],
  ["/vyhled", "vyhled"],
  ["/brana/vyhled", "vyhled"],
];

for (const [cesta, pohled] of kulturni) {
  stejne("kulturni " + cesta, pohledVyzvyZPathname(cesta) === pohled);
}

stejne("na-kole dnes", pohledVyzvyZPathname("/na-kole") === "dnes");
stejne("na-kole lomitko", pohledVyzvyZPathname("/na-kole/") === "dnes");
stejne("na-kole zitra", pohledVyzvyZPathname("/na-kole/zitra") === "zitra");
stejne("na-kole vikend", pohledVyzvyZPathname("/na-kole/vikend") === "vikend");
stejne("na-kole tyden", pohledVyzvyZPathname("/na-kole/tyden") === "tyden");
stejne("holý tyden není kulturní", pohledVyzvyZPathname("/tyden") === null);
stejne("brana tyden není kulturní", pohledVyzvyZPathname("/brana/tyden") === null);
stejne("admin na-kole není pohled", pohledVyzvyZPathname("/na-kole/admin") === null);

stejne("osmi vterin", BRANA_VYZVA_ZDVORILOST_MS === 8_000);
stejne("prvni vstup bez zajmu", maZajemVyzvyPlochy() === false);
stejne(
  "primo na-kole jeste neni zmena",
  sledovatPohledVyzvyPlochy(pohledVyzvyZPathname("/na-kole")) === false,
);
stejne(
  "stejny dnes z mesta zajem nespusti",
  sledovatPohledVyzvyPlochy(pohledVyzvyZPathname("/brana")) === false,
);
stejne(
  "zmena pohledu je zajem",
  sledovatPohledVyzvyPlochy(pohledVyzvyZPathname("/na-kole/zitra")) === true,
);
stejne("pred osmi vterinami se nezobrazuje", smiSeZobrazitVyzvaPlochy() === false);
stejne("zbyva temer osm vterin", zbyvajiciZdvorilostVyzvyPlochy() > 7_000);

zavritVyzvuPlochy();
sledovatPohledVyzvyPlochy(pohledVyzvyZPathname("/"));
sledovatPohledVyzvyPlochy(pohledVyzvyZPathname("/na-kole/tyden"));
stejne("zavrena nabidka prezije prechod", jeVyzvaPlochyZavrena() === true);
const viditelnost = urcitBranaVyzvaViditelnost({
  vyzvaZavrena: jeVyzvaPlochyZavrena(),
  nainstalovano: false,
  politikaZobrazeniSplnena: true,
  aktualniUrl: "https://brana.trebonpocelyrok.cz/na-kole",
});
stejne(
  "zavrena nabidka se nezobrazi",
  viditelnost.viditelna === false && viditelnost.duvod === "ZAVRENO_UZIVATELEM",
);

const nabidka = cist("src/components/brana/BranaVyzvaPlocha.tsx");
const kulturniObal = cist("src/components/brana/BranaDenniDobaObal.tsx");
const instalace = cist("src/app/na-kole/(verejne)/instalace.tsx");
const layout = cist("src/app/na-kole/(verejne)/layout.tsx");
const rodic = cist("src/app/na-kole/layout.tsx");
const worker = cist("src/lib/brana/service-worker.ts");
const vyzva = cist("src/lib/brana/vyzva-plocha.ts");

stejne("kulturni obal ma jednu nabidku", pocet(kulturniObal, "<BranaVyzvaPlocha") === 1);
stejne("na kole ma jednu nabidku", pocet(instalace, "<BranaVyzvaPlocha") === 1);
stejne("layout nabidku neskłada podruhe", pocet(layout, "<BranaVyzvaPlocha") === 0);
stejne("komponenta nabidky stav neresetuje", !nabidka.includes("zavreno = false"));
stejne("modul nema druhy reset", pocet(vyzva, "zavreno: false") === 1);

stejne("prima registrace existujici", instalace.includes("BranaRegistracePWA"));
stejne("zadne /sw.js na na kole", !instalace.includes("/sw.js") && !layout.includes("/sw.js"));
stejne("zadny vlastni register", !instalace.includes("serviceWorker.register"));
stejne(
  "scope jen podle hostitele",
  worker.includes('jeBranaSubdomenaHost(window.location.host) ? "/" : "/brana/"'),
);
stejne("layout hradi subdomenou", layout.includes("jeBranaSubdomenaHost"));
stejne("manifest brany je v layoutu", layout.includes('"/brana/manifest.webmanifest"'));
stejne("vcasny skript je ten stavajici", layout.includes('src="/brana/pwa-instalace-vcasna.js"'));
stejne("mimo subdomenu layout manifest nevraci natvrdo", layout.includes("return {}"));

stejne("subdomena je brana", jeBranaSubdomenaHost("brana.trebonpocelyrok.cz") === true);
stejne("www neni subdomena", jeBranaSubdomenaHost("www.trebonpocelyrok.cz") === false);
stejne("preview neni subdomena", jeBranaSubdomenaHost("nahled.vercel.app") === false);

const cil = "https://brana.trebonpocelyrok.cz/na-kole?z=fb";
const facebook = sestavitFacebookOtevreniVChromu(cil);
const chrome = sestavitOtevreniVChromuIntentUrl(cil);
stejne("facebook necha hostitele", facebook.includes("brana.trebonpocelyrok.cz"));
stejne("facebook necha /na-kole", facebook.includes("/na-kole"));
stejne("facebook neotevira kulturni koren", !facebook.includes("trebonpocelyrok.cz/brana"));
stejne("chrome necha /na-kole", chrome.includes("/na-kole"));
const zitra = sestavitFacebookOtevreniVChromu("https://brana.trebonpocelyrok.cz/na-kole/zitra");
stejne("zitra zustava zitra", zitra.includes("/na-kole/zitra"));

const manifest = JSON.parse(cist("public/brana/manifest.webmanifest")) as {
  id: string;
  start_url: string;
  scope: string;
};
stejne("id manifestu", manifest.id === "https://brana.trebonpocelyrok.cz/");
stejne("start_url", manifest.start_url === "/");
stejne("scope", manifest.scope === "/");

stejne("denni podklad", BRANA_PWA_DEN_BARVA === "#144C8C");
stejne("nocni podklad", BRANA_PWA_NOC_BARVA === "#0A1420");
stejne("theme color ve layoutu", layout.includes('"#FAF8F5"') || layout.includes("THEME_COLOR"));
stejne("instalace pouziva existujici barvy", instalace.includes("BRANA_PWA_DEN_BARVA") && instalace.includes("BRANA_PWA_NOC_BARVA"));
stejne("theme color v instalaci", instalace.includes('"#FAF8F5"'));
const css = cist("src/app/na-kole/na-kole.css");
stejne("med dnem", css.includes("#e5ad85"));
stejne("med noci", css.includes("#cf9168"));

stejne("rodic ma noindex", rodic.includes("noindex: true") || rodic.includes("index: false"));
stejne("rodic nema manifest brany", !rodic.includes("manifest.webmanifest"));
const dnes = cist("src/app/na-kole/(verejne)/page.tsx");
stejne("dnes ma fbk metadata", dnes.includes("generateMetadata") && dnes.includes("fbk"));
stejne("dnes pohled", dnes.includes('pohled="dnes"'));
stejne("zitra pohled", cist("src/app/na-kole/(verejne)/zitra/page.tsx").includes('pohled="zitra"'));
stejne("vikend pohled", cist("src/app/na-kole/(verejne)/vikend/page.tsx").includes('pohled="vikend"'));
stejne("tyden pohled", cist("src/app/na-kole/(verejne)/tyden/page.tsx").includes('pohled="tyden"'));
stejne("stara adresa dnes zmizela", !exists("src/app/na-kole/page.tsx"));

function exists(cesta: string): boolean {
  try {
    cist(cesta);
    return true;
  } catch {
    return false;
  }
}

if (process.exitCode) {
  console.error("Identita PWA NA KOLE: neprošlo.");
} else {
  console.log("Identita PWA NA KOLE: vše prošlo. OK=" + ok);
}
