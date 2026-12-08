/**
 * Grafy analytiky NA KOLE. Bez sítě a bez zápisu.
 * Spuštění: npm run test:na-kole-analytika-grafy
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { okamzikZPrahy } from "../src/lib/brana/cas";
import {
  sestavitPodkladyGrafuNaKole,
  textDobyNaKole,
  textProcentNaKole,
  textPrumeruNaKole,
  type MesicProGraf,
} from "../src/lib/na-kole/analytika/grafy";
import { prazdnyDenAnalytiky, type DenAnalytiky } from "../src/lib/na-kole/analytika/typy";
import { sestavitZalohuZCteni, serializovatZalohu } from "../src/lib/na-kole/analytika/zaloha";
import { prazdnyMesicAnalytiky } from "../src/lib/na-kole/analytika/typy";

const TED = okamzikZPrahy(2027, 1, 3, 12, 0);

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

function den(uprava: (den: DenAnalytiky) => void): DenAnalytiky {
  const vysledek = prazdnyDenAnalytiky();
  uprava(vysledek);
  return vysledek;
}

function platny(dny: Record<string, DenAnalytiky>): MesicProGraf {
  return { stav: "platny", dny };
}

function obdobi() {
  const mesice: Record<string, MesicProGraf> = {
    "2026-12": platny({
      "2026-12-27": den((polozka) => {
        polozka.navstevy = 5;
        polozka.spendlikKlik = 1;
      }),
      "2026-12-31": den((polozka) => {
        polozka.navstevy = 4;
        polozka.zdroje.sdileni = 1;
      }),
    }),
    "2027-01": platny({
      "2027-01-01": den((polozka) => {
        polozka.navstevy = 5;
        polozka.spendlikKlik = 2;
        polozka.dobaSetrvaniSoucetMs = 90_000;
        polozka.dobaSetrvaniPocet = 1;
        polozka.zdroje.qr = 1;
        polozka.qrDesktop = 1;
      }),
      "2027-01-02": den((polozka) => {
        polozka.navstevy = 1;
        polozka.spendlikKlik = 1;
        polozka.dobaSetrvaniSoucetMs = 1_500;
        polozka.dobaSetrvaniPocet = 1;
      }),
    }),
  };
  const vysledek = sestavitPodkladyGrafuNaKole(mesice, TED, null);
  overit("čtyři období se sestaví", vysledek.ok);
  if (!vysledek.ok) return;
  const tyden = vysledek.podklady[7];
  const mesic = vysledek.podklady[30];
  const ctvrt = vysledek.podklady[90];
  const rok = vysledek.podklady[365];
  overit("7 dní má sedm bodů", tyden.navstevy.aktualni.length, 7);
  overit("30 dní má třicet bodů", mesic.navstevy.aktualni.length, 30);
  overit("90 dní má devadesát bodů", ctvrt.navstevy.aktualni.length, 90);
  overit("rok je po měsících a má méně bodů než dní", rok.rozliseni === "mesic" && rok.navstevy.aktualni.length < 365 && rok.navstevy.aktualni.length > 1);
  overit("rok nemá předchozí křivku", rok.navstevy.predchozi, null);
  overit("přelom roku spočítá oba měsíce", tyden.navstevy.soucet, 10);
  overit("předchozí sedm dní končí před aktuálním oknem", tyden.predchoziOkno?.do, "2026-12-27");
  overit("lednový úsek roku není celý měsíc", rok.navstevy.aktualni[rok.navstevy.aktualni.length - 1]?.pocetDnu, 3);
  overit("průměr špendlíků je ze součtů", tyden.spendliky.prumerObdobi, 0.3);
  overit("text průměru má dvě desetinná místa", textPrumeruNaKole(2 / 5), "0,40");
  overit("doba 90 sekund je 1:30", textDobyNaKole(90_000), "1:30");
  overit("doba 1,5 sekundy je 0:02", textDobyNaKole(1_500), "0:02");
  overit("nulový jmenovatel se nehlásí jako nula procent", textProcentNaKole(null), "Údaj nelze vypočítat.");
  overit("procento má jedno desetinné místo", textProcentNaKole(100 / 3), "33,3 %");
  overit("příchod ze sdílení se počítá", tyden.sdileni.soucetPrichod, 1);
  overit("prázdné zahájení nulu stisku nevytvoří", tyden.sdileni.stisk === "nezahajeno" && tyden.sdileni.soucetStisk === null);
  overit("prázdné zahájení nulu Nakouknutí nevytvoří", tyden.nakouknout.stav === "nezahajeno" && tyden.nakouknout.soucet === null);
  overit("prázdné zahájení nulu plochy nevytvoří", tyden.plocha.stav === "nezahajeno" && tyden.plocha.soucetKlik === null);

  const dira: Record<string, MesicProGraf> = { "2027-01": mesice["2027-01"] ?? { stav: "chybi" } };
  const bezProsince = sestavitPodkladyGrafuNaKole(dira, TED);
  if (!bezProsince.ok) return;
  const neuplny = bezProsince.podklady[7];
  overit("chybějící měsíc není naměřená nula", neuplny.navstevy.aktualni[0]?.stav, "chybi");
  overit("neúplné období nesrovnává změnu", neuplny.uplne === false && neuplny.navstevy.zmenaProcent === null);

  const poskozeny = sestavitPodkladyGrafuNaKole({ ...mesice, "2026-12": { stav: "poskozeny" } }, TED);
  overit("poškozený měsíc nezaloží nulové řady", !poskozeny.ok && poskozeny.ok === false && poskozeny.duvod, "poskozeno");
  const nedostupny = sestavitPodkladyGrafuNaKole({ ...mesice, "2027-01": { stav: "nedostupny" } }, TED);
  overit("nedostupný měsíc nezaloží nulové řady", !nedostupny.ok && nedostupny.ok === false && nedostupny.duvod, "nedostupne");
}

function pomery(): void {
  const mesice: Record<string, MesicProGraf> = {
    "2026-12": platny({}),
    "2027-01": platny({
      "2027-01-01": den((polozka) => {
        polozka.navstevy = 1;
        polozka.dobaSetrvaniSoucetMs = 10_000;
        polozka.dobaSetrvaniPocet = 1;
        polozka.plochaKlik = 5;
        polozka.prochazeni.dnes = { delsi: 1, konec: 1 };
      }),
      "2027-01-02": den((polozka) => {
        polozka.navstevy = 1;
        polozka.dobaSetrvaniSoucetMs = 50_000;
        polozka.dobaSetrvaniPocet = 4;
        polozka.prochazeni.dnes = { delsi: 3, konec: 0 };
      }),
      "2027-01-03": den((polozka) => {
        polozka.spendlikKlik = 4;
      }),
    }),
  };
  const vysledek = sestavitPodkladyGrafuNaKole(mesice, TED, "2027-01-01");
  if (!vysledek.ok) {
    overit("poměry se sestaví", false);
    return;
  }
  const tyden = vysledek.podklady[7];
  overit("doba období je součet dělený počtem hlášení", tyden.doba.prumerMs, 12_000);
  overit("procházení je poměr součtů", tyden.prochazeni.dnes.procento, 25);
  overit("klepnutí na plochu může překročit sto procent", tyden.plocha.procento, 250);
  overit("plocha se ukáže, jakmile existuje skutečná událost", tyden.plocha.stav, "mereno");
  const predPlochou = tyden.plocha.zobrazeni.find((bod) => bod.od === "2026-12-28");
  overit("plocha před zahájením není nula", predPlochou?.stav === "nezahajeno" && predPlochou.hodnota === null);
  const nulaZobrazeni = tyden.plocha.zobrazeni.find((bod) => bod.od === "2027-01-01");
  overit("zobrazení po zahájení může být výslovná nula", nulaZobrazeni?.stav === "cislo" && nulaZobrazeni.hodnota === 0);
  const bezNavstevy = tyden.spendliky.prumer.find((bod) => bod.od === "2027-01-03");
  overit("špendlík bez návštěvy nemá průměr nula", bezNavstevy?.stav, "nelze");
}

function akcePoZahajeni(): void {
  const mesice: Record<string, MesicProGraf> = {
    "2026-12": platny({
      "2026-12-07": den((polozka) => {
        polozka.nakouknout = 9;
        polozka.sdileniKlik = 4;
      }),
      "2026-12-08": den((polozka) => {
        polozka.navstevy = 1;
        polozka.nakouknout = 0;
        polozka.sdileniKlik = 0;
      }),
    }),
  };
  const mereno = sestavitPodkladyGrafuNaKole(mesice, TED, "2026-12-08");
  if (!mereno.ok) {
    overit("akce po zahájení se sestaví", false);
    return;
  }
  const mesic = mereno.podklady[30];
  const pred = mesic.nakouknout.klik.find((bod) => bod.od === "2026-12-07");
  const denZahajeni = mesic.nakouknout.klik.find((bod) => bod.od === "2026-12-08");
  overit("Nakouknutí před zahájením se do součtu nevrací", mesic.nakouknout.soucet, 0);
  overit("den před zahájením není naměřená nula", pred?.stav === "nezahajeno" && pred.hodnota === null);
  overit("nula v den zahájení zůstane nulou", denZahajeni?.stav === "cislo" && denZahajeni.hodnota === 0);
  overit("stisk po zahájení je naměřená nula", mesic.sdileni.stisk === "mereno" && mesic.sdileni.soucetStisk === 0);

  const bezMesice = sestavitPodkladyGrafuNaKole({ "2026-12": platny({}) }, TED, "2027-01-01");
  if (!bezMesice.ok) {
    overit("chybějící měsíc akcí se sestaví", false);
    return;
  }
  overit("akce bez čitelného dne nejsou nula", bezMesice.podklady[7].nakouknout.stav, "nedostupne");
  overit("nedostupný stisk nemá součet", bezMesice.podklady[7].sdileni.soucetStisk, null);
  overit("nedostupná plocha nemá součet", bezMesice.podklady[7].plocha.soucetZobrazeni, null);
}

function exportHistorie(): void {
  const prosinec = prazdnyMesicAnalytiky("2026-12");
  const leden = prazdnyMesicAnalytiky("2027-01");
  prosinec.dny["2026-12-31"] = prazdnyDenAnalytiky();
  const cela = sestavitZalohuZCteni(
    [
      { mesic: "2026-11", cteni: { stav: "neexistuje" } },
      { mesic: "2026-12", cteni: { stav: "platny", dokument: prosinec, etag: "a" } },
      { mesic: "2027-01", cteni: { stav: "platny", dokument: leden, etag: "b" } },
    ],
    TED,
  );
  overit("export s mezerou není označen jako souvislý", cela.ok && cela.zaloha.stavDat, "sMezerami");
  if (!cela.ok) return;
  overit("export má verzi, rozsah a oba měsíce", cela.zaloha.verzeFormatu === 2 && cela.zaloha.rozsah?.od === "2026-11" && cela.zaloha.mesice.length === 2);
  overit("export nese definice a jednotky", cela.zaloha.ukazatele.some((polozka) => polozka.jednotka === "milisekunda") && cela.zaloha.ukazatele.length > 0);
  const text = serializovatZalohu(cela.zaloha);
  overit("export je JSON celé historie", text.includes('"ucel": "kompletni-historie"') && text.includes("2026-12"));

  const dira = sestavitZalohuZCteni(
    [{ mesic: "2026-12", cteni: { stav: "neplatny", etag: "x" } }],
    TED,
  );
  overit("poškozené čtení se nevydá jako kompletní export", !dira.ok && dira.ok === false && dira.duvod, "neuplna");
}

function soubory(): void {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const cist = (cesta: string) => readFileSync(join(root, cesta), "utf8");
  const graf = cist("src/components/na-kole/admin/NaKoleAdminAnalytikaGrafy.tsx");
  const trasa = cist("src/app/api/na-kole/analytika/stahnout/route.ts");
  const brana = cist("src/components/brana/admin/BranaAdminAnalytikaGrafy.tsx");
  overit("ukazatel používá getScreenCTM a prázdné okraje ignoruje", graf.includes("getScreenCTM()") && graf.includes("bodUkazatele.x < 0"));
  overit("vodicí čára je střed slotu a prst nechává svislý posun", graf.includes("touch-pan-y") && graf.includes("souradniceBodu(index, body.length, 0, stropGrafu)"));
  overit("šipky posouvají výběr", graf.includes("ArrowLeft") && graf.includes("ArrowRight"));
  overit("stažení je jen pro správce a nic nezapisuje", trasa.includes("jeAdminPrihlasen") && trasa.includes("status: 409") && !trasa.includes("ulozit") && !trasa.includes(".put("));
  overit("kulturní graf zůstal u svého převodu souřadnic", brana.includes("getScreenCTM()") && !brana.includes("na-kole"));
  overit("karta už neříká, že ovladač není zapojený", !graf.includes("ovladač není zapojený"));
}

function beh(): void {
  obdobi();
  pomery();
  akcePoZahajeni();
  exportHistorie();
  soubory();
  if (selhani > 0) {
    console.error(`Ověření grafů NA KOLE skončilo s ${selhani} neúspěchy.`);
    process.exitCode = 1;
    return;
  }
  console.log("Všechna ověření grafů NA KOLE prošla.");
}

beh();
