/**
 * Izolované ověření společného přepínače VE MĚSTĚ / NA KOLE.
 * Bez sítě, bez Blobu, bez prohlížeče.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  odkazNaKoleVHlavicce,
  odkazStranyPrepinace,
} from "../src/components/brana/BranaPrepinacCasti";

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

const prepinac = cist("src/components/brana/BranaPrepinacCasti.tsx");
const naKole = cist("src/components/na-kole/NaKoleObrazovka.tsx");
const stranka = cist("src/components/na-kole/NaKoleStranka.tsx");
const obrazovka = cist("src/components/brana/BranaObrazovka.tsx");
const obal = cist("src/components/brana/BranaDenniDobaObal.tsx");
const hlavni = cist("src/components/brana/BranaHlavni.tsx");
const css = cist("src/app/na-kole/na-kole.css");
const informace = cist("src/components/brana/informace/BranaInformaceStranka.tsx");
const vzkaz = cist("src/components/brana/vzkaz/BranaVzkazStranka.tsx");

stejne("aktivni strana neni odkaz", odkazStranyPrepinace(true, "/na-kole") === null);
stejne("neaktivni strana ma cil", odkazStranyPrepinace(false, "/na-kole") === "/na-kole");
stejne("prazdny cil zustava text", odkazStranyPrepinace(false, null) === null);
stejne("preview otevira na kole", odkazNaKoleVHlavicce(true) === "/na-kole");
stejne("mimo preview cil chybi", odkazNaKoleVHlavicce(false) === null);

stejne("odkaz je Link", prepinac.includes('from "next/link"'));
stejne("bez replace", !prepinac.includes("replace"));
stejne("bez noveho okna", !prepinac.includes("target="));
stejne("relativni cil", prepinac.includes('"/na-kole"'));
stejne("neimportuje nabidku", !prepinac.includes("BranaVyzvaPlocha") && !prepinac.includes("zavritVyzvuPlochy"));
stejne("neimportuje cely css na kole", !prepinac.includes("na-kole.css"));
stejne("styl nema seznam na kole", !prepinac.includes(".na-kole-seznam") && !prepinac.includes(".na-kole-pozadi"));
stejne("styl ma mrizku etalonu", prepinac.includes("grid-template-columns: 1fr auto 1fr"));
stejne("styl ma vysku etalonu", prepinac.includes("min-height: calc(2rem + 0.125rem + 0.9375rem * 1.375)"));
stejne("denni med", prepinac.includes("#e5ad85"));
stejne("nocni med", prepinac.includes("#cf9168"));

stejne("na kole je aktivni kolo", naKole.includes('aktivni="kolo"'));
stejne("na kole ma odkaz mesta", naKole.includes("odkazMesta={odkazMesta}"));
stejne("na kole nema odkaz na sebe", naKole.includes("odkazKola={null}"));
stejne("stranka sklada dnes", stranka.includes('branaVerejnaCesta("dnes", host)'));

stejne("mesto je aktivni", obrazovka.includes('aktivni="mesto"'));
stejne("mesto nema odkaz na sebe", obrazovka.includes("odkazMesta={null}"));
stejne("mesto pouziva pripraveny cil", obrazovka.includes("odkazNaKoleVHlavicce(smerNaKoleOtevreny)"));
stejne("datum zustava", obrazovka.includes("formatDenDatum(dnesVPraze())"));
stejne("aktualizovano je v prepinaci", prepinac.includes("BranaTextAktualizace"));
stejne("obalka zustava", obrazovka.includes("BranaIkonaObalka"));
stejne("sdileni zustava", obrazovka.includes("BranaTlacitkoSdileni"));
stejne("srdce zustava", obrazovka.includes("BranaVztahKTrebone"));
stejne("kotva rada je pryc", !obrazovka.includes("brana-kotva-blok"));

stejne("obal vychozi zavreno", obal.includes("smerNaKoleOtevreny = false"));
stejne(
  "hlavni cte spolecne otevreni",
  hlavni.includes("smerNaKoleOtevreny={jeVerejneOtevreniNaKole()}"),
);
stejne(
  "otevreni vraci produkci i testovaci beh",
  cist("src/lib/na-kole/verejne-otevreni.ts").includes(
    "return jeNaKoleTestovaciBeh() || jeNaKoleProdukcniBeh()",
  ),
);
stejne("informace prepinac nemaji", !informace.includes("BranaPrepinacCasti"));
stejne("vzkaz prepinac nema", !vzkaz.includes("BranaPrepinacCasti"));

stejne("css den kulturni", css.includes(".brana-verejna--den .na-kole-prepinac"));
stejne("css noc kulturni", css.includes(".brana-verejna--noc .na-kole-prepinac"));
stejne("css med dnem", css.includes("#e5ad85"));
stejne("css med noci", css.includes("#cf9168"));

const layoutPwa = cist("src/app/na-kole/(verejne)/layout.tsx");
const instalace = cist("src/app/na-kole/(verejne)/instalace.tsx");
stejne("pwa layout zustava", layoutPwa.includes("jeBranaSubdomenaHost"));
stejne("pwa registrace zustava", instalace.includes("BranaRegistracePWA"));
stejne("pwa nabidka zustava", instalace.includes("BranaVyzvaPlocha"));

if (process.exitCode) {
  console.error("Přepínač NA KOLE: neprošlo.");
} else {
  console.log("Přepínač NA KOLE: vše prošlo. OK=" + ok);
}
