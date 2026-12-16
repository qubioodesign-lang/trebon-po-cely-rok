/**
 * Čas nabídky sdílení a replay vůči fázi dokončení.
 * Spuštění: npx tsx scripts/verify-nabidka-pred-dokoncenim.ts
 */
import { readFileSync } from "node:fs";
import {
  PREDSTIH_NABIDKY_SDILENI_MS,
  casNabidkyPredDokoncenimMs,
  maZacitReplay,
  maZacitSdileniOkamziku,
} from "../src/lib/prolnuti-nabidka-cas";

function prodlevaDokonceno(delkaMs: number, prekrytiMs: number): number {
  return Math.max(80, delkaMs + 80 - prekrytiMs);
}

function chyba(text: string): never {
  throw new Error(text);
}

function fazeBehu(beh: Beh): string {
  return beh.faze;
}

if (PREDSTIH_NABIDKY_SDILENI_MS !== 2_000) {
  chyba("předstih nabídky má být 2000 ms");
}

const produkce = prodlevaDokonceno(5_000, 500);
if (produkce !== 4_580) {
  chyba(`produkční dokončení má zůstat 4580 ms, je ${produkce}`);
}

const nabidkaProdukce = casNabidkyPredDokoncenimMs(produkce);
if (nabidkaProdukce !== 2_580) {
  chyba(`nabídka má začít v 2580 ms, je ${nabidkaProdukce}`);
}
if (produkce - nabidkaProdukce !== 2_000) {
  chyba("odstup nabídky od dokončení nemá 2000 ms");
}

if (casNabidkyPredDokoncenimMs(80) !== 0) {
  chyba("krátká prodleva nesmí naplánovat záporný čas");
}
if (casNabidkyPredDokoncenimMs(2_000) !== 0) {
  chyba("prodleva rovná předstihu má nabídku v čase 0");
}
if (casNabidkyPredDokoncenimMs(2_001) !== 1) {
  chyba("prodleva 2001 ms má nabídku v 1 ms");
}

if (maZacitSdileniOkamziku("prolnuti", { nabidkaCasna: true, faze: "prolinuti" }) !== true) {
  chyba("časná nabídka má ukázat sdílení ještě ve fázi prolinani");
}
if (maZacitReplay({ nabidkaCasna: true, zobrazitSipku: false }) !== true) {
  chyba("časná nabídka má spustit i čekání na replay");
}
if (maZacitSdileniOkamziku("prolnuti", { nabidkaCasna: false, faze: "prolinuti" }) !== false) {
  chyba("před nabídkou sdílení nesmí být vidět");
}
if (maZacitReplay({ nabidkaCasna: false, zobrazitSipku: false }) !== false) {
  chyba("před nabídkou replay nesmí začít");
}
if (maZacitSdileniOkamziku("prolnuti", { nabidkaCasna: false, faze: "dokonceno" }) !== true) {
  chyba("omezený pohyb dál ukazuje sdílení až ve fázi dokonceno");
}
if (maZacitReplay({ nabidkaCasna: false, zobrazitSipku: false }) !== false) {
  chyba("omezený pohyb nespouští replay před šipkou");
}
if (maZacitReplay({ nabidkaCasna: false, zobrazitSipku: true }) !== true) {
  chyba("omezený pohyb spouští replay až se šipkou");
}
if (maZacitSdileniOkamziku("foto", { nabidkaCasna: true, faze: "dokonceno" }) !== false) {
  chyba("jiný typ položky sdílení okamžiku neukazuje");
}
if (maZacitSdileniOkamziku("prolnuti", null) !== false || maZacitReplay(null) !== false) {
  chyba("po zrušení ovládání musí oba prvky zůstat skryté");
}

interface Beh {
  id: number;
  casovace: { beh: number; cas: number; fn: () => void; zruseno: boolean }[];
  ted: number;
  nabidka: boolean;
  faze: string;
  sipka: boolean;
}

function novyBeh(): Beh {
  return { id: 1, casovace: [], ted: 0, nabidka: false, faze: "cekani", sipka: false };
}

function zrusit(beh: Beh) {
  for (const casovac of beh.casovace) casovac.zruseno = true;
  beh.id += 1;
  beh.nabidka = false;
  beh.faze = "cekani";
  beh.sipka = false;
}

function naplanovat(beh: Beh, fn: () => void, ms: number) {
  const id = beh.id;
  beh.casovace.push({
    beh: id,
    cas: beh.ted + ms,
    zruseno: false,
    fn: () => {
      if (beh.id !== id) return;
      fn();
    },
  });
}

