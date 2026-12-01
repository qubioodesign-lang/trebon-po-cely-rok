/**
 * Jediný dočasný zdroj veřejné části Na kole.
 * Až přijdou skutečná data, nahradí se tento modul.
 * Hodiny jsou ukázkové, neověřené a nejsou redakční záznam.
 */

import type { BranaDatum } from "@/lib/brana/cas";

export type NaKoleInterval = {
  od: string;
  do: string;
};

export type NaKoleProvozniUdaj =
  | { stav: "otevreno"; intervaly: readonly NaKoleInterval[] }
  | { stav: "od"; od: string }
  | { stav: "zavreno" }
  | { stav: "nezjisteno" };

/** Včetně obou krajů. Pozdější záznam v seznamu má přednost. */
export type NaKoleVyjimka = {
  od: BranaDatum;
  do: BranaDatum;
  udaj: NaKoleProvozniUdaj;
};

export type NaKoleMisto = {
  id: string;
  nazev: string;
  lokalita: string | null;
  /** Pořadí ve výběru. null znamená ostatní místa, řazená A–Z. */
  poradiVyberu: number | null;
  /** Pondělí až neděle. */
  tyden: readonly [
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
    NaKoleProvozniUdaj,
  ];
  vyjimky?: readonly NaKoleVyjimka[];
};

const otevreno = (od: string, doz: string): NaKoleProvozniUdaj => ({
  stav: "otevreno",
  intervaly: [{ od, do: doz }],
});

const vice = (
  ...pary: readonly (readonly [string, string])[]
): NaKoleProvozniUdaj => ({
  stav: "otevreno",
  intervaly: pary.map(([od, doz]) => ({ od, do: doz })),
});

const datum = (rok: number, mesic: number, den: number): BranaDatum => ({
  rok,
  mesic,
  den,
});

const vyjimka = (
  od: BranaDatum,
  konec: BranaDatum,
  udaj: NaKoleProvozniUdaj,
): NaKoleVyjimka => ({ od, do: konec, udaj });

const odHodiny = (od: string): NaKoleProvozniUdaj => ({ stav: "od", od });

const zavreno: NaKoleProvozniUdaj = { stav: "zavreno" };

const nezjisteno: NaKoleProvozniUdaj = { stav: "nezjisteno" };

function celyTyden(udaj: NaKoleProvozniUdaj): NaKoleMisto["tyden"] {
  return [udaj, udaj, udaj, udaj, udaj, udaj, udaj];
}

function vsedniAVikend(
  vsedni: NaKoleProvozniUdaj,
  sobota: NaKoleProvozniUdaj,
  nedele: NaKoleProvozniUdaj,
): NaKoleMisto["tyden"] {
  return [vsedni, vsedni, vsedni, vsedni, vsedni, sobota, nedele];
}

/** Ukázkový řádek Aktualizováno. Není napojený na redakci. */
export const NA_KOLE_UKAZKOVA_AKTUALIZACE = "Aktualizováno dnes v 9:40";

/** Ukázkové počítadlo. Později bude společné s kulturní BRÁNOU. */
export const NA_KOLE_UKAZKOVY_VZTAH = "1\u00a0458";

export const NA_KOLE_UVOD_RADEK = "Zastávky na kole v okolí Třeboně";
export const NA_KOLE_UVOD_DODATEK = "i kousek dál";

/** Ukázkový text prolnutí. Není napojený na galerii ani na navigaci. */
export const NA_KOLE_UKAZKOVE_PROLNUTI = "Náměstí se obléklo do bílé";

