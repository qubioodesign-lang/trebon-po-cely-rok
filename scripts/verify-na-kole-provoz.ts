/**
 * Společné vyhodnocení provozu NA KOLE.
 * Administrace i veřejný pohled berou stejné řádky.
 * Dnes otevřeno nezná hodinu a nepočítá včerejší přesah.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dalsiZmenaAktualizaceVPraze, textAktualizaceVPraze } from "@/lib/brana/aktualizace";
import { okamzikZPrahy, type BranaDatum } from "@/lib/brana/cas";
import {
  NA_KOLE_DNY,
  verejnyPohledNaKole,
  type NaKoleDen,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
} from "@/lib/na-kole/model";
import {
  sestavitNaKolePohled,
  textOrientacnihoObdobi,
  zobrazeniPlovoucihoPredelu,
} from "@/lib/na-kole/pohledy";
import { hrefVzkazuNaKole, navratVzkazuNaKole } from "@/lib/na-kole/navrat-vzkazu";
import {
  NA_KOLE_COOKIE_RAZENI,
  hlavickaNaKoleRazeni,
  parseNaKoleRazeni,
  scrollTopKZacatku,
} from "@/lib/na-kole/razeni";
import { textPoctuSrdciNaKole, textProlnutiNaKole } from "@/lib/na-kole/spolecne-udaje";
import {
  pocetPoChybeZapisuSrdce,
  rozhodnoutKlepnutiSrdce,
} from "@/lib/na-kole/srdce-klepnuti";
import {
  NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY,
  NA_KOLE_HLASKA_VEREJNY_NEPLATNY,
  pocetDnesOtevreno,
  radkyPohledu,
  textStavu,
  vysledekVerejnehoCteni,
} from "@/lib/na-kole/vyhodnoceni";

const POMLCKA = "\u2013";

function datum(rok: number, mesic: number, den: number): BranaDatum {
  return { rok, mesic, den };
}

function stejne(nazev: string, skutecnost: unknown, ocekavano: unknown) {
  const a = JSON.stringify(skutecnost);
  const b = JSON.stringify(ocekavano);
  if (a !== b) {
    console.error(`${nazev}\n  skutečnost: ${a}\n  očekáváno: ${b}`);
    process.exitCode = 1;
  }
}

function otevreno(od: string, konec: string): NaKoleStavDne {
  return { stav: "otevreno", intervaly: [{ od, do: konec }] };
}

function tyden(stav: NaKoleStavDne): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, stav])) as NaKoleTyden;
}

function tydenDnu(dny: Partial<Record<NaKoleDen, NaKoleStavDne>>, vychozi: NaKoleStavDne): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, dny[den] ?? vychozi])) as NaKoleTyden;
}

function misto(id: string, nazev: string, uprava: Partial<NaKoleMisto> = {}): NaKoleMisto {
  return {
    id,
    nazev,
    mistopis: "Fiktivní hráz",
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 1,
    zdroje: [{ id: "web", nazev: "Fiktivní web", odkaz: null, poznamka: null }],
    poznamka: null,
    kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden({ stav: "nezjisteno" }) },
    sezony: [],
    vyjimky: [],
    ...uprava,
    interniLokalita: uprava.interniLokalita ?? null,
  };
}

const ctvrtek = datum(2026, 12, 3);
const patek = datum(2026, 12, 4);
const sobota = datum(2026, 12, 5);
const nedele = datum(2026, 12, 6);
const bezny = otevreno("08:00", "20:00");
const sezonni = otevreno("10:00", "16:00");
const zavreno: NaKoleStavDne = { stav: "zavreno" };

const hlavni = misto("hráz", "Hráz", {
  bezny: {
    platnost: { typ: "omezena", od: "2026-01-01", do: "2026-12-31" },
    tyden: tyden(bezny),
  },
  sezony: [{ id: "leto", od: "2026-06-01", do: "2026-08-31", tyden: tyden(sezonni) }],
  vyjimky: [
    { id: "sirsi", od: "2026-07-15", do: "2026-07-16", udaj: zavreno },
    { id: "uzsi", od: "2026-07-15", do: "2026-07-15", udaj: otevreno("12:00", "15:00") },
    { id: "vanoce", od: "2026-12-24", do: "2026-12-26", udaj: zavreno },
  ],
  kontrola: {
    posledniOvereni: "2020-01-01",
    nejblizsiKontrola: "2020-01-08",
    pravidelnost: 7,
  },
});

const bezKontroly = misto("hráz-bez", "Hráz", {
  bezny: hlavni.bezny,
  sezony: hlavni.sezony,
  vyjimky: hlavni.vyjimky,
});

stejne("úsporné celé hodiny", textStavu(otevreno("14:00", "18:00")), `14${POMLCKA}18`);
stejne("minuty jen když nejsou nulové", textStavu(otevreno("14:30", "18:00")), `14:30${POMLCKA}18`);
stejne("bez nuly na začátku", textStavu(bezny), `8${POMLCKA}20`);
stejne(
  "více intervalů",
  textStavu({
    stav: "otevreno",
    intervaly: [
      { od: "11:00", do: "14:00" },
      { od: "17:00", do: "22:00" },
    ],
  }),
  `11${POMLCKA}14, 17${POMLCKA}22`,
);
stejne("známý začátek", textStavu({ stav: "od", od: "11:00" }), "Od 11");
stejne("zavřeno", textStavu(zavreno), "Zavřeno");
stejne("nezjištěno", textStavu({ stav: "nezjisteno" }), "Neověřeno");

stejne("výjimka má přednost", radkyPohledu(hlavni, "dnes", datum(2026, 7, 15)), ["Zavřeno"]);
stejne("po výjimce sezona", radkyPohledu(hlavni, "dnes", datum(2026, 7, 17)), [`10${POMLCKA}16`]);
stejne("poslední den sezony", radkyPohledu(hlavni, "dnes", datum(2026, 8, 31)), [`10${POMLCKA}16`]);
stejne("den po sezoně běžný provoz", radkyPohledu(hlavni, "dnes", datum(2026, 9, 1)), [`8${POMLCKA}20`]);
stejne("první den platnosti", radkyPohledu(hlavni, "dnes", datum(2026, 1, 1)), [`8${POMLCKA}20`]);
stejne("poslední den platnosti", radkyPohledu(hlavni, "dnes", datum(2026, 12, 31)), [`8${POMLCKA}20`]);
stejne("po platnosti nezjištěno", radkyPohledu(hlavni, "dnes", datum(2027, 1, 1)), ["Neověřeno"]);
stejne("propadlý termín kontroly nemění provoz", radkyPohledu(hlavni, "tyden", ctvrtek), radkyPohledu(bezKontroly, "tyden", ctvrtek));
stejne("vánoční výjimka", radkyPohledu(hlavni, "dnes", datum(2026, 12, 24)), ["Zavřeno"]);
stejne("návrat po výjimce", radkyPohledu(hlavni, "dnes", datum(2026, 12, 27)), [`8${POMLCKA}20`]);

const pulnoc = misto("noc", "Noční", {
  bezny: {
    platnost: { typ: "neomezena" },
    tyden: tydenDnu(
      { sobota: otevreno("18:00", "02:00"), nedele: zavreno },
      { stav: "nezjisteno" },
    ),
  },
});
stejne("přesah patří sobotě", radkyPohledu(pulnoc, "dnes", sobota), [`18${POMLCKA}02`]);
stejne("neděle bez textu o přesahu", radkyPohledu(pulnoc, "dnes", nedele), ["Zavřeno"]);
stejne(
  "víkend bez pokračování",
  radkyPohledu(pulnoc, "vikend", ctvrtek),
  [`So 18${POMLCKA}02`, "Ne Zavřeno"],
);

const odMisto = misto("od", "Od jedenácti", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden({ stav: "od", od: "11:00" }) },
});
const skryte = misto("skryte", "Skrytá", {
  verejne: false,
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(bezny) },
});
const zavrene = misto("zavrene", "Zavřená", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
});
const neznama = misto("neznama", "Neznámá");
const kratce = misto("kratce", "Krátce", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(otevreno("08:00", "09:00")) },
});

stejne(
  "dnes otevřeno nezávisí na hodině a nepočítá skryté ani přesah",
  pocetDnesOtevreno([hlavni, odMisto, skryte, zavrene, neznama, kratce, pulnoc], nedele),
  3,
);
stejne(
  "stejný počet při druhém čtení",
  pocetDnesOtevreno([hlavni, odMisto, skryte, zavrene, neznama, kratce, pulnoc], nedele),
  pocetDnesOtevreno([hlavni, odMisto, skryte, zavrene, neznama, kratce, pulnoc], nedele),
);
stejne("sobotní přesah se počítá jen v sobotu", pocetDnesOtevreno([pulnoc], sobota), 1);
stejne("nedělní přesah se nepočítá", pocetDnesOtevreno([pulnoc], nedele), 0);

const tydenni = misto("týden", "Týdenní", {
  bezny: {
    platnost: { typ: "neomezena" },
    tyden: tydenDnu(
      {
        pondeli: otevreno("14:00", "18:00"),
        utery: otevreno("14:00", "18:00"),
        streda: otevreno("14:00", "18:00"),
        ctvrtek: otevreno("14:00", "18:00"),
        patek: otevreno("14:00", "18:00"),
        sobota: otevreno("10:00", "18:00"),
        nedele: zavreno,
      },
      { stav: "nezjisteno" },
    ),
  },
});

stejne("dnes bez zkratky dne", radkyPohledu(tydenni, "dnes", ctvrtek), [`14${POMLCKA}18`]);
stejne("zítra je následující den", radkyPohledu(tydenni, "zitra", ctvrtek), [`14${POMLCKA}18`]);
stejne("pátek před víkendem", radkyPohledu(tydenni, "zitra", patek), [`10${POMLCKA}18`]);
stejne("chronologie od čtvrtka", radkyPohledu(tydenni, "tyden", ctvrtek), [
  `Čt${POMLCKA}Pá 14${POMLCKA}18`,
  `So 10${POMLCKA}18`,
  "Ne Zavřeno",
  `Po${POMLCKA}St 14${POMLCKA}18`,
]);
stejne("denně při shodě sedmi dnů", radkyPohledu(hlavni, "tyden", ctvrtek), [`Denně 8${POMLCKA}20`]);
stejne("víkend aktuálního týdne v neděli", radkyPohledu(tydenni, "vikend", nedele), [
  `So 10${POMLCKA}18`,
  "Ne Zavřeno",
]);

stejne("hlavička dne", textOrientacnihoObdobi("dnes", ctvrtek), "Čtvrtek 3. 12.");
stejne("hlavička zítřka přes měsíc", textOrientacnihoObdobi("zitra", datum(2026, 11, 30)), "Úterý 1. 12.");
stejne("hlavička týdne ve stejném měsíci", textOrientacnihoObdobi("tyden", datum(2026, 12, 1)), `1.${POMLCKA}7. 12.`);
stejne("hlavička přes měsíc", textOrientacnihoObdobi("tyden", datum(2026, 11, 30)), `30. 11. ${POMLCKA} 6. 12.`);
stejne("hlavička přes rok", textOrientacnihoObdobi("tyden", datum(2026, 12, 30)), `30. 12. ${POMLCKA} 5. 1.`);

const presRok = misto("rok", "Přes rok", {
  bezny: {
    platnost: { typ: "neomezena" },
    tyden: tydenDnu(
      {
        sobota: otevreno("10:00", "18:00"),
        nedele: otevreno("10:00", "18:00"),
      },
      bezny,
    ),
  },
});
stejne("chronologie přes rok", radkyPohledu(presRok, "tyden", datum(2026, 12, 30)), [
  `St${POMLCKA}Pá 8${POMLCKA}20`,
  `So${POMLCKA}Ne 10${POMLCKA}18`,
  `Po${POMLCKA}Út 8${POMLCKA}20`,
]);

const vyberZavreny = misto("vyber-b", "Výběr později", {
  vyber: { zarazeno: true, poradi: 2 },
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(bezny) },
});
const vyberOtevreny = misto("vyber-a", "Výběr dřív", {
  vyber: { zarazeno: true, poradi: 1 },
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
});
const zaba = misto("zaba", "Žába", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(bezny) },
});
const alfa = misto("alfa", "Alfa", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
});

const dokument: NaKoleDokument = {
  verze: 1,
  mista: [zaba, vyberZavreny, skryte, alfa, vyberOtevreny],
};
const verejna = verejnyPohledNaKole(dokument).mista;
const pohled = sestavitNaKolePohled(verejna, "dnes", ctvrtek);

stejne(
  "pořadí výběru nezávisí na provozu",
  pohled.vyber.map((polozka) => polozka.id),
  ["vyber-a", "vyber-b"],
);
stejne(
  "ostatní česky abecedně",
  pohled.ostatni.map((polozka) => polozka.id),
  ["alfa", "zaba"],
);
stejne("skryté místo není ve veřejném výřezu", verejna.some((polozka) => polozka.id === "skryte"), false);

const holice = misto("hospoda", "Hospoda", {
  interniLokalita: "Holice",
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(otevreno("09:00", "17:00")) },
});
const chlum = misto("chalupa", "Chalupa", {
  interniLokalita: "Chlum",
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(otevreno("11:00", "15:00")) },
});
const majdalena = misto("cukrarna", "Cukrárna", {
  interniLokalita: "Majdalena",
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(otevreno("10:00", "18:00")) },
});
const stejnaA = misto("luznice-alfa", "Alfa u Lužnice", { interniLokalita: "Lužnice" });
const stejnaZ = misto("luznice-zaba", "Žába u Lužnice", { interniLokalita: "Lužnice" });
const bezMezer = misto("alfa-bez", "Alfa", { interniLokalita: "   " });
const bezNull = misto("zaba-bez", "Žába", { interniLokalita: null });
const skrytaLokalita = misto("skryta-lokalita", "Skrytá lokalita", {
  verejne: false,
  interniLokalita: "AAA-SKRYTA",
});
const vyberDriv = misto("vyber-driv", "Žába ve výběru", {
  vyber: { zarazeno: true, poradi: 1 },
  interniLokalita: "Žďár",
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(otevreno("08:00", "12:00")) },
});
const vyberPozde = misto("vyber-pozde", "Alfa ve výběru", {
  vyber: { zarazeno: true, poradi: 2 },
  interniLokalita: "Aaa",
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
});
const dokumentRazeni: NaKoleDokument = {
  verze: 1,
  mista: [bezNull, majdalena, vyberPozde, skrytaLokalita, chlum, holice, bezMezer, vyberDriv, stejnaZ, stejnaA],
};
const verejnaRazeni = verejnyPohledNaKole(dokumentRazeni);
const lokalityRazeni = new Map(
  dokumentRazeni.mista.filter((polozka) => polozka.verejne).map((polozka) => [polozka.id, polozka.interniLokalita]),
);
const poradiNazev = ["alfa-bez", "luznice-alfa", "cukrarna", "hospoda", "chalupa", "zaba-bez", "luznice-zaba"];
const poradiMisto = ["hospoda", "chalupa", "luznice-alfa", "luznice-zaba", "cukrarna", "alfa-bez", "zaba-bez"];
stejne(
  "veřejný JSON nemá lokalitu řazení",
  JSON.stringify(verejnaRazeni).includes("Holice") ||
    JSON.stringify(verejnaRazeni).includes("AAA-SKRYTA") ||
    JSON.stringify(verejnaRazeni).includes("interniLokalita"),
  false,
);
for (const pohledId of ["dnes", "zitra", "vikend", "tyden"] as const) {
  const podleNazvu = sestavitNaKolePohled(verejnaRazeni.mista, pohledId, ctvrtek, "nazev", lokalityRazeni);
  const podleMista = sestavitNaKolePohled(verejnaRazeni.mista, pohledId, ctvrtek, "misto", lokalityRazeni);
  stejne(`výběr ${pohledId} zůstává redakční`, podleMista.vyber.map((polozka) => polozka.id), [
    "vyber-driv",
    "vyber-pozde",
  ]);
  stejne(`názvy ${pohledId}`, podleNazvu.ostatni.map((polozka) => polozka.id), poradiNazev);
  stejne(`lokality ${pohledId}`, podleMista.ostatni.map((polozka) => polozka.id), poradiMisto);
  stejne(
    `doba zůstává u místa ${pohledId}`,
    podleMista.ostatni.find((polozka) => polozka.id === "hospoda")?.radky,
    radkyPohledu(holice, pohledId, ctvrtek),
  );
  const json = JSON.stringify(podleMista);
  stejne(
    `klient ${pohledId} ukáže stejné místo jako řazení`,
    podleMista.ostatni.find((polozka) => polozka.id === "hospoda")?.lokalita,
    "Holice",
  );
  stejne(
    `klient ${pohledId} nemá místopis ani skrytou lokalitu`,
    json.includes("Fiktivní hráz") || json.includes("interniLokalita") || json.includes("AAA-SKRYTA"),
    false,
  );
  stejne(
    `prázdné místo ${pohledId} nemá druhý řádek`,
    podleMista.ostatni.find((polozka) => polozka.id === "alfa-bez")?.lokalita,
    null,
  );
  stejne(`klient ${pohledId} nemá skryté`, json.includes("skryta-lokalita"), false);
}
stejne(
  "prázdný výběr řadí všechna veřejná místa",
  sestavitNaKolePohled(
    verejnyPohledNaKole({ verze: 1, mista: [bezNull, holice, chlum] }).mista,
    "dnes",
    ctvrtek,
    "misto",
    new Map([
      ["hospoda", "Holice"],
      ["chalupa", "Chlum"],
      ["zaba-bez", null],
    ]),
  ).ostatni.map((polozka) => polozka.id),
  ["hospoda", "chalupa", "zaba-bez"],
);
stejne(
  "všechna místa ve výběru nemají zbytek",
  sestavitNaKolePohled(
    verejnyPohledNaKole({ verze: 1, mista: [vyberPozde, vyberDriv, skrytaLokalita] }).mista,
    "tyden",
    ctvrtek,
    "misto",
    new Map([
      ["vyber-pozde", "Aaa"],
      ["vyber-driv", "Žďár"],
    ]),
  ).ostatni.map((polozka) => polozka.id),
  [],
);
const hlavickaMista = hlavickaNaKoleRazeni("misto", true);
stejne("cookie začíná volbou", hlavickaMista.startsWith(`${NA_KOLE_COOKIE_RAZENI}=misto`), true);
stejne("cookie je jen pro /na-kole", hlavickaMista.includes("Path=/na-kole") && !hlavickaMista.includes("Path=/;"), true);
stejne("https cookie je Secure", hlavickaMista.includes("Secure"), true);
stejne("http cookie není Secure", hlavickaNaKoleRazeni("nazev", false).includes("Secure"), false);
stejne("platná volba místa", parseNaKoleRazeni("misto"), "misto");
stejne("platná volba názvu", parseNaKoleRazeni("nazev"), "nazev");
stejne("cizí cookie spadne na název", parseNaKoleRazeni("misto; Path=/"), "nazev");
stejne("chybějící cookie je název", parseNaKoleRazeni(undefined), "nazev");
stejne("seznam se kotví k řádku řazení", scrollTopKZacatku(80, 400, 120), 360);
stejne("už zarovnaný řádek se neposouvá", scrollTopKZacatku(200, 120, 120), 200);
const pohledy = ["dnes", "zitra", "vikend", "tyden"] as const;
const poradiPohledu = pohledy.map((pohledId) => {
  const sestava = sestavitNaKolePohled(verejna, pohledId, ctvrtek);
  return [...sestava.vyber, ...sestava.ostatni].map((polozka) => polozka.id).join(",");
});
stejne(
  "čtyři pohledy mají stejné pořadí a místo jen jednou",
  poradiPohledu.every((radek) => radek === poradiPohledu[0]) &&
    new Set(poradiPohledu[0]?.split(",")).size === poradiPohledu[0]?.split(",").length,
  true,
);
stejne("veřejný počet vynechává skryté a zavřené", pohled.vetaDnes?.pocet, 2);
stejne(
  "administrace a veřejný výřez mají stejný týden",
  radkyPohledu(tydenni, "tyden", ctvrtek),
  radkyPohledu(verejnyPohledNaKole({ verze: 1, mista: [tydenni] }).mista[0]!, "tyden", ctvrtek),
);

stejne("prázdný dokument", vysledekVerejnehoCteni("neexistuje", null), { stav: "mista", mista: [] });
stejne(
  "platný dokument bez míst",
  vysledekVerejnehoCteni("platny", { verze: 1, mista: [] }),
  { stav: "mista", mista: [] },
);
stejne("neplatný dokument není nula", vysledekVerejnehoCteni("neplatny", null).stav, "chyba");
stejne(
  "neplatný dokument má vlastní větu",
  vysledekVerejnehoCteni("neplatny", null),
  { stav: "chyba", hlaska: NA_KOLE_HLASKA_VEREJNY_NEPLATNY },
);
stejne(
  "nedostupný dokument není prázdný seznam",
  vysledekVerejnehoCteni("nedostupne", null),
  { stav: "chyba", hlaska: NA_KOLE_HLASKA_VEREJNY_NEDOSTUPNY },
);

const prazdnyPohled = sestavitNaKolePohled([], "dnes", ctvrtek);
stejne("prázdný seznam má nulu", prazdnyPohled.vetaDnes?.pocet, 0);
stejne("jiný pohled počet nemá", sestavitNaKolePohled([], "tyden", ctvrtek).vetaDnes, null);

const sOdkazem = misto("s-odkazem", "S odkazem", {
  odkazMapy: "https://mapy.com/s/fiktivni-s-odkazem",
  interniLokalita: "TAJNA-MAPA-LOKALITA",
  poznamka: "TAJNA-MAPA-POZNAMKA",
  vyber: { zarazeno: true, poradi: 1 },
});
const bezOdkazu = misto("bez-odkazu", "Bez odkazu");
const skryteSOdkazem = misto("skryte-s-odkazem", "Skryté s odkazem", {
  verejne: false,
  odkazMapy: "https://mapy.com/s/fiktivni-skryte",
  poznamka: "TAJNA-SKRYTA-MAPA",
});
const mapaVerejna = verejnyPohledNaKole({
  verze: 1,
  mista: [sOdkazem, bezOdkazu, skryteSOdkazem],
});
const mapaJson = JSON.stringify(mapaVerejna);
stejne(
  "skryté místo s odkazem není veřejně",
  mapaVerejna.mista.some((polozka) => polozka.id === "skryte-s-odkazem"),
  false,
);
stejne("veřejný JSON nemá skrytý odkaz", mapaJson.includes("fiktivni-skryte"), false);
stejne("veřejný JSON nemá interní lokalitu", mapaJson.includes("TAJNA-MAPA-LOKALITA"), false);
stejne("veřejný JSON nemá poznámku", mapaJson.includes("TAJNA-MAPA-POZNAMKA"), false);
stejne("veřejný JSON nemá skrytou poznámku", mapaJson.includes("TAJNA-SKRYTA-MAPA"), false);
stejne(
  "místo s odkazem si adresu nechá",
  mapaVerejna.mista.find((polozka) => polozka.id === "s-odkazem")?.odkazMapy,
  "https://mapy.com/s/fiktivni-s-odkazem",
);
stejne(
  "místo bez odkazu má null",
  mapaVerejna.mista.find((polozka) => polozka.id === "bez-odkazu")?.odkazMapy,
  null,
);
for (const pohledId of pohledy) {
  const sestava = sestavitNaKolePohled(mapaVerejna.mista, pohledId, ctvrtek);
  const radky = [...sestava.vyber, ...sestava.ostatni];
  stejne(
    `pohled ${pohledId} ponechá uložený odkaz`,
    radky.find((polozka) => polozka.id === "s-odkazem")?.odkazMapy,
    "https://mapy.com/s/fiktivni-s-odkazem",
  );
  stejne(
    `pohled ${pohledId} místo bez odkazu`,
    radky.find((polozka) => polozka.id === "bez-odkazu")?.odkazMapy,
    null,
  );
  stejne(
    `pohled ${pohledId} skryté místo neukáže`,
    radky.some((polozka) => polozka.id === "skryte-s-odkazem"),
    false,
  );
}

const root = fileURLToPath(new URL("..", import.meta.url));
const obrazovka = readFileSync(join(root, "src/components/na-kole/NaKoleObrazovka.tsx"), "utf8");
const swipe = readFileSync(join(root, "src/components/na-kole/NaKoleSwipe.tsx"), "utf8");
const styl = readFileSync(join(root, "src/app/na-kole/na-kole.css"), "utf8");
stejne(
  "špendlík je odkaz jen s uloženou adresou",
  obrazovka.includes("misto.odkazMapy ? (") &&
    obrazovka.includes('href={misto.odkazMapy}') &&
    obrazovka.includes('target="_blank"') &&
    obrazovka.includes('rel="noopener noreferrer"') &&
    obrazovka.includes("na-kole-spendlik") &&
    obrazovka.includes("na-kole-spendlik-ikona") &&
    !obrazovka.includes("sessionStorage"),
  true,
);
stejne(
  "gesta a grafika špendlíku zůstaly",
  swipe.includes("MIN_VZDALENOST_SWIPE = 50") &&
    swipe.includes("PRAH_ROZHODNUTI_SMERU = 10") &&
    swipe.includes("jeInteraktivniPrvek") &&
    styl.includes("width: 2.75rem") &&
    styl.includes("height: 2.75rem") &&
    styl.includes("width: calc(0.95rem * 1.25)"),
  true,
);

stejne("předěl při části ve Výběru", zobrazeniPlovoucihoPredelu(1, 2), {
  vyber: true,
  predel: true,
  ostatni: true,
});
stejne("bez Výběru jen abeceda", zobrazeniPlovoucihoPredelu(0, 3), {
  vyber: false,
  predel: false,
  ostatni: true,
});
stejne("celý Výběr bez předělu", zobrazeniPlovoucihoPredelu(4, 0), {
  vyber: true,
  predel: false,
  ostatni: false,
});
stejne("prázdné veřejné místo bez seznamu", zobrazeniPlovoucihoPredelu(0, 0), {
  vyber: false,
  predel: false,
  ostatni: false,
});

const skryteVeVyberu = misto("skryte-ve-vyberu", "Skryté ve Výběru", {
  verejne: false,
  vyber: { zarazeno: true, poradi: 9 },
});
const skryteMimoVyber = misto("skryte-mimo-vyber", "Skryté mimo Výběr", {
  verejne: false,
});
const verejnyVyber = misto("verejny-vyber", "Veřejný výběr", {
  vyber: { zarazeno: true, poradi: 1 },
});
const verejnyDruhy = misto("verejny-druhy", "Veřejný druhý", {
  vyber: { zarazeno: true, poradi: 2 },
});
const abecedni = misto("abecedni", "Abecední zastávka");

function stavPredelu(mista: NaKoleMisto[]) {
  return pohledy.map((pohledId) => {
    const verejnaMista = verejnyPohledNaKole({ verze: 1, mista }).mista;
    const sestava = sestavitNaKolePohled(verejnaMista, pohledId, ctvrtek);
    return {
      pohled: pohledId,
      vyber: sestava.vyber.map((polozka) => polozka.id),
      ostatni: sestava.ostatni.map((polozka) => polozka.id),
      zobrazeni: zobrazeniPlovoucihoPredelu(sestava.vyber.length, sestava.ostatni.length),
      skryte: verejnaMista.some((polozka) => polozka.id.startsWith("skryte")),
    };
  });
}

stejne("část veřejných míst ve Výběru", stavPredelu([verejnyVyber, abecedni, skryteVeVyberu]), [
  {
    pohled: "dnes",
    vyber: ["verejny-vyber"],
    ostatni: ["abecedni"],
    zobrazeni: { vyber: true, predel: true, ostatni: true },
    skryte: false,
  },
  {
    pohled: "zitra",
    vyber: ["verejny-vyber"],
    ostatni: ["abecedni"],
    zobrazeni: { vyber: true, predel: true, ostatni: true },
    skryte: false,
  },
  {
    pohled: "vikend",
    vyber: ["verejny-vyber"],
    ostatni: ["abecedni"],
    zobrazeni: { vyber: true, predel: true, ostatni: true },
    skryte: false,
  },
  {
    pohled: "tyden",
    vyber: ["verejny-vyber"],
    ostatni: ["abecedni"],
    zobrazeni: { vyber: true, predel: true, ostatni: true },
    skryte: false,
  },
]);
stejne(
  "žádné veřejné místo ve Výběru",
  stavPredelu([skryteVeVyberu, abecedni]),
  pohledy.map((pohledId) => ({
    pohled: pohledId,
    vyber: [],
    ostatni: ["abecedni"],
    zobrazeni: { vyber: false, predel: false, ostatni: true },
    skryte: false,
  })),
);
stejne(
  "všechna veřejná místa ve Výběru",
  stavPredelu([verejnyVyber, verejnyDruhy, skryteMimoVyber]),
  pohledy.map((pohledId) => ({
    pohled: pohledId,
    vyber: ["verejny-vyber", "verejny-druhy"],
    ostatni: [],
    zobrazeni: { vyber: true, predel: false, ostatni: false },
    skryte: false,
  })),
);
stejne(
  "žádné veřejné místo",
  stavPredelu([skryteVeVyberu, skryteMimoVyber]),
  pohledy.map((pohledId) => ({
    pohled: pohledId,
    vyber: [],
    ostatni: [],
    zobrazeni: { vyber: false, predel: false, ostatni: false },
    skryte: false,
  })),
);
stejne(
  "prázdný dokument bez předělu",
  stavPredelu([]),
  pohledy.map((pohledId) => ({
    pohled: pohledId,
    vyber: [],
    ostatni: [],
    zobrazeni: { vyber: false, predel: false, ostatni: false },
    skryte: false,
  })),
);
const pozvanka = readFileSync(join(root, "src/lib/brana/pozvanka-prolnuti.ts"), "utf8");
stejne(
  "obrazovka předěl váže na obě veřejné části",
  obrazovka.includes("zobrazeniPlovoucihoPredelu(vyber.length, ostatni.length)") &&
    obrazovka.includes("castiSeznamu.vyber") &&
    obrazovka.includes("castiSeznamu.predel") &&
    obrazovka.includes("castiSeznamu.ostatni") &&
    obrazovka.includes("{TEXT_POZVANKY_TREBON}") &&
    obrazovka.includes("href={odkazTrebon}") &&
    pozvanka.includes('TEXT_POZVANKY_TREBON = "Nakouknout do Třeboně"') &&
    obrazovka.includes("Podle názvu") &&
    obrazovka.includes("Podle místa") &&
    obrazovka.includes('id="na-kole-razeni"') &&
    obrazovka.includes("scrollTopKZacatku") &&
    obrazovka.includes("na-kole-obsah") &&
    !obrazovka.includes("Dále A–Z") &&
    !obrazovka.includes("interniLokalita") &&
    !obrazovka.includes("window.scrollTo") &&
    obrazovka.includes("na-kole-propojeni-znacka") &&
    obrazovka.includes("<NaKoleSrdce") &&
    !obrazovka.includes("/api/brana/vztah") &&
    obrazovka.includes("{prolnuti ? <p className=\"na-kole-propojeni-popis\">{prolnuti}</p> : null}") &&
    !obrazovka.includes("NA_KOLE_UKAZKOVE_PROLNUTI") &&
    !obrazovka.includes("NA_KOLE_UKAZKOVY_VZTAH") &&
    !obrazovka.includes("Náměstí se obléklo do bílé") &&
    !obrazovka.includes("1\u00a0458") &&
    !obrazovka.includes("pricistVztah") &&
    !obrazovka.includes("/api/brana/vztah"),
  true,
);
const strankaRazeni = readFileSync(join(root, "src/components/na-kole/NaKoleStranka.tsx"), "utf8");
stejne(
  "gesto ponechá volbu v cookie",
  swipe.includes("naKoleHref(cil.cesta, vzhled)") && !swipe.includes("razeni="),
  true,
);
stejne(
  "stránka čte cookie a lokalitu nenechá v props obrazovky",
  strankaRazeni.includes("parseNaKoleRazeni") &&
    strankaRazeni.includes("nacteni.lokality") &&
    strankaRazeni.includes("razeni={razeni}") &&
    !strankaRazeni.includes("lokality={"),
  true,
);
stejne(
  "aktivní volba bere měď názvu",
  styl.includes('.na-kole-razeni-volba[aria-pressed="true"]') &&
    styl.includes("color: var(--na-kole-znacna);") &&
    styl.includes("background: none;") &&
    styl.includes("border: 0;"),
  true,
);
stejne(
  "místo je těsně pod názvem a provoz má dva pixely",
  styl.includes(".na-kole-misto-misto") &&
    styl.includes("font-size: 0.75rem;") &&
    styl.includes("font-weight: 300;") &&
    styl.includes("line-height: 1.2;") &&
    styl.includes("margin: 2px 0 0;") &&
    styl.includes("margin-top: 8px;") &&
    obrazovka.includes("na-kole-misto-misto") &&
    !obrazovka.includes("na-kole-misto-lokalita"),
  true,
);

const MEZERA = "\u00a0";
stejne("skutečný počet má kulturní mezeru", textPoctuSrdciNaKole({ stav: "ok", pocet: 2134 }, false), `2${MEZERA}134`);
stejne(
  "skutečný základ mimo Preview zůstává",
  textPoctuSrdciNaKole({ stav: "ok", pocet: 1247 }, false),
  `1${MEZERA}247`,
);
stejne("malý počet mezeru nemá", textPoctuSrdciNaKole({ stav: "ok", pocet: 999 }, false), "999");
stejne("nedostupný počet se neukáže", textPoctuSrdciNaKole({ stav: "chyba" }, false), null);
stejne(
  "izolované Preview neukáže základ",
  textPoctuSrdciNaKole({ stav: "ok", pocet: 1247 }, true),
  null,
);
stejne(
  "izolované Preview neukáže ani jiný počet",
  textPoctuSrdciNaKole({ stav: "ok", pocet: 2134 }, true),
  null,
);
stejne("skutečný text prolnutí zůstane celý", textProlnutiNaKole("Rybník zamrzl a\ncesta vede dál"), "Rybník zamrzl a\ncesta vede dál");
stejne("nedostupné prolnutí řádek nemá", textProlnutiNaKole(null), null);
stejne("prázdné prolnutí řádek nemá", textProlnutiNaKole("  "), null);

const stranka = readFileSync(join(root, "src/components/na-kole/NaKoleStranka.tsx"), "utf8");
const spolecne = readFileSync(join(root, "src/lib/na-kole/spolecne-udaje.ts"), "utf8");
const kulturniSrdce = readFileSync(join(root, "src/components/brana/BranaKotvaScrollProvider.tsx"), "utf8");
const ukazky = readFileSync(join(root, "src/lib/na-kole/ukazkova-data.ts"), "utf8");
const formatPoctu = 'String(pocet).replace(/\\B(?=(\\d{3})+(?!\\d))/g, "\\u00a0")';
stejne(
  "stránka čte společné údaje a v Preview počet schová",
  stranka.includes("nacistVztahPocet()") &&
    stranka.includes("nacistPozvankuPrvnihoProlnuti()") &&
    stranka.includes("textPoctuSrdciNaKole(vztah, jeNaKoleTestovaciBeh())") &&
    stranka.includes("textProlnutiNaKole(pozvanka?.popis)") &&
    !stranka.includes("pricistVztah") &&
    !stranka.includes("put(") &&
    !spolecne.includes("blob-sit") &&
    !spolecne.includes("1247"),
  true,
);
stejne("formát počtu je stejný jako v kulturní BRÁNĚ", spolecne.includes(formatPoctu) && kulturniSrdce.includes(formatPoctu), true);

const srdceZdroj = readFileSync(join(root, "src/components/na-kole/NaKoleSrdce.tsx"), "utf8");
const prvni = rozhodnoutKlepnutiSrdce(1758, false);
stejne(
  "první klepnutí přičte jedničku",
  prvni.zapis && prvni.pred === 1758 && prvni.zobrazeny === 1759,
  true,
);
stejne(
  "opakované klepnutí téhož otevření už nezapisuje",
  rozhodnoutKlepnutiSrdce(1759, true).zapis === false,
  true,
);
stejne(
  "chyba zápisu vrátí počet před klepnutím",
  prvni.zapis && pocetPoChybeZapisuSrdce(prvni.pred) === 1758,
  true,
);
stejne(
  "skrytý počet se nezapíše",
  rozhodnoutKlepnutiSrdce(null, false).zapis === false,
  true,
);
stejne(
  "srdíčko NA KOLE používá společné počítadlo a kulturní dech",
  srdceZdroj.includes("rozhodnoutKlepnutiSrdce") &&
    srdceZdroj.includes("pocetPoChybeZapisuSrdce") &&
    srdceZdroj.includes('fetch("/api/brana/vztah", { method: "POST" })') &&
    srdceZdroj.includes("na-kole-orientace-srdce") &&
    srdceZdroj.includes("na-kole-srdce-pulz") &&
    srdceZdroj.includes('aria-label="Třeboň v srdci"') &&
    !srdceZdroj.includes("pricistVztah") &&
    !srdceZdroj.includes("analytika") &&
    !srdceZdroj.includes("zapocitanoRef.current = false") &&
    styl.includes("na-kole-srdce-dech") &&
    styl.includes("na-kole-srdce-pulz") &&
    styl.includes("na-kole-srdce-barva"),
  true,
);
stejne(
  "ukázkové společné údaje jsou pryč",
  !ukazky.includes("NA_KOLE_UKAZKOVY_VZTAH") &&
    !ukazky.includes("NA_KOLE_UKAZKOVE_PROLNUTI") &&
    !ukazky.includes("Náměstí se obléklo do bílé") &&
    !ukazky.includes("NA_KOLE_UKAZKOVA_AKTUALIZACE") &&
    !ukazky.includes("9:40"),
  true,
);
stejne(
  "text prolnutí se přirozeně zalamuje",
  styl.includes("white-space: pre-wrap") &&
    styl.includes("overflow-wrap: break-word") &&
    !styl.includes("line-clamp") &&
    !styl.includes("text-overflow: ellipsis"),
  true,
);
for (const cesta of [
  "src/app/na-kole/(verejne)/page.tsx",
  "src/app/na-kole/(verejne)/zitra/page.tsx",
  "src/app/na-kole/(verejne)/vikend/page.tsx",
  "src/app/na-kole/(verejne)/tyden/page.tsx",
]) {
  stejne(
    `${cesta} sdílí stejné údaje`,
    readFileSync(join(root, cesta), "utf8").includes("<NaKoleStranka"),
    true,
  );
}
for (const cesta of [
  "src/app/na-kole/page.tsx",
  "src/app/na-kole/zitra/page.tsx",
  "src/app/na-kole/vikend/page.tsx",
  "src/app/na-kole/tyden/page.tsx",
]) {
  stejne(`${cesta} nezakládá druhou veřejnou stránku`, existsSync(join(root, cesta)), false);
}

const pata = obrazovka.indexOf('className="na-kole-pata"');
const vyzva = obrazovka.slice(pata, obrazovka.indexOf('className="na-kole-pata-aktualizace"'));
stejne(
  "pata je ve scrollovaném obsahu i bez seznamu",
  pata > obrazovka.indexOf("castiSeznamu.ostatni") &&
    pata < obrazovka.indexOf("</NaKoleSwipe>") &&
    !vyzva.includes("castiSeznamu") &&
    vyzva.includes("Znáte zajímavou zastávku?") &&
    vyzva.includes("Zanechte vzkaz") &&
    vyzva.includes("<BranaIkonaObalka />") &&
    vyzva.includes("na-kole-uvod-ikona--pivo") &&
    vyzva.includes("na-kole-uvod-ikona--jidlo") &&
    vyzva.includes('href={odkazVzkazu}') &&
    vyzva.includes("</Link>") &&
    !vyzva.includes("<button"),
  true,
);
const prepinac = readFileSync(join(root, "src/components/brana/BranaPrepinacCasti.tsx"), "utf8");
stejne(
  "hlavička a pata čtou jeden stav Aktualizováno",
  (obrazovka.match(/<BranaAktualizaceProvider>/g) ?? []).length === 1 &&
    (obrazovka.match(/<BranaTextAktualizace \/>/g) ?? []).length === 1 &&
    (prepinac.match(/<BranaTextAktualizace \/>/g) ?? []).length === 1 &&
    obrazovka.includes("<BranaPrepinacCasti") &&
    prepinac.includes('className="na-kole-aktualizace"') &&
    !obrazovka.includes("9:40") &&
    !prepinac.includes("9:40") &&
    !obrazovka.includes("NA_KOLE_UKAZKOVA_AKTUALIZACE"),
  true,
);
stejne(
  "pata nemá rámeček, kartu ani pevnou pozici",
  styl.includes(".na-kole-pata {") &&
    styl.includes(".na-kole-pata-vyzva {") &&
    styl.includes("background: none") &&
    styl.includes("border: 0") &&
    styl.includes(".na-kole-pata-aktualizace {") &&
    styl.includes("height: 18px") &&
    styl.includes("height: calc(18px * 1.1)") &&
    styl.includes("height: calc(18px * 0.86)") &&
    styl.includes('data-na-kole-vzhled="den"') &&
    styl.includes('data-na-kole-vzhled="noc"') &&
    !styl.slice(styl.indexOf(".na-kole-pata {"), styl.indexOf(".na-kole-dnes-veta")).includes("position: fixed") &&
    !styl.slice(styl.indexOf(".na-kole-pata {"), styl.indexOf(".na-kole-dnes-veta")).includes("position: sticky"),
  true,
);
const predSestou = okamzikZPrahy(2026, 8, 1, 5, 59);
const sesta = okamzikZPrahy(2026, 8, 1, 6, 0);
const predOdpolednem = okamzikZPrahy(2026, 8, 1, 15, 29);
const odpoledne = okamzikZPrahy(2026, 8, 1, 15, 30);
const pulnocDne = okamzikZPrahy(2026, 8, 1, 0, 0);
stejne("před 6:00", textAktualizaceVPraze(predSestou), "Aktualizováno včera v 15:30");
stejne("od 6:00", textAktualizaceVPraze(sesta), "Aktualizováno dnes v 6:00");
stejne("před 15:30", textAktualizaceVPraze(predOdpolednem), "Aktualizováno dnes v 6:00");
stejne("od 15:30", textAktualizaceVPraze(odpoledne), "Aktualizováno dnes v 15:30");
stejne("půlnoc", textAktualizaceVPraze(pulnocDne), "Aktualizováno včera v 15:30");
stejne(
  "další změna před 6:00 je 6:00",
  dalsiZmenaAktualizaceVPraze(predSestou).getTime(),
  sesta.getTime(),
);
stejne(
  "další změna v 6:00 je 15:30",
  dalsiZmenaAktualizaceVPraze(sesta).getTime(),
  odpoledne.getTime(),
);
stejne(
  "další změna v 15:30 je půlnoc",
  dalsiZmenaAktualizaceVPraze(odpoledne).getTime(),
  okamzikZPrahy(2026, 8, 2, 0, 0).getTime(),
);

const pohledyVzkazu = ["/na-kole", "/na-kole/zitra", "/na-kole/vikend", "/na-kole/tyden"] as const;
for (const cestaPohledu of pohledyVzkazu) {
  stejne(
    `návrat ${cestaPohledu}`,
    navratVzkazuNaKole(cestaPohledu),
    cestaPohledu,
  );
  stejne(
    `odkaz z www na ${cestaPohledu}`,
    hrefVzkazuNaKole("/brana/vzkaz", cestaPohledu),
    `/brana/vzkaz?navrat=${encodeURIComponent(cestaPohledu)}`,
  );
}
stejne("odkaz na subdoméně", hrefVzkazuNaKole("/vzkaz", "/na-kole/tyden"), "/vzkaz?navrat=%2Fna-kole%2Ftyden");
for (const zakazany of [
  null,
  undefined,
  "",
  " ",
  "/na-kole/",
  "/na-kole?vzhled=noc",
  "/Na-kole",
  "/na-kole/admin",
  "/brana",
  "https://evil.example/na-kole",
  "//evil.example/na-kole",
  "/na-kole/zitra/dalsi",
]) {
  stejne(`zakázaný návrat ${String(zakazany)}`, navratVzkazuNaKole(zakazany), null);
}
stejne("neznámá cesta odkaz nemění", hrefVzkazuNaKole("/brana/vzkaz", "/brana"), "/brana/vzkaz");

const formular = readFileSync(join(root, "src/components/brana/vzkaz/BranaVzkazFormular.tsx"), "utf8");
const vzkazStranka = readFileSync(join(root, "src/components/brana/vzkaz/BranaVzkazStranka.tsx"), "utf8");
const vzkazPage = readFileSync(join(root, "src/app/brana/vzkaz/page.tsx"), "utf8");
stejne(
  "hlavička i celá výzva otevírají stejný vzkaz",
  (obrazovka.match(/href=\{odkazVzkazu\}/g) ?? []).length === 2 &&
    obrazovka.includes('aria-label="Nechte vzkaz BRÁNĚ"') &&
    stranka.includes('hrefVzkazuNaKole(branaVerejnaCesta("vzkaz", host), pohledCesta)') &&
    !obrazovka.includes('fetch("/api/brana/vzkaz"'),
  true,
);
stejne(
  "Aktualizováno zůstává mimo klikací výzvu",
  obrazovka.indexOf('className="na-kole-pata-aktualizace"') > obrazovka.indexOf("</Link>") &&
    !obrazovka.slice(obrazovka.indexOf('className="na-kole-pata-aktualizace"')).includes("odkazVzkazu"),
  true,
);
stejne(
  "bez platného návratu zůstává kulturní Dnes",
  formular.includes('useBranaVerejnaCesta("dnes")') &&
    formular.includes("navratVzkazuNaKole(navrat) ?? branaDomov") &&
    formular.includes("router.push(cil)") &&
    formular.includes('setStav("uspech")') &&
    formular.includes("Nechte vzkaz BRÁNĚ") &&
    formular.includes("Odeslat vzkaz") &&
    formular.includes("Vzkaz možná nedoputoval. Zkuste to prosím ještě jednou.") &&
    formular.includes('fetch("/api/brana/vzkaz"') &&
    vzkazStranka.includes("<BranaVzkazFormular navrat={navrat}") &&
    vzkazStranka.includes("nazevZastavky={nazevZastavky}") &&
    vzkazStranka.includes("navrat = null") &&
    vzkazPage.includes("navratVzkazuNaKole(surovy)") &&
    !formular.includes("after("),
  true,
);

if (process.exitCode) {
  console.error("Ověření provozu NA KOLE selhalo.");
  process.exit(process.exitCode);
}
console.log("Všechna ověření provozu NA KOLE prošla.");
