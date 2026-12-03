/**
 * Ověření datového modelu NA KOLE na fiktivních datech.
 * Spuštění: npm run test:na-kole-model
 * Do úložiště nezapisuje a síť nevolá.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NA_KOLE_DNY,
  NA_KOLE_PORADI_PREDNOSTI,
  validovatNaKoleDokument,
  verejnyPohledNaKole,
  type NaKoleDen,
  type NaKoleDokument,
} from "../src/lib/na-kole/model";
import { serializovatZalohu, validovatSouborZalohy } from "../src/lib/na-kole/zaloha/obalka";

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

function projde(nazev: string, data: unknown): NaKoleDokument | null {
  const vysledek = validovatNaKoleDokument(data);
  if (vysledek.ok) {
    console.log(`OK  ${nazev}`);
    return vysledek.dokument;
  }
  chyby += 1;
  console.error(`CHYBA ${nazev}`);
  for (const chyba of vysledek.chyby) {
    console.error(`  ${chyba.cesta}: ${chyba.zprava}`);
  }
  return null;
}

function spadne(nazev: string, data: unknown, cesta: string, zprava: string): void {
  const vysledek = validovatNaKoleDokument(data);
  const nalezeno =
    !vysledek.ok &&
    vysledek.chyby.some((chyba) => chyba.cesta.includes(cesta) && chyba.zprava.includes(zprava));
  if (nalezeno) {
    console.log(`OK  ${nazev}`);
    return;
  }
  chyby += 1;
  console.error(`CHYBA ${nazev}`);
  if (vysledek.ok) {
    console.error("  neočekávaně prošlo");
    return;
  }
  for (const chyba of vysledek.chyby) {
    console.error(`  ${chyba.cesta}: ${chyba.zprava}`);
  }
}

const zavreno = { stav: "zavreno" };
const nezjisteno = { stav: "nezjisteno" };

function otevreno(od: string, konec: string) {
  return { stav: "otevreno", intervaly: [{ od, do: konec }] };
}

function tyden(stav: unknown): Record<string, unknown> {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, stav]));
}

function tydenDnu(
  dny: Partial<Record<NaKoleDen, unknown>>,
  vychozi: unknown,
): Record<string, unknown> {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, dny[den] ?? vychozi]));
}

function misto(id: string, uprava: Record<string, unknown> = {}) {
  return {
    id,
    nazev: "Fiktivní zastávka",
    mistopis: "Fiktivní hráz",
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 1,
    zdroje: [{ id: "web", nazev: "Fiktivní web", odkaz: null, poznamka: null }],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden(nezjisteno) },
    sezony: [],
    vyjimky: [],
    ...uprava,
  };
}

function dokument(mista: unknown[]) {
  return { verze: 1, mista };
}

function sezona(id: string, od: string, konec: string, stav: unknown) {
  return { id, od, do: konec, tyden: tyden(stav) };
}

function vyjimka(id: string, od: string, konec: string, udaj: unknown) {
  return { id, od, do: konec, udaj };
}

function klice(hodnota: unknown, nalezene: Set<string>): void {
  if (Array.isArray(hodnota)) {
    hodnota.forEach((polozka) => klice(polozka, nalezene));
    return;
  }
  if (hodnota && typeof hodnota === "object") {
    for (const [klic, dalsi] of Object.entries(hodnota)) {
      nalezene.add(klic);
      klice(dalsi, nalezene);
    }
  }
}

stejne("pořadí přednosti", [...NA_KOLE_PORADI_PREDNOSTI], [
  "vyjimka",
  "sezona",
  "bezny",
  "nezjisteno",
]);

const celyRok = projde(
  "celoroční pravidelný provoz",
  dokument([
    misto("fiktivni-cely-rok", {
      nazev: "  Fiktivní celoroční  ",
      odkazMapy: "https://mapy.com/s/fiktivnirok",
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("10:00", "18:00")),
      },
    }),
  ]),
);
stejne("název se ořeže", celyRok?.mista[0].nazev, "Fiktivní celoroční");

projde(
  "sezonní provoz",
  dokument([
    misto("fiktivni-sezona", {
      kategorieNarocnosti: 2,
      bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
      sezony: [sezona("leto-2026", "2026-04-01", "2026-10-31", otevreno("10:00", "18:00"))],
    }),
  ]),
);

projde(
  "budoucí sezona",
  dokument([
    misto("fiktivni-budouci", {
      sezony: [sezona("leto-2027", "2027-04-01", "2027-10-31", otevreno("11:00", "19:00"))],
    }),
  ]),
);

projde(
  "sousedící sezony",
  dokument([
    misto("fiktivni-sousedni-sezony", {
      sezony: [
        sezona("jaro", "2026-04-01", "2026-06-30", otevreno("10:00", "16:00")),
        sezona("leto", "2026-07-01", "2026-08-31", otevreno("09:00", "20:00")),
      ],
    }),
  ]),
);

projde(
  "víkendový provoz",
  dokument([
    misto("fiktivni-vikend", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            sobota: otevreno("10:00", "18:00"),
            nedele: otevreno("10:00", "16:00"),
          },
          zavreno,
        ),
      },
    }),
  ]),
);

projde(
  "otevřeno bez známého času zavření",
  dokument([
    misto("fiktivni-od", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu({ sobota: { stav: "od", od: "11:00" } }, nezjisteno),
      },
    }),
  ]),
);

const viceIntervalu = projde(
  "více intervalů v jednom dni",
  dokument([
    misto("fiktivni-intervaly", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            utery: {
              stav: "otevreno",
              intervaly: [
                { od: "17:00", do: "22:00" },
                { od: "11:00", do: "14:00" },
              ],
            },
          },
          zavreno,
        ),
      },
    }),
  ]),
);
stejne("intervaly se seřadí", viceIntervalu?.mista[0].bezny.tyden.utery, {
  stav: "otevreno",
  intervaly: [
    { od: "11:00", do: "14:00" },
    { od: "17:00", do: "22:00" },
  ],
});

projde(
  "navazující intervaly",
  dokument([
    misto("fiktivni-navazujici", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden({
          stav: "otevreno",
          intervaly: [
            { od: "10:00", do: "12:00" },
            { od: "12:00", do: "14:00" },
          ],
        }),
      },
    }),
  ]),
);

projde(
  "mimořádné otevření",
  dokument([
    misto("fiktivni-otevreni", {
      bezny: { platnost: { typ: "neomezena" }, tyden: tyden(zavreno) },
      sezony: [sezona("zima", "2026-11-01", "2027-03-31", zavreno)],
      vyjimky: [vyjimka("svatek", "2026-12-24", "2026-12-24", otevreno("14:00", "17:00"))],
    }),
  ]),
);

projde(
  "mimořádné zavření",
  dokument([
    misto("fiktivni-zavreni", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("09:00", "17:00")),
      },
      vyjimky: [vyjimka("pauza", "2026-12-02", "2026-12-02", zavreno)],
    }),
  ]),
);

projde(
  "změna otevírací doby",
  dokument([
    misto("fiktivni-zmena", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("10:00", "18:00")),
      },
      vyjimky: [vyjimka("jinak", "2026-07-01", "2026-07-01", otevreno("12:00", "14:00"))],
    }),
  ]),
);

projde(
  "nezjištěný provoz ve výjimce",
  dokument([
    misto("fiktivni-nevim", {
      vyjimky: [vyjimka("nevim", "2026-08-01", "2026-08-03", nezjisteno)],
    }),
  ]),
);

projde(
  "vícedenní výjimka",
  dokument([
    misto("fiktivni-rozsah", {
      vyjimky: [vyjimka("svatky", "2026-12-24", "2026-12-26", { stav: "od", od: "12:00" })],
    }),
  ]),
);

projde(
  "sousedící výjimky",
  dokument([
    misto("fiktivni-sousedni-vyjimky", {
      vyjimky: [
        vyjimka("prvni", "2026-12-01", "2026-12-02", zavreno),
        vyjimka("druha", "2026-12-03", "2026-12-04", otevreno("10:00", "12:00")),
      ],
    }),
  ]),
);

spadne(
  "překrývající se sezony",
  dokument([
    misto("fiktivni-prekryv", {
      sezony: [
        sezona("a", "2026-06-01", "2026-08-31", otevreno("10:00", "18:00")),
        sezona("b", "2026-08-01", "2026-09-30", otevreno("10:00", "18:00")),
      ],
    }),
  ]),
  "sezony",
  "Sezony se překrývají",
);

spadne(
  "rozporné výjimky",
  dokument([
    misto("fiktivni-rozpor", {
      vyjimky: [
        vyjimka("otevrit", "2026-12-05", "2026-12-05", otevreno("10:00", "12:00")),
        vyjimka("zavrit", "2026-12-05", "2026-12-07", zavreno),
      ],
    }),
  ]),
  "vyjimky",
  "Výjimky se překrývají",
);

spadne(
  "stejné překrytí výjimek",
  dokument([
    misto("fiktivni-stejne-vyjimky", {
      vyjimky: [
        vyjimka("prvni", "2026-12-05", "2026-12-05", zavreno),
        vyjimka("druha", "2026-12-05", "2026-12-05", zavreno),
      ],
    }),
  ]),
  "vyjimky",
  "Výjimky se překrývají",
);

spadne(
  "neplatné datum",
  dokument([
    misto("fiktivni-datum", {
      sezony: [sezona("spatne", "2026-02-31", "2026-03-01", otevreno("10:00", "12:00"))],
    }),
  ]),
  "od",
  "Datum není platné",
);

projde(
  "interval 11:00–02:00",
  dokument([
    misto("fiktivni-pulnoc", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("11:00", "02:00")),
      },
    }),
  ]),
);

projde(
  "interval 18:00–00:00",
  dokument([
    misto("fiktivni-pulnoc-nula", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("18:00", "00:00"),
            pondeli: otevreno("00:00", "06:00"),
          },
          otevreno("18:00", "00:00"),
        ),
      },
    }),
  ]),
);

projde(
  "běžný interval 10:00–18:00",
  dokument([
    misto("fiktivni-denni", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("10:00", "18:00")),
      },
    }),
  ]),
);

projde(
  "více intervalů s přesahem přes půlnoc",
  dokument([
    misto("fiktivni-pulnoc-vice", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            patek: {
              stav: "otevreno",
              intervaly: [
                { od: "11:00", do: "14:00" },
                { od: "22:00", do: "02:00" },
              ],
            },
            sobota: otevreno("10:00", "16:00"),
          },
          nezjisteno,
        ),
      },
    }),
  ]),
);

projde(
  "přes půlnoc navazuje na další den",
  dokument([
    misto("fiktivni-navazeni-dnu", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("22:00", "02:00"),
            pondeli: otevreno("02:00", "08:00"),
          },
          nezjisteno,
        ),
      },
    }),
  ]),
);

projde(
  "přes půlnoc a nezjištěné pondělí",
  dokument([
    misto("fiktivni-pulnoc-nezjisteno", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu({ nedele: otevreno("22:00", "02:00") }, nezjisteno),
      },
    }),
  ]),
);

projde(
  "konec sezony přes půlnoc do nezjištěného dne",
  dokument([
    misto("fiktivni-sezona-presah", {
      sezony: [
        {
          id: "podzim",
          od: "2026-10-01",
          do: "2026-10-31",
          tyden: tydenDnu({ sobota: otevreno("22:00", "02:00") }, nezjisteno),
        },
      ],
    }),
  ]),
);

spadne(
  "překryv intervalů přes půlnoc",
  dokument([
    misto("fiktivni-pulnoc-prekryv", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            patek: {
              stav: "otevreno",
              intervaly: [
                { od: "22:00", do: "03:00" },
                { od: "23:00", do: "01:00" },
              ],
            },
          },
          nezjisteno,
        ),
      },
    }),
  ]),
  "intervaly",
  "Intervaly se překrývají",
);

const sobotaDoNedeli = projde(
  "sobota 11:00–02:00 a neděle zavřeno",
  dokument([
    misto("fiktivni-sobota-nedele", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            sobota: otevreno("11:00", "02:00"),
            nedele: zavreno,
          },
          nezjisteno,
        ),
      },
    }),
  ]),
);
stejne(
  "sobotní interval zůstává u soboty",
  sobotaDoNedeli?.mista[0].bezny.tyden.sobota,
  otevreno("11:00", "02:00"),
);
stejne("neděle zůstává zavřená", sobotaDoNedeli?.mista[0].bezny.tyden.nedele, {
  stav: "zavreno",
});

projde(
  "přesah z neděle do zavřeného pondělí",
  dokument([
    misto("fiktivni-nedele-zavrene-pondeli", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("11:00", "02:00"),
            pondeli: zavreno,
          },
          nezjisteno,
        ),
      },
    }),
  ]),
);

projde(
  "konec sezony přes půlnoc do zavřeného dne",
  dokument([
    misto("fiktivni-sezona-zavreno", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu({ nedele: zavreno }, nezjisteno),
      },
      sezony: [
        {
          id: "podzim",
          od: "2026-10-01",
          do: "2026-10-31",
          tyden: tydenDnu({ sobota: otevreno("22:00", "02:00") }, nezjisteno),
        },
      ],
    }),
  ]),
);

projde(
  "výjimka zavře den zasažený přes půlnoc",
  dokument([
    misto("fiktivni-vyjimka-pulnoc", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("22:00", "02:00"),
            pondeli: otevreno("10:00", "18:00"),
          },
          nezjisteno,
        ),
      },
      vyjimky: [vyjimka("zavrene-pondeli", "2026-11-30", "2026-11-30", zavreno)],
    }),
  ]),
);

projde(
  "konec běžné platnosti přes půlnoc",
  dokument([
    misto("fiktivni-bezny-konec", {
      bezny: {
        platnost: { typ: "omezena", od: "2026-10-01", do: "2026-10-31" },
        tyden: tydenDnu({ sobota: otevreno("11:00", "02:00") }, zavreno),
      },
    }),
  ]),
);

spadne(
  "přechod z neděle na pondělí",
  dokument([
    misto("fiktivni-nedele-pondeli", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("22:00", "02:00"),
            pondeli: otevreno("01:00", "08:00"),
          },
          nezjisteno,
        ),
      },
    }),
  ]),
  "nedele",
  "přes půlnoc",
);

spadne(
  "konec sezony přes půlnoc do překrytého provozu",
  dokument([
    misto("fiktivni-sezona-prekryv", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu({ nedele: otevreno("01:00", "10:00") }, nezjisteno),
      },
      sezony: [
        {
          id: "podzim",
          od: "2026-10-01",
          do: "2026-10-31",
          tyden: tydenDnu({ sobota: otevreno("22:00", "02:00") }, nezjisteno),
        },
      ],
    }),
  ]),
  "sobota",
  "2026-11-01",
);

spadne(
  "výjimka s překrytým intervalem",
  dokument([
    misto("fiktivni-vyjimka-prekryv", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          {
            nedele: otevreno("22:00", "02:00"),
            pondeli: otevreno("10:00", "18:00"),
          },
          nezjisteno,
        ),
      },
      vyjimky: [vyjimka("ranni", "2026-11-30", "2026-11-30", otevreno("01:00", "04:00"))],
    }),
  ]),
  "nedele",
  "2026-11-30",
);

spadne(
  "shodný čas začátku a konce",
  dokument([
    misto("fiktivni-stejny-cas", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("11:00", "11:00")),
      },
    }),
  ]),
  "intervaly",
  "Celých 24 hodin to neznamená",
);

spadne(
  "půlnoc až půlnoc není 24 hodin",
  dokument([
    misto("fiktivni-cela-pulnoc", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("00:00", "00:00")),
      },
    }),
  ]),
  "intervaly",
  "Celých 24 hodin to neznamená",
);

spadne(
  "překryté intervaly",
  dokument([
    misto("fiktivni-cas-prekryv", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden({
          stav: "otevreno",
          intervaly: [
            { od: "10:00", do: "14:00" },
            { od: "13:00", do: "15:00" },
          ],
        }),
      },
    }),
  ]),
  "intervaly",
  "Intervaly se překrývají",
);

spadne(
  "duplicitní identifikátor",
  dokument([misto("fiktivni-stejne"), misto("fiktivni-stejne")]),
  "mista",
  "fiktivni-stejne",
);

const bezMistopisu = projde(
  "místo bez místopisu",
  dokument([misto("fiktivni-bez-mista", { mistopis: null })]),
);
stejne("místopis zůstává prázdný", bezMistopisu?.mista[0].mistopis, null);

spadne(
  "prázdný místopis",
  dokument([misto("fiktivni-prazdny-mistopis", { mistopis: "   " })]),
  "mistopis",
  "prázdný",
);

const bezZdroje = projde(
  "místo bez informačního zdroje",
  dokument([misto("fiktivni-bez-zdroje", { zdroje: [] })]),
);
stejne("zdroje mohou být prázdné", bezZdroje?.mista[0].zdroje, []);

const skryte = projde(
  "skryté místo",
  dokument([
    misto("fiktivni-skryte", {
      verejne: false,
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("10:00", "12:00")),
      },
    }),
  ]),
);
stejne("skrytí nemění stav otevřeno", skryte?.mista[0].bezny.tyden.pondeli.stav, "otevreno");
stejne(
  "skryté místo není ve veřejném pohledu",
  skryte ? verejnyPohledNaKole(skryte).mista.length : null,
  0,
);

const vyber = projde(
  "zařazení do Výběru",
  dokument([
    misto("fiktivni-mimo", { vyber: { zarazeno: false } }),
    misto("fiktivni-druhy", {
      nazev: "Fiktivní druhá",
      vyber: { zarazeno: true, poradi: 2 },
    }),
    misto("fiktivni-prvni", {
      nazev: "Fiktivní první",
      vyber: { zarazeno: true, poradi: 1 },
    }),
  ]),
);
stejne(
  "odebrání z Výběru místo nesmaže",
  vyber?.mista.map((polozka) => polozka.id),
  ["fiktivni-mimo", "fiktivni-druhy", "fiktivni-prvni"],
);

spadne(
  "duplicitní pořadí ve Výběru",
  dokument([
    misto("fiktivni-a", { vyber: { zarazeno: true, poradi: 1 } }),
    misto("fiktivni-b", { vyber: { zarazeno: true, poradi: 1 } }),
  ]),
  "poradi",
  "Pořadí 1",
);

const omezena = projde(
  "platnost a termín kontroly jsou nezávislé",
  dokument([
    misto("fiktivni-platnost", {
      kontrola: {
        posledniOvereni: "2026-05-01",
        nejblizsiKontrola: "2026-05-08",
        pravidelnost: 7,
      },
      bezny: {
        platnost: { typ: "omezena", od: "2026-06-01", do: "2026-08-31" },
        tyden: tyden(otevreno("10:00", "16:00")),
      },
    }),
  ]),
);
stejne("kontrola zůstává květen", omezena?.mista[0].kontrola.nejblizsiKontrola, "2026-05-08");
stejne("platnost zůstává léto", omezena?.mista[0].bezny.platnost, {
  typ: "omezena",
  od: "2026-06-01",
  do: "2026-08-31",
});

const staraKontrola = projde(
  "uplynulá kontrola neruší platný provoz",
  dokument([
    misto("fiktivni-stara-kontrola", {
      kontrola: {
        posledniOvereni: "2024-01-01",
        nejblizsiKontrola: "2024-01-08",
        pravidelnost: 14,
      },
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("08:00", "12:00")),
      },
    }),
  ]),
);
stejne(
  "hodiny po staré kontrole zůstávají",
  staraKontrola?.mista[0].bezny.tyden.pondeli,
  otevreno("08:00", "12:00"),
);

for (const pravidelnost of [7, 14, 30, 90, "individualni"] as const) {
  projde(
    `pravidelnost ${pravidelnost}`,
    dokument([
      misto(`fiktivni-kontrola-${pravidelnost}`, {
        kontrola: {
          posledniOvereni: null,
          nejblizsiKontrola: "2026-09-01",
          pravidelnost,
        },
      }),
    ]),
  );
}

spadne(
  "neznámá pravidelnost",
  dokument([
    misto("fiktivni-kontrola-10", {
      kontrola: {
        posledniOvereni: null,
        nejblizsiKontrola: null,
        pravidelnost: 10,
      },
    }),
  ]),
  "pravidelnost",
  "7, 14, 30, 90",
);

const stavy = projde(
  "zavřeno a nezjištěno zůstávají odlišné",
  dokument([
    misto("fiktivni-stavy", {
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tydenDnu(
          { pondeli: zavreno, utery: nezjisteno },
          otevreno("10:00", "12:00"),
        ),
      },
    }),
  ]),
);
stejne("pondělí je zavřeno", stavy?.mista[0].bezny.tyden.pondeli, { stav: "zavreno" });
stejne("úterý je nezjištěno", stavy?.mista[0].bezny.tyden.utery, { stav: "nezjisteno" });

const tajny = projde(
  "oddělení interních údajů",
  dokument([
    misto("fiktivni-verejne", {
      interniLokalita: "TAJNA-LUTOVA",
      poznamka: "TAJNA-FIKTIVNI-POZNAMKA",
      kategorieNarocnosti: 3,
      zdroje: [
        {
          id: "tajny",
          nazev: "Tajný zdroj",
          odkaz: "https://example.com/tajny-fiktivni-zdroj",
          poznamka: "jen redakce",
        },
      ],
      kontrola: {
        posledniOvereni: "2026-01-01",
        nejblizsiKontrola: "2026-01-31",
        pravidelnost: 30,
      },
      odkazMapy: "https://www.mapy.com/s/fiktivni",
      bezny: {
        platnost: { typ: "neomezena" },
        tyden: tyden(otevreno("10:00", "12:00")),
      },
    }),
    misto("fiktivni-skryte-2", {
      verejne: false,
      poznamka: "SKRYTA-FIKTIVNI-POZNAMKA",
    }),
  ]),
);

if (tajny) {
  const pohled = verejnyPohledNaKole(tajny);
  const json = JSON.stringify(pohled);
  const nalezene = new Set<string>();
  klice(pohled, nalezene);
  stejne(
    "veřejně je jen viditelné místo",
    pohled.mista.map((polozka) => polozka.id),
    ["fiktivni-verejne"],
  );
  for (const klic of [
    "poznamka",
    "zdroje",
    "kontrola",
    "kategorieNarocnosti",
    "verejne",
    "interniLokalita",
    "posledniOvereni",
    "pravidelnost",
  ]) {
    stejne(`veřejný pohled nemá ${klic}`, nalezene.has(klic), false);
  }
  stejne("poznámka se do veřejného JSON nedostane", json.includes("TAJNA-FIKTIVNI-POZNAMKA"), false);
  stejne("interní lokalita se do veřejného JSON nedostane", json.includes("TAJNA-LUTOVA"), false);
  stejne("zdroj se do veřejného JSON nedostane", json.includes("tajny-fiktivni-zdroj"), false);
  stejne("odkaz na mapu veřejně zůstává", pohled.mista[0].odkazMapy, "https://www.mapy.com/s/fiktivni");
  const kopie = pohled.mista[0].bezny.tyden.pondeli;
  if (kopie.stav === "otevreno") kopie.intervaly[0].od = "00:00";
  stejne(
    "veřejná kopie nemění dokument",
    tajny.mista[0].bezny.tyden.pondeli,
    otevreno("10:00", "12:00"),
  );
} else {
  chyby += 1;
  console.error("CHYBA veřejný pohled se neověřil");
}

spadne(
  "cizí odkaz místo Mapy.com",
  dokument([misto("fiktivni-mapa", { odkazMapy: "https://example.com/mapa" })]),
  "odkazMapy",
  "mapy.com",
);

spadne(
  "neznámá náročnost",
  dokument([misto("fiktivni-narocnost", { kategorieNarocnosti: 4 })]),
  "kategorieNarocnosti",
  "1, 2, nebo 3",
);

const sLokalitou = projde(
  "interní lokalita se ořeže",
  dokument([misto("fiktivni-lokalita", { nazev: "Kovárna", interniLokalita: "  Lutová  ", mistopis: null })]),
);
stejne("interní lokalita je Lutová", sLokalitou?.mista[0].interniLokalita, "Lutová");

const stareMisto = misto("fiktivni-stara-lokalita");
const staryDokument = projde("starý dokument bez interní lokality", dokument([stareMisto]));
stejne("chybějící interní lokalita je prázdná", staryDokument?.mista[0].interniLokalita, null);

const staraZaloha = validovatSouborZalohy(
  JSON.stringify({
    verzeZalohy: 1,
    vytvoreno: "2026-12-01T08:00:00.000Z",
    dokument: dokument([stareMisto]),
  }),
);
stejne(
  "stará záloha bez interní lokality projde",
  staraZaloha.ok ? staraZaloha.zaloha.dokument.mista[0].interniLokalita : "neplatna",
  null,
);

if (sLokalitou) {
  const vracena = validovatSouborZalohy(
    serializovatZalohu({
      verzeZalohy: 1,
      vytvoreno: "2026-12-01T08:00:00.000Z",
      dokument: sLokalitou,
    }),
  );
  stejne(
    "záloha interní lokalitu vrátí",
    vracena.ok ? vracena.zaloha.dokument.mista[0].interniLokalita : "neplatna",
    "Lutová",
  );
} else {
  chyby += 1;
  console.error("CHYBA záloha lokality se neověřila");
}

const slozkaModelu = fileURLToPath(new URL("../src/lib/na-kole/model/", import.meta.url));
const textModelu = readdirSync(slozkaModelu)
  .filter((nazev) => nazev.endsWith(".ts"))
  .map((nazev) => readFileSync(join(slozkaModelu, nazev), "utf8"))
  .join("\n");
stejne(
  "model nesahá na Blob",
  textModelu.includes("@vercel/blob") || textModelu.includes("BLOB_"),
  false,
);

if (chyby > 0) {
  console.error(`\n${chyby} chyb`);
  process.exit(1);
}

console.log("\nVšechna ověření datového modelu prošla.");