export const NA_KOLE_UKAZKOVA_MISTA: readonly NaKoleMisto[] = [
  {
    id: "zlata-stoka",
    nazev: "U Zlaté stoky",
    lokalita: "Stará Hlína",
    poradiVyberu: 1,
    tyden: vsedniAVikend(otevreno("14", "18"), otevreno("10", "18"), zavreno),
  },
  {
    id: "hajenka",
    nazev: "Hájenka nad rybníkem",
    lokalita: null,
    poradiVyberu: 2,
    tyden: [
      nezjisteno,
      odHodiny("11"),
      odHodiny("11"),
      odHodiny("11"),
      odHodiny("11"),
      odHodiny("11"),
      odHodiny("11"),
    ],
  },
  {
    id: "rybarska-basta",
    nazev: "Rybářská bašta na hrázi",
    lokalita: "Rožmberk",
    poradiVyberu: 3,
    tyden: vsedniAVikend(zavreno, otevreno("9", "17"), otevreno("9", "17")),
    vyjimky: [vyjimka(datum(2026, 12, 3), datum(2026, 12, 4), otevreno("10", "16"))],
  },
  {
    id: "cafe-pod-duby",
    nazev: "Café pod duby",
    lokalita: "Třeboň",
    poradiVyberu: 4,
    tyden: celyTyden(otevreno("8", "20")),
    vyjimky: [vyjimka(datum(2026, 12, 2), datum(2026, 12, 2), zavreno)],
  },
  {
    id: "na-konci-aleje",
    nazev: "Na konci aleje",
    lokalita: "Lutová",
    poradiVyberu: 5,
    tyden: vsedniAVikend(otevreno("14", "18"), odHodiny("10"), odHodiny("10")),
  },
  {
    id: "borovansky-mlyn",
    nazev: "Borovanský mlýn",
    lokalita: null,
    poradiVyberu: null,
    tyden: celyTyden(otevreno("10:30", "18")),
  },
  {
    id: "cesta-kolem-sveta",
    nazev: "Cesta kolem Světa",
    lokalita: null,
    poradiVyberu: null,
    tyden: celyTyden(nezjisteno),
    vyjimky: [vyjimka(datum(2026, 12, 31), datum(2027, 1, 2), otevreno("10", "18"))],
  },
  {
    id: "hospoda-v-rakosi",
    nazev: "Hospoda V Rákosí",
    lokalita: "Chlum u Třeboně",
    poradiVyberu: null,
    tyden: [
      zavreno,
      vice(["11", "14"], ["17", "22"]),
      vice(["11", "14"], ["17", "22"]),
      vice(["11", "14"], ["17", "22"]),
      vice(["11", "14"], ["17", "22"]),
      otevreno("11", "23"),
      otevreno("11", "21"),
    ],
  },
  {
    id: "kaple-u-lavky",
    nazev: "Kaple u lávky",
    lokalita: null,
    poradiVyberu: null,
    tyden: celyTyden(zavreno),
    vyjimky: [vyjimka(datum(2026, 12, 5), datum(2026, 12, 5), otevreno("14", "17"))],
  },
  {
    id: "lovecka-chata",
    nazev: "Lovecká chata u signálky",
    lokalita: null,
    poradiVyberu: null,
    tyden: celyTyden(odHodiny("8")),
  },
  {
    id: "obcerstveni-pod-duby",
    nazev: "Občerstvení pod starými duby",
    lokalita: null,
    poradiVyberu: null,
    tyden: vsedniAVikend(otevreno("14", "18"), otevreno("12", "18"), zavreno),
  },
  {
    id: "pristaviste",
    nazev: "Přístaviště u výtoku",
    lokalita: "Nová řeka",
    poradiVyberu: null,
    tyden: vsedniAVikend(otevreno("9:30", "12"), otevreno("9", "15"), nezjisteno),
  },
  {
    id: "sadky",
    nazev: "Sádky za vsí",
    lokalita: null,
    poradiVyberu: null,
    tyden: vsedniAVikend(otevreno("8", "15"), otevreno("8", "15"), zavreno),
  },
  {
    id: "u-krizku",
    nazev: "U křížku",
    lokalita: null,
    poradiVyberu: null,
    tyden: [
      otevreno("8", "9"),
      otevreno("9", "10"),
      otevreno("10", "11"),
      otevreno("11", "12"),
      otevreno("12", "13"),
      otevreno("13", "14"),
      otevreno("14", "15"),
    ],
  },
  {
    id: "vytopna",
    nazev: "Výtopna u trati",
    lokalita: "Majdalena",
    poradiVyberu: null,
    tyden: vsedniAVikend(otevreno("13", "19"), otevreno("10", "18"), otevreno("10", "16")),
  },
];