function naplanovatPosledniKrok(beh: Beh, prodleva: number) {
  const id = beh.id;
  beh.faze = "prolinuti";
  naplanovat(beh, () => {
    if (beh.id !== id) return;
    beh.nabidka = true;
  }, casNabidkyPredDokoncenimMs(prodleva));
  naplanovat(beh, () => {
    if (beh.id !== id) return;
    beh.faze = "dokonceno";
  }, prodleva);
}

function dosahnout(beh: Beh, cil: number) {
  const pripravene = beh.casovace
    .filter((casovac) => !casovac.zruseno && casovac.cas <= cil)
    .sort((a, b) => a.cas - b.cas);
  for (const casovac of pripravene) {
    casovac.zruseno = true;
    beh.ted = casovac.cas;
    casovac.fn();
  }
  beh.ted = cil;
}

const predcasny = novyBeh();
naplanovatPosledniKrok(predcasny, produkce);
dosahnout(predcasny, nabidkaProdukce);
if (!predcasny.nabidka || fazeBehu(predcasny) !== "prolinuti") {
  chyba("v čase nabídky má být sdílení vidět a fáze ještě prolinani");
}
zrusit(predcasny);
dosahnout(predcasny, produkce + 100);
if (predcasny.nabidka || fazeBehu(predcasny) !== "cekani") {
  chyba("předčasný replay musí skrýt nabídku a zrušit dokončení");
}

const opakovany = novyBeh();
naplanovatPosledniKrok(opakovany, produkce);
dosahnout(opakovany, nabidkaProdukce);
zrusit(opakovany);
const startOpakovani = opakovany.ted;
naplanovatPosledniKrok(opakovany, produkce);
dosahnout(opakovany, startOpakovani + nabidkaProdukce - 1);
if (opakovany.nabidka) {
  chyba("druhé přehrání nesmí ukázat nabídku před svým vlastním časem");
}
dosahnout(opakovany, startOpakovani + nabidkaProdukce);
if (!opakovany.nabidka || fazeBehu(opakovany) !== "prolinuti") {
  chyba("druhé přehrání má nabídku znovu 2000 ms před svým dokončením");
}
dosahnout(opakovany, startOpakovani + produkce);
if (fazeBehu(opakovany) !== "dokonceno") {
  chyba("druhé přehrání má doběhnout do fáze dokonceno");
}

const prechod = novyBeh();
naplanovatPosledniKrok(prechod, produkce);
dosahnout(prechod, 1_000);
zrusit(prechod);
dosahnout(prechod, produkce + 500);
if (prechod.nabidka || fazeBehu(prechod) !== "cekani") {
  chyba("přechod na další položku nesmí později zobrazit nabídku původního prolnutí");
}

const prolnuti = readFileSync("src/components/ZobrazeniProlnuti.tsx", "utf8");
const omezeny = prolnuti.slice(
  prolnuti.indexOf("if (reducedMotion)"),
  prolnuti.indexOf("spustitKrokProlnuti(0, beh)")
);
if (omezeny.includes("setNabidkaCasna(true)")) {
  chyba("omezený pohyb nesmí zapínat časnou nabídku");
}
if (!omezeny.includes('setFaze("dokonceno")')) {
  chyba("omezený pohyb má dál dokončit fázi hned");
}
if (!prolnuti.includes("casNabidkyPredDokoncenimMs(prodlevaDokonceno)")) {
  chyba("poslední krok musí plánovat nabídku ze stejné prodlevy jako dokončení");
}

const galerie = readFileSync("src/components/GalerieHlavni.tsx", "utf8");
if (!galerie.includes("ODSTUP_REPLAY_PO_SDILENI_MS = 400")) {
  chyba("odstup replay má zůstat 400 ms");
}
if (!galerie.includes("fadeMs={prolnutiCasovani.replayFadeMs}")) {
  chyba("náběh má dál používat uložený replayFadeMs");
}

const nahled = readFileSync("src/components/admin/AdminNahledProlnuti.tsx", "utf8");
if (nahled.includes("nabidkaCasna")) {
  chyba("administrativní náhled nesmí číst časnou nabídku");
}
if (!nahled.includes("viditelna={ovladani.zobrazitSipku}")) {
  chyba("administrativní náhled má dál řídit šipku původním příznakem");
}

console.log("OK: nabídka 2000 ms před dokončením, odstup replay 400 ms");
console.log(`  dokončení ${produkce} ms, nabídka ${nabidkaProdukce} ms`);
console.log("  předčasný replay, opakovaný replay i přechod na další položku ruší časovače");
