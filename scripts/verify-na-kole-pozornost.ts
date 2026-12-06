/**
 * Výpočet Pozornosti. Bez zápisu, bez notifikace a bez změny vyhodnocení provozu.
 * Spuštění: npm run test:na-kole-pozornost
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BranaDatum } from "@/lib/brana/cas";
import { pridatDny } from "@/lib/brana/cas";
import {
  NA_KOLE_DNY,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
} from "@/lib/na-kole/model";
import {
  pocetNezjistenoDnes,
  sestavitPozornost,
  textDuvoduPozornosti,
  textRadkuPozornosti,
  TEXT_KONTROLA_BEZ_TERMINU,
  type PodkladSpolupracePozornosti,
} from "@/lib/na-kole/pozornost/vypocet";
import { radkyPohledu, stavDne } from "@/lib/na-kole/vyhodnoceni";

const DNES = datum(2026, 4, 1);
const ZAVRENO: NaKoleStavDne = { stav: "zavreno" };
const NEZJISTENO: NaKoleStavDne = { stav: "nezjisteno" };

function datum(rok: number, mesic: number, den: number): BranaDatum {
  return { rok, mesic, den };
}

function iso(den: BranaDatum): string {
  const mesic = String(den.mesic).padStart(2, "0");
  const cislo = String(den.den).padStart(2, "0");
  return `${den.rok}-${mesic}-${cislo}`;
}

function tyden(stav: NaKoleStavDne): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, stav])) as NaKoleTyden;
}

function misto(
  id: string,
  nazev: string,
  cast: Partial<NaKoleMisto> = {},
): NaKoleMisto {
  return {
    id,
    nazev,
    interniLokalita: null,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 2,
    zdroje: [],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: "2099-06-01",
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden(ZAVRENO) },
    sezony: [],
    vyjimky: [],
    ...cast,
  };
}

function omezena(doDne: string): NaKoleMisto["bezny"] {
  return {
    platnost: { typ: "omezena", od: "2026-01-01", do: doDne },
    tyden: tyden(ZAVRENO),
  };
}

function kontakt(
  mistoId: string,
  cast: Partial<PodkladSpolupracePozornosti> = {},
): PodkladSpolupracePozornosti {
  return {
    mistoId,
    generace: "generace-mista",
    telefon: null,
    overeniKontaktu: null,
    odkazy: [],
    ...cast,
  };
}

function radkyDuvodu(
  zastavka: NaKoleMisto,
  dnes = DNES,
  spoluprace: readonly PodkladSpolupracePozornosti[] = [],
) {
  const polozka = sestavitPozornost([zastavka], spoluprace, dnes)[0];
  return polozka?.duvody.map((duvod) => textRadkuPozornosti(zastavka, duvod, dnes)) ?? [];
}

function texty(zastavky: readonly NaKoleMisto[], dnes = DNES, spoluprace: readonly PodkladSpolupracePozornosti[] = []) {
  return sestavitPozornost(zastavky, spoluprace, dnes).map((polozka) => ({
    id: polozka.id,
    nazev: polozka.nazev,
    duvody: polozka.duvody.map(textDuvoduPozornosti),
  }));
}

function overit(nazev: string, podminka: boolean) {
  if (!podminka) {
    console.error(`FAIL ${nazev}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

function stejne(nazev: string, skutecnost: unknown, ocekavano: unknown) {
  const a = JSON.stringify(skutecnost);
  const b = JSON.stringify(ocekavano);
  if (a !== b) {
    console.error(`FAIL ${nazev}\n  skutečnost: ${a}\n  očekáváno: ${b}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

const konecZa7 = iso(pridatDny(DNES, 7));
const konecZa8 = iso(pridatDny(DNES, 8));

stejne(
  "konec platnosti za 8 dní není důvod",
  texty([misto("osm", "Osm", { bezny: omezena(konecZa8) })]),
  [],
);
stejne(
  "konec platnosti za 7 dní je důvod Platnost",
  texty([misto("sedm", "Sedm", { bezny: omezena(konecZa7) })]),
  [{ id: "sedm", nazev: "Sedm", duvody: ["Platnost"] }],
);
stejne(
  "poslední den platnosti je důvod Platnost",
  texty([misto("dnes", "Dnes", { bezny: omezena(iso(DNES)) })]),
  [{ id: "dnes", nazev: "Dnes", duvody: ["Platnost"] }],
);
stejne(
  "první den po skončení platnosti je důvod Platnost",
  texty([misto("po", "Po", { bezny: omezena("2026-03-31") })]),
  [{ id: "po", nazev: "Po", duvody: ["Platnost"] }],
);
stejne(
  "neomezená platnost není důvod Platnost",
  texty([misto("neomezene", "Neomezené")]),
  [],
);

const navazujiciSezona = misto("navazani", "Navázání", {
  bezny: omezena(konecZa7),
  sezony: [
    {
      id: "leto",
      od: iso(pridatDny(DNES, 8)),
      do: "2026-05-31",
      tyden: tyden({ stav: "otevreno", intervaly: [{ od: "10:00", do: "18:00" }] }),
    },
  ],
});
stejne("navazující sezona po běžném provozu není důvod Platnost", texty([navazujiciSezona]), []);
stejne(
  "po sezoně pokračuje neomezený běžný provoz",
  texty([
    misto("sezona", "Sezona", {
      sezony: [{ id: "jaro", od: "2026-04-01", do: konecZa7, tyden: tyden(ZAVRENO) }],
    }),
  ]),
  [],
);

const konciciVyjimka = misto("vyjimka", "Výjimka", {
  vyjimky: [{ id: "svatek", od: "2026-04-01", do: konecZa7, udaj: ZAVRENO }],
});
stejne("končící výjimka s platným běžným provozem není důvod Platnost", texty([konciciVyjimka]), []);
stejne(
  "den po výjimce bere běžný provoz",
  stavDne(konciciVyjimka, pridatDny(DNES, 8)),
  ZAVRENO,
);

const mezera = misto("mezera", "Mezera", {
  bezny: omezena("2026-03-15"),
  sezony: [
    { id: "prvni", od: "2026-04-01", do: "2026-04-03", tyden: tyden(ZAVRENO) },
    { id: "druha", od: "2026-04-07", do: "2026-04-20", tyden: tyden(ZAVRENO) },
  ],
});
stejne(
  "nepokrytá mezera mezi obdobími je důvod Platnost",
  texty([mezera]),
  [{ id: "mezera", nazev: "Mezera", duvody: ["Platnost"] }],
);
stejne("den mezery je automaticky Nezjištěno", stavDne(mezera, datum(2026, 4, 4)), NEZJISTENO);

const vedome = misto("vedome", "Vědomé", {
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(NEZJISTENO) },
});
stejne("vědomě zadané Nezjištěno není důvod Platnost", texty([vedome]), []);
stejne("vědomé Nezjištěno zůstává dnešním stavem", stavDne(vedome, DNES), NEZJISTENO);

const automaticke = misto("automaticke", "Automatické", { bezny: omezena("2026-03-31") });
stejne(
  "automatické Nezjištěno po expiraci je důvod Platnost",
  texty([automaticke]),
  [{ id: "automaticke", nazev: "Automatické", duvody: ["Platnost"] }],
);
stejne("po expiraci je dnešní stav Nezjištěno", stavDne(automaticke, DNES), NEZJISTENO);

stejne(
  "kontrola dnes je důvod Kontrola",
  texty([
    misto("dnes-kontrola", "Dnes kontrola", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: iso(DNES), pravidelnost: 14 },
    }),
  ]),
  [{ id: "dnes-kontrola", nazev: "Dnes kontrola", duvody: ["Kontrola"] }],
);
stejne(
  "kontrola zítra není důvod",
  texty([
    misto("zitra", "Zítra", {
      kontrola: {
        posledniOvereni: null,
        nejblizsiKontrola: iso(pridatDny(DNES, 1)),
        pravidelnost: 7,
      },
    }),
  ]),
  [],
);
stejne(
  "kontrola po termínu je důvod Kontrola",
  texty([
    misto("po-terminu", "Po termínu", {
      kontrola: { posledniOvereni: "2026-03-01", nejblizsiKontrola: "2026-03-31", pravidelnost: 30 },
    }),
  ]),
  [{ id: "po-terminu", nazev: "Po termínu", duvody: ["Kontrola"] }],
);
stejne(
  "chybějící termín kontroly má vlastní znění",
  texty([
    misto("bez-terminu", "Bez termínu", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
    }),
  ]),
  [{ id: "bez-terminu", nazev: "Bez termínu", duvody: [TEXT_KONTROLA_BEZ_TERMINU] }],
);

const skryta = misto("skryta", "Skrytá", {
  verejne: false,
  bezny: omezena("2026-02-01"),
  kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
});
stejne(
  "skrytá zastávka nemá Platnost a má chybějící kontrolu i kontakt",
  texty([skryta], datum(2026, 3, 1), [kontakt("skryta", { telefon: "+420777000111" })]),
  [{ id: "skryta", nazev: "Skrytá", duvody: [TEXT_KONTROLA_BEZ_TERMINU, "Kontakt"] }],
);
stejne(
  "skrytá zastávka po konci platnosti je veřejně Nezjištěno",
  stavDne(skryta, DNES),
  NEZJISTENO,
);

const vice = misto("vice", "Více", {
  bezny: omezena("2026-03-31"),
  kontrola: { posledniOvereni: null, nejblizsiKontrola: "2026-03-20", pravidelnost: 90 },
});
stejne(
  "jedna zastávka nese Platnost, Kontrolu i Kontakt",
  texty([vice], DNES, [kontakt("vice", { telefon: "777000222" })]),
  [{ id: "vice", nazev: "Více", duvody: ["Platnost", "Kontrola", "Kontakt"] }],
);

stejne(
  "seznam je seřazený podle českého názvu",
  texty([
    misto("zaba", "Žába", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
    }),
    misto("cap", "Čáp", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
    }),
    misto("alfa", "Alfa", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
    }),
  ], datum(2026, 2, 1)).map((polozka) => polozka.nazev),
  ["Alfa", "Čáp", "Žába"],
);

const predBreznem = datum(2026, 2, 28);
const brezen = datum(2026, 3, 1);
const sTelefonem = misto("telefon", "Telefon");
stejne(
  "před 1. březnem kontakt důvod není",
  texty([sTelefonem], predBreznem, [kontakt("telefon", { telefon: "777000333" })]),
  [],
);
stejne(
  "od 1. března neověřený telefon je Kontakt",
  texty([sTelefonem], brezen, [kontakt("telefon", { telefon: "777000333" })]),
  [{ id: "telefon", nazev: "Telefon", duvody: ["Kontakt"] }],
);
stejne(
  "kontakt ověřený v aktuálním roce důvod není",
  texty([sTelefonem], brezen, [
    kontakt("telefon", { telefon: "777000333", overeniKontaktu: "2026-01-15" }),
  ]),
  [],
);
stejne(
  "chybějící datum ověření není ověřený kontakt",
  texty([sTelefonem], brezen, [kontakt("telefon", { telefon: "777000333", overeniKontaktu: null })]),
  [{ id: "telefon", nazev: "Telefon", duvody: ["Kontakt"] }],
);
stejne(
  "platný odkaz bez telefonu je Kontakt",
  texty([sTelefonem], brezen, [
    kontakt("telefon", {
      odkazy: [{ generace: "generace-mista", stav: "platny" }],
    }),
  ]),
  [{ id: "telefon", nazev: "Telefon", duvody: ["Kontakt"] }],
);
stejne(
  "ukončená spolupráce bez telefonu a bez platného odkazu důvod není",
  texty([sTelefonem], brezen, [
    kontakt("telefon", {
      telefon: null,
      odkazy: [
        { generace: "generace-mista", stav: "neplatny" },
        { generace: "stara-generace", stav: "platny" },
      ],
    }),
  ]),
  [],
);
stejne(
  "při termínu 1. dubna není 15. březen důvod Kontakt",
  sestavitPozornost(
    [sTelefonem],
    [kontakt("telefon", { telefon: "777000333" })],
    datum(2026, 3, 15),
    { mesic: 4, den: 1 },
  ).map((polozka) => polozka.duvody.map(textDuvoduPozornosti)),
  [],
);
stejne(
  "při termínu 1. dubna je 1. duben důvod Kontakt",
  sestavitPozornost(
    [sTelefonem],
    [kontakt("telefon", { telefon: "777000333" })],
    datum(2026, 4, 1),
    { mesic: 4, den: 1 },
  ).map((polozka) => polozka.duvody.map(textDuvoduPozornosti)),
  [["Kontakt"]],
);

const ctvrtekNezjisteny = tyden(ZAVRENO);
ctvrtekNezjisteny.ctvrtek = NEZJISTENO;
const jenCtvrtek = misto("ctvrtek", "Čtvrtek", {
  bezny: { platnost: { typ: "neomezena" }, tyden: ctvrtekNezjisteny },
});
const streda = datum(2026, 4, 15);
stejne("15. dubna 2026 je středa a provoz je Zavřeno", stavDne(jenCtvrtek, streda), ZAVRENO);
stejne(
  "týdenní pohled Nezjištěno ukáže a dnešní počet ho nebere",
  radkyPohledu(jenCtvrtek, "tyden", streda).some((radek) => radek.includes("Nezjištěno")) &&
    pocetNezjistenoDnes([jenCtvrtek], streda) === 0,
  true,
);

const skryteNezjisteno = misto("skryte-nez", "Skryté nezjištěno", {
  verejne: false,
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden(NEZJISTENO) },
});
stejne(
  "počet Nezjištěno bere jen zveřejněné zastávky",
  pocetNezjistenoDnes([vedome, automaticke, misto("zavrene", "Zavřené"), skryteNezjisteno], DNES),
  2,
);

const duben = misto("duben", "Duben", { bezny: omezena("2026-04-15") });
stejne("15. dubna včetně je Zavřeno", stavDne(duben, datum(2026, 4, 15)), ZAVRENO);
stejne(
  "16. dubna je automaticky Nezjištěno bez zásahu redaktora",
  stavDne(duben, datum(2026, 4, 16)),
  NEZJISTENO,
);
stejne(
  "16. dubna je důvod Platnost",
  texty([duben], datum(2026, 4, 16)),
  [{ id: "duben", nazev: "Duben", duvody: ["Platnost"] }],
);
stejne(
  "konec za 7 dní zní Platnost končí",
  radkyDuvodu(misto("sedm", "Sedm", { bezny: omezena(konecZa7) })),
  ["Platnost končí 8. 4."],
);
stejne(
  "poslední den zní Platnost končí",
  radkyDuvodu(misto("dnes", "Dnes", { bezny: omezena(iso(DNES)) })),
  ["Platnost končí 1. 4."],
);
stejne(
  "den po konci zní Platnost skončila",
  radkyDuvodu(misto("po", "Po", { bezny: omezena("2026-03-31") })),
  ["Platnost skončila 31. 3."],
);
stejne(
  "mezera mezi obdobími zní končí posledním krytým dnem",
  radkyDuvodu(mezera),
  ["Platnost končí 3. 4."],
);
stejne(
  "ještě nezačatá platnost nemá vymyšlené datum konce",
  radkyDuvodu(
    misto("budouci", "Budoucí", {
      bezny: {
        platnost: { typ: "omezena", od: "2026-05-01", do: "2026-05-31" },
        tyden: tyden(ZAVRENO),
      },
    }),
  ),
  ["Platnost není pokrytá"],
);
stejne(
  "kontrola dnes zní od dnešního data",
  radkyDuvodu(
    misto("dnes-kontrola", "Dnes kontrola", {
      kontrola: { posledniOvereni: null, nejblizsiKontrola: iso(DNES), pravidelnost: 14 },
    }),
  ),
  ["Kontrola od 1. 4."],
);
stejne(
  "kontrola po termínu zní od původního data",
  radkyDuvodu(
    misto("po-terminu", "Po termínu", {
      kontrola: { posledniOvereni: "2026-03-01", nejblizsiKontrola: "2026-03-31", pravidelnost: 30 },
    }),
  ),
  ["Kontrola od 31. 3."],
);
stejne(
  "více důvodů má vlastní řádky ve schváleném pořadí",
  radkyDuvodu(vice, DNES, [kontakt("vice", { telefon: "777000222" })]),
  ["Platnost skončila 31. 3.", "Kontrola od 20. 3.", "Ověřit kontakt"],
);

const vstup = [duben];
const pred = JSON.stringify(vstup);
sestavitPozornost(vstup, [], datum(2026, 4, 16));
pocetNezjistenoDnes(vstup, datum(2026, 4, 16));
overit("výpočet vstupní zastávky nemění", JSON.stringify(vstup) === pred);

const root = fileURLToPath(new URL("..", import.meta.url));
const vypocet = readFileSync(join(root, "src/lib/na-kole/pozornost/vypocet.ts"), "utf8");
const vyhodnoceni = readFileSync(join(root, "src/lib/na-kole/vyhodnoceni.ts"), "utf8");
overit(
  "výpočet nezapisuje a neposílá upozornění",
  !vypocet.includes("na-kole/uloziste") &&
    !vypocet.includes("ulozit") &&
    !vypocet.includes("web-push") &&
    !vypocet.includes("casovy-plan") &&
    vyhodnoceni.includes("return { stav: \"nezjisteno\" }"),
);

if (process.exitCode) {
  console.error("Výpočet Pozornosti nesedí.");
  process.exit(process.exitCode);
}
console.log("Všechna ověření výpočtu Pozornosti prošla.");
