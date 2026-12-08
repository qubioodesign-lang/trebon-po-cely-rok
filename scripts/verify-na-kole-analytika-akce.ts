/**
 * Špendlíky, Nakouknout, sdílení a zdroje návštěv NA KOLE.
 * Spuštění: npm run test:na-kole-analytika-akce
 * Na síť nesahá a měsíční soubory nezakládá.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rozpoznatZdrojZAdresy } from "../src/lib/brana/analytika/navsteva-klient";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import {
  cistFrontuAkci,
  odeberAkci,
  pridatAkci,
  ZBYVAJICI_INTEGRACE_NA_KOLE,
  type CekajiciAkce,
} from "../src/lib/na-kole/analytika/akce";
import { cistUdalostAnalytiky, prirustekZUdalosti, type TeloNavstevy } from "../src/lib/na-kole/analytika/prijem";
import { skupinyDnesnihoChovani } from "../src/lib/na-kole/analytika/souhrn";
import { cistMesic } from "../src/lib/na-kole/analytika/validace";
import { zapsatPrirustek } from "../src/lib/na-kole/analytika/zapis";
import { rozpoznatZdrojNavstevyNaKole } from "../src/lib/na-kole/analytika/zdroj";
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

function navsteva(zdroj?: TeloNavstevy["zdroj"], qrDesktop?: true, doklad = DOKLAD): TeloNavstevy {
  const telo: TeloNavstevy = { typ: "navsteva", spusteni: "prohlizec", doklad };
  if (zdroj) telo.zdroj = zdroj;
  if (qrDesktop) telo.qrDesktop = qrDesktop;
  return telo;
}

function zdroje(): void {
  const adresy = ["", "?z=qr", "?z=QR", "?zdroj=desktop-qr", "?z=sdileni", "?z=trebondnes", "?z=whatsapp", "?zdroj=desktop-qr&z=sdileni", "?z=qr&z=sdileni"];
  for (const adresa of adresy) {
    overit(
      `zdroj ${adresa || "bez značky"} je stejný jako u kulturní BRÁNY`,
      rozpoznatZdrojNavstevyNaKole(adresa),
      rozpoznatZdrojZAdresy(adresa),
    );
  }
  overit("desktopový QR má přednost před sdílením", rozpoznatZdrojNavstevyNaKole("?zdroj=desktop-qr&z=sdileni"), {
    zdroj: "qr",
    qrDesktop: true,
  });
  overit("WhatsApp není zdroj", rozpoznatZdrojNavstevyNaKole("?z=whatsapp"), null);
}

async function zapis(): Promise<void> {
  const pamet = vytvoritPametAnalytiky();
  const bezZdroje = cistUdalostAnalytiky(navsteva());
  if (bezZdroje?.typ !== "navsteva") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(bezZdroje, "pocitac", "neurceno", TED), TED, DOKLAD);
  overit("návštěva bez značky je nerozpoznaná", den(pamet)?.zdroje.nerozpoznano, 1);
  overit("návštěva bez značky nezvedne QR", den(pamet)?.zdroje.qr, 0);

  const qr = cistUdalostAnalytiky(navsteva("qr", undefined, DALSI));
  const desktop = cistUdalostAnalytiky({ ...navsteva("qr", true, TRETI) });
  const sdileni = cistUdalostAnalytiky(navsteva("sdileni", undefined, "1111111111111111"));
  const trebon = cistUdalostAnalytiky(navsteva("trebondnes", undefined, "2222222222222222"));
  if (qr?.typ !== "navsteva" || desktop?.typ !== "navsteva" || sdileni?.typ !== "navsteva" || trebon?.typ !== "navsteva") {
    return;
  }
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(qr, "android", "mimo_trebonsko", TED), TED, qr.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(desktop, "pocitac", "neurceno", TED), TED, desktop.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(sdileni, "pocitac", "neurceno", TED), TED, sdileni.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(trebon, "pocitac", "neurceno", TED), TED, trebon.doklad);
  const poZdrojich = den(pamet);
  overit("QR jsou dva a desktop je jejich podmnožina", poZdrojich?.zdroje.qr, 2);
  overit("desktopový QR je jeden", poZdrojich?.qrDesktop, 1);
  overit("příchod ze sdílení není stisk tlačítka", poZdrojich?.zdroje.sdileni === 1 && poZdrojich.sdileniKlik === 0);
  overit("trebondnes.cz je samostatný zdroj", poZdrojich?.zdroje.trebondnes, 1);
  overit("jiný zdroj zůstal nula", poZdrojich?.zdroje.ostatni, 0);
  overit("pět návštěv má pět zdrojů", (poZdrojich?.navstevy ?? 0) === 5);

  const opakovani = await zapsatPrirustek(
    pamet.io,
    prirustekZUdalosti(qr, "android", "mimo_trebonsko", TED),
    TED,
    qr.doklad,
  );
  overit("stejný příchod se podruhé nepřičte", opakovani.stav === "ulozeno" && opakovani.uzPrijato, true);
  overit("QR zůstaly dva", den(pamet)?.zdroje.qr, 2);

  const spendlik = cistUdalostAnalytiky({ typ: "spendlik", doklad: "3333333333333333" });
  const druhySpendlik = cistUdalostAnalytiky({ typ: "spendlik", doklad: "4444444444444444" });
  if (spendlik?.typ !== "spendlik" || druhySpendlik?.typ !== "spendlik") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(spendlik, "pocitac", "neurceno", TED), TED, spendlik.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(druhySpendlik, "pocitac", "neurceno", TED), TED, druhySpendlik.doklad);
  overit("dvě kliknutí na špendlík nezaloží návštěvu", den(pamet)?.navstevy, 5);
  overit("špendlíky se sčítají bez zastávky", den(pamet)?.spendlikKlik, 2);
  const skupiny = skupinyDnesnihoChovani(den(pamet)!);
  const spendliky = skupiny.find((skupina) => skupina.nazev === "Špendlíky")?.radky;
  overit("průměr špendlíků je celočíselný podíl", spendliky?.[1]?.hodnota, 0);

  const stisk = cistUdalostAnalytiky({ typ: "sdileni", doklad: "5555555555555555" });
  const nakouknuti = cistUdalostAnalytiky({ typ: "nakouknout", doklad: "6666666666666666" });
  if (stisk?.typ !== "sdileni" || nakouknuti?.typ !== "nakouknout") return;
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(stisk, "pocitac", "neurceno", TED), TED, stisk.doklad);
  await zapsatPrirustek(pamet.io, prirustekZUdalosti(nakouknuti, "pocitac", "neurceno", TED), TED, nakouknuti.doklad);
  overit("stisk sdílení je samostatný", den(pamet)?.sdileniKlik, 1);
  overit("Nakouknutí je samostatné", den(pamet)?.nakouknout, 1);
  overit("akce nezvedly zdroje", den(pamet)?.zdroje.sdileni, 1);

  overit("špendlík s názvem zastávky se odmítne", cistUdalostAnalytiky({ typ: "spendlik", doklad: DOKLAD, misto: "x" }), null);
  overit("cizí zdroj se odmítne", cistUdalostAnalytiky({ ...navsteva(), zdroj: "ostatni" }), null);
  overit("desktop bez QR se odmítne", cistUdalostAnalytiky({ ...navsteva("sdileni"), qrDesktop: true }), null);
  overit("nerozpoznáno nejde poslat z prohlížeče", cistUdalostAnalytiky({ ...navsteva(), zdroj: "nerozpoznano" }), null);
}

function den(pamet: ReturnType<typeof vytvoritPametAnalytiky>) {
  const text = pamet.text(MESIC);
  if (!text) return null;
  return cistMesic(JSON.parse(text) as unknown, MESIC)?.dny[DEN] ?? null;
}

function fronta(): void {
  const jedna: CekajiciAkce = { typ: "spendlik", doklad: DOKLAD };
  const druha: CekajiciAkce = { typ: "spendlik", doklad: DALSI };
  const seStejnym = pridatAkci([jedna], jedna);
  overit("stejný doklad ve frontě zůstane jednou", seStejnym.length, 1);
  let plna: CekajiciAkce[] = [];
  for (let poradi = 0; poradi < 9; poradi += 1) {
    plna = pridatAkci(plna, { typ: "spendlik", doklad: `${poradi}`.padStart(16, "a") });
  }
  overit("fronta podrží posledních osm kliknutí", plna.length, 8);
  overit("potvrzené kliknutí z fronty zmizí", odeberAkci([jedna, druha], DOKLAD), [druha]);
  overit("poškozená fronta se zahodí", cistFrontuAkci("{"), []);
}

function soubory(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const obrazovka = cist("src/components/na-kole/NaKoleObrazovka.tsx");
  const mereni = cist("src/lib/na-kole/analytika/mereni.ts");
  const akce = cist("src/lib/na-kole/analytika/akce.ts");
  const brana = cist("src/lib/brana/analytika/navsteva-klient.ts");
  const spendlik = obrazovka.slice(obrazovka.indexOf("misto.odkazMapy ? ("), obrazovka.indexOf("misto.lokalita"));
  const propojeni = obrazovka.slice(obrazovka.indexOf('className="na-kole-propojeni"'), obrazovka.indexOf("castiSeznamu.ostatni"));
  const nakouknuti = obrazovka.slice(obrazovka.indexOf("function zaznamenatKlikNakouknout"), obrazovka.indexOf("export function NaKoleObrazovka"));
  const sdileni = obrazovka.slice(obrazovka.indexOf("const handleSdilet"), obrazovka.indexOf('className="na-kole-root"'));
  const pozvanka = cist("src/lib/brana/pozvanka-prolnuti.ts");
  const zaznam = akce.slice(akce.indexOf("export async function zaznamenatAkciNaKole"));

  overit("špendlík zůstal odkazem na uloženou adresu", spendlik.includes('href={misto.odkazMapy}') && spendlik.includes('target="_blank"') && !spendlik.includes("onClick"));
  overit(
    "Nakouknout je skutečný odkaz a zápis se nečeká",
    propojeni.includes("href={odkazTrebon}") &&
      propojeni.includes("onClick={zaznamenatKlikNakouknout}") &&
      propojeni.includes("{TEXT_POZVANKY_TREBON}") &&
      pozvanka.includes('TEXT_POZVANKY_TREBON = "Nakouknout do Třeboně"') &&
      nakouknuti.includes('void zaznamenatAkciNaKole("nakouknout")') &&
      !nakouknuti.includes("await "),
  );
  overit(
    "sdílení používá společné tlačítko a zápis se nečeká",
    sdileni.includes("obslouzitStiskSdileni") &&
      sdileni.includes('void zaznamenatAkciNaKole("sdileni")') &&
      obrazovka.includes('aria-label="Sdílet"') &&
      obrazovka.split('aria-label="Sdílet"').length === 2 &&
      !sdileni.includes("await zaznamenatAkciNaKole") &&
      !obrazovka.includes("put(") &&
      !obrazovka.includes("zaznamenatPlochuNaKole"),
  );
  overit("klik na špendlík se jen spočítá", mereni.includes('closest(".na-kole-spendlik")') && !mereni.includes("preventDefault"));
  overit("vyloučení je před dokladem akce", zaznam.indexOf("jeBranaAnalytikaVyloucena()") < zaznam.indexOf("novyDokladAnalytiky"));
  overit("kulturní čtení adresy zůstalo", brana.includes('params.get("zdroj")?.toLowerCase() === "desktop-qr"') && !brana.includes("na_kole_analytika"));
  overit("zbývající integrace je zapsaná", ZBYVAJICI_INTEGRACE_NA_KOLE.length, 4);
}

async function beh(): Promise<void> {
  zdroje();
  await zapis();
  fronta();
  soubory();
  if (selhani > 0) {
    console.error(`Ověření akcí NA KOLE skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření akcí NA KOLE prošla.");
}

void beh();
