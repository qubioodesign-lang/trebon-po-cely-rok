/**
 * Ověření zobrazování otevíracích dob Na kole.
 * Spuštění: npm run test:na-kole-provoz
 */

import type { BranaDatum } from "../src/lib/brana/cas";
import {
  NA_KOLE_UKAZKOVA_MISTA,
  type NaKoleMisto,
  type NaKoleProvozniUdaj,
} from "../src/lib/na-kole/ukazkova-data";
import {
  jePotvrzeneOtevreni,
  pocetOtevrenychZastavek,
  provozVDen,
  radkyProvozu,
  seraditMista,
  textOrientacnihoObdobi,
  textProvoznihoUdaje,
} from "../src/lib/na-kole/pohledy";

const datum = (rok: number, mesic: number, den: number): BranaDatum => ({
  rok,
  mesic,
  den,
});

let chyby = 0;

function stejne(nazev: string, skutecnost: unknown, ocekavano: unknown): void {
  const a = JSON.stringify(skutecnost);
  const b = JSON.stringify(ocekavano);
  if (a === b) {
    console.log(`OK  ${nazev}`);
    return;
  }
  chyby += 1;
  console.error(`CHYBA ${nazev}`);
  console.error(`  očekáváno ${b}`);
  console.error(`  vráceno  ${a}`);
}

function misto(id: string): NaKoleMisto {
  const nalezene = NA_KOLE_UKAZKOVA_MISTA.find((polozka) => polozka.id === id);
  if (!nalezene) {
    throw new Error(`Chybí ukázková zastávka ${id}`);
  }
  return nalezene;
}

const otevreno = (od: string, doz: string): NaKoleProvozniUdaj => ({
  stav: "otevreno",
  intervaly: [{ od, do: doz }],
});
const zavreno: NaKoleProvozniUdaj = { stav: "zavreno" };
const nezjisteno: NaKoleProvozniUdaj = { stav: "nezjisteno" };

stejne("jeden interval", textProvoznihoUdaje(otevreno("14", "18")), "14–18");
stejne("minuty", textProvoznihoUdaje(otevreno("10:30", "18")), "10:30–18");
stejne("od hodiny", textProvoznihoUdaje({ stav: "od", od: "11" }), "Od 11");
stejne("zavřeno", textProvoznihoUdaje(zavreno), "Zavřeno");
stejne("nezjištěno", textProvoznihoUdaje(nezjisteno), "Nezjištěno");
stejne(
  "více intervalů",
  textProvoznihoUdaje({
    stav: "otevreno",
    intervaly: [
      { od: "11", do: "14" },
      { od: "17", do: "22" },
    ],
  }),
  "11–14, 17–22",
);
stejne("otevřeno se počítá", jePotvrzeneOtevreni(otevreno("14", "18")), true);
stejne("od se počítá", jePotvrzeneOtevreni({ stav: "od", od: "11" }), true);
stejne("zavřeno se nepočítá", jePotvrzeneOtevreni(zavreno), false);
stejne("nezjištěno se nepočítá", jePotvrzeneOtevreni(nezjisteno), false);

const dnes = datum(2026, 12, 1);
const cafe = misto("cafe-pod-duby");
const kaple = misto("kaple-u-lavky");
const basta = misto("rybarska-basta");
const cesta = misto("cesta-kolem-sveta");
const krizku = misto("u-krizku");
const stoka = misto("zlata-stoka");
const hospoda = misto("hospoda-v-rakosi");
const mlyn = misto("borovansky-mlyn");

stejne("dnes jen úterý", radkyProvozu(stoka, "dnes", dnes), ["14–18"]);
stejne("zítra jen středa", radkyProvozu(stoka, "zitra", dnes), ["14–18"]);
stejne("dnes bez zkratky dne", radkyProvozu(hospoda, "dnes", dnes), ["11–14, 17–22"]);
stejne("minuty v běžném dni", radkyProvozu(mlyn, "dnes", dnes), ["10:30–18"]);

stejne("víkend sloučený", radkyProvozu(basta, "vikend", datum(2026, 11, 20)), [
  "So–Ne 9–17",
]);
stejne("víkend rozdělený", radkyProvozu(stoka, "vikend", dnes), [
  "So 10–18",
  "Ne Zavřeno",
]);

stejne("týden denně", radkyProvozu(mlyn, "tyden", datum(2026, 11, 16)), [
  "Denně 10:30–18",
]);
stejne("týden od pondělí", radkyProvozu(stoka, "tyden", dnes), [
  "Po–Pá 14–18",
  "So 10–18",
  "Ne Zavřeno",
]);
stejne("týden víkend otevřený", radkyProvozu(basta, "tyden", datum(2026, 11, 16)), [
  "Po–Pá Zavřeno",
  "So–Ne 9–17",
]);
stejne("týden sedm řádků", radkyProvozu(krizku, "tyden", dnes), [
  "Po 8–9",
  "Út 9–10",
  "St 10–11",
  "Čt 11–12",
  "Pá 12–13",
  "So 13–14",
  "Ne 14–15",
]);
stejne("týden více intervalů", radkyProvozu(hospoda, "tyden", datum(2026, 11, 16)), [
  "Po Zavřeno",
  "Út–Pá 11–14, 17–22",
  "So 11–23",
  "Ne 11–21",
]);

stejne(
  "záhlaví týdne včetně dneška",
  textOrientacnihoObdobi("tyden", dnes),
  "1.–7. 12.",
);
stejne(
  "přechod měsíců v záhlaví",
  textOrientacnihoObdobi("tyden", datum(2026, 11, 30)),
  "30. 11. – 6. 12.",
);
stejne(
  "přechod roků v záhlaví",
  textOrientacnihoObdobi("tyden", datum(2026, 12, 30)),
  "30. 12. – 5. 1.",
);

stejne("jednodenní zavření", radkyProvozu(cafe, "dnes", datum(2026, 12, 2)), ["Zavřeno"]);
stejne("den před zavřením", radkyProvozu(cafe, "dnes", dnes), ["8–20"]);
stejne("návrat po zavření", radkyProvozu(cafe, "dnes", datum(2026, 12, 3)), ["8–20"]);
stejne("zavření ve týdnu", radkyProvozu(cafe, "tyden", dnes), [
  "Po–Út 8–20",
  "St Zavřeno",
  "Čt–Ne 8–20",
]);

stejne("mimořádné otevření", radkyProvozu(kaple, "dnes", datum(2026, 12, 5)), ["14–17"]);
stejne("kaple před výjimkou", radkyProvozu(kaple, "dnes", dnes), ["Zavřeno"]);
stejne("návrat po otevření", radkyProvozu(kaple, "dnes", datum(2026, 12, 6)), ["Zavřeno"]);
stejne("otevření ve víkendu", radkyProvozu(kaple, "vikend", dnes), [
  "So 14–17",
  "Ne Zavřeno",
]);

stejne("vícedenní výjimka", radkyProvozu(basta, "tyden", dnes), [
  "Po–St Zavřeno",
  "Čt–Pá 10–16",
  "So–Ne 9–17",
]);
stejne("během výjimky", radkyProvozu(basta, "dnes", datum(2026, 12, 3)), ["10–16"]);
stejne("návrat po vícedenní výjimce", radkyProvozu(basta, "tyden", datum(2026, 12, 8)), [
  "Po–Pá Zavřeno",
  "So–Ne 9–17",
]);

stejne("přes rok otevřeno", textProvoznihoUdaje(provozVDen(cesta, datum(2026, 12, 31))), "10–18");
stejne("přes rok poslední den", textProvoznihoUdaje(provozVDen(cesta, datum(2027, 1, 2))), "10–18");
stejne("návrat po přelomu roku", textProvoznihoUdaje(provozVDen(cesta, datum(2027, 1, 3))), "Nezjištěno");
stejne("týden přes rok", radkyProvozu(cesta, "tyden", datum(2026, 12, 30)), [
  "Po–St Nezjištěno",
  "Čt–So 10–18",
  "Ne Nezjištěno",
]);

const prekryta: NaKoleMisto = {
  id: "prekryti",
  nazev: "Překrytí",
  lokalita: null,
  poradiVyberu: null,
  tyden: [otevreno("8", "16"), otevreno("8", "16"), otevreno("8", "16"), otevreno("8", "16"), otevreno("8", "16"), otevreno("8", "16"), otevreno("8", "16")],
  vyjimky: [
    {
      od: datum(2026, 12, 1),
      do: datum(2026, 12, 5),
      udaj: zavreno,
    },
    {
      od: datum(2026, 12, 3),
      do: datum(2026, 12, 3),
      udaj: otevreno("12", "15"),
    },
  ],
};
stejne("pozdější výjimka má přednost", textProvoznihoUdaje(provozVDen(prekryta, datum(2026, 12, 3))), "12–15");
stejne("širší výjimka zůstává vedle", textProvoznihoUdaje(provozVDen(prekryta, datum(2026, 12, 4))), "Zavřeno");

stejne("počet 1. 12.", pocetOtevrenychZastavek(NA_KOLE_UKAZKOVA_MISTA, dnes), 12);
stejne("počet při zavření", pocetOtevrenychZastavek(NA_KOLE_UKAZKOVA_MISTA, datum(2026, 12, 2)), 11);
stejne("počet při otevření", pocetOtevrenychZastavek(NA_KOLE_UKAZKOVA_MISTA, datum(2026, 12, 5)), 14);
stejne("počet po návratu", pocetOtevrenychZastavek(NA_KOLE_UKAZKOVA_MISTA, datum(2026, 12, 8)), 12);

const poradi = seraditMista(NA_KOLE_UKAZKOVA_MISTA);
stejne(
  "pořadí zastávek",
  [...poradi.vyber, ...poradi.ostatni].map((polozka) => polozka.id),
  [
    "zlata-stoka",
    "hajenka",
    "rybarska-basta",
    "cafe-pod-duby",
    "na-konci-aleje",
    "borovansky-mlyn",
    "cesta-kolem-sveta",
    "hospoda-v-rakosi",
    "kaple-u-lavky",
    "lovecka-chata",
    "obcerstveni-pod-duby",
    "pristaviste",
    "sadky",
    "u-krizku",
    "vytopna",
  ],
);

if (chyby > 0) {
  console.error(`\n${chyby} chyb`);
  process.exit(1);
}

console.log("\nVšechna ověření otevíracích dob prošla.");
