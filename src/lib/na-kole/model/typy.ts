/**
 * Redakční dokument NA KOLE, verze 1.
 * Ukázková veřejná data v ukazkova-data.ts jsou jiný, dočasný tvar.
 * Tento modul je neukládá a nevyhodnocuje provoz na konkrétní datum.
 *
 * Budoucí vyhodnocení má jít v pořadí NA_KOLE_PORADI_PREDNOSTI.
 * Po skončení výjimky se bere platná sezona, jinak platný běžný provoz.
 * Když neplatí nic z toho, výsledek je nezjištěno.
 * Konec platnosti není zavření a uplynutí kontroly platný údaj neruší.
 *
 * Interval s koncem nižším než začátek pokračuje do následujícího dne
 * a patří ke dni, kdy začal. Konec 00:00 je půlnoc. Stejný začátek a konec
 * neznamená 24 hodin. Zavřeno znamená, že v daném dni nezačíná nový provoz,
 * a platný přesah z předchozího dne neruší. Skutečný překryv intervalů
 * je neplatný. Nezjištěný následující den přesah také neruší.
 */

export const NA_KOLE_VERZE_DOKUMENTU = 1;

export const NA_KOLE_DNY = [
  "pondeli",
  "utery",
  "streda",
  "ctvrtek",
  "patek",
  "sobota",
  "nedele",
] as const;

export type NaKoleDen = (typeof NA_KOLE_DNY)[number];

/** Pořadí pro pozdější vyhodnocení. Samotný výpočet tato verze nedělá. */
export const NA_KOLE_PORADI_PREDNOSTI = [
  "vyjimka",
  "sezona",
  "bezny",
  "nezjisteno",
] as const;

export const NA_KOLE_INTERVALY_KONTROLY = [7, 14, 30, 90] as const;

export type NaKolePravidelnostKontroly =
  | (typeof NA_KOLE_INTERVALY_KONTROLY)[number]
  | "individualni";

export const NA_KOLE_MEZE = {
  mist: 500,
  nazev: 160,
  mistopis: 200,
  interniLokalita: 200,
  poznamka: 4000,
  zdroju: 20,
  nazevZdroje: 160,
  poznamkaZdroje: 1000,
  sezon: 24,
  vyjimek: 100,
  intervalu: 8,
  id: 80,
  odkaz: 500,
} as const;

/** Kanonický čas je HH:MM. Konec nižší než začátek patří do následujícího dne. */
export type NaKoleInterval = {
  od: string;
  do: string;
};

export type NaKoleStavDne =
  | { stav: "otevreno"; intervaly: readonly NaKoleInterval[] }
  | { stav: "od"; od: string }
  | { stav: "zavreno" }
  | { stav: "nezjisteno" };

export type NaKoleTyden = Record<NaKoleDen, NaKoleStavDne>;

export type NaKolePlatnostBezneho =
  | { typ: "neomezena" }
  | { typ: "omezena"; od: string; do: string };

export type NaKoleBeznyProvoz = {
  platnost: NaKolePlatnostBezneho;
  tyden: NaKoleTyden;
};

export type NaKoleSezona = {
  id: string;
  od: string;
  do: string;
  tyden: NaKoleTyden;
};

export type NaKoleVyjimka = {
  id: string;
  od: string;
  do: string;
  udaj: NaKoleStavDne;
};

export type NaKoleZdroj = {
  id: string;
  nazev: string;
  odkaz: string | null;
  poznamka: string | null;
};

/** Plán kontroly. Není to platnost otevírací doby. */
export type NaKoleKontrola = {
  posledniOvereni: string | null;
  nejblizsiKontrola: string | null;
  pravidelnost: NaKolePravidelnostKontroly;
};

export type NaKoleVyber =
  | { zarazeno: false }
  | { zarazeno: true; poradi: number };

export type NaKoleMisto = {
  id: string;
  nazev: string;
  /** Ruční oblast pro redakci. Veřejný text ji neukazuje a do prohlížeče se neposílá. */
  interniLokalita: string | null;
  mistopis: string | null;
  odkazMapy: string | null;
  verejne: boolean;
  vyber: NaKoleVyber;
  /** 1 spolehlivý zdroj, 2 nepravidelný zdroj, 3 vlastní zjišťování. */
  kategorieNarocnosti: 1 | 2 | 3;
  zdroje: readonly NaKoleZdroj[];
  poznamka: string | null;
  kontrola: NaKoleKontrola;
  bezny: NaKoleBeznyProvoz;
  sezony: readonly NaKoleSezona[];
  vyjimky: readonly NaKoleVyjimka[];
};

export type NaKoleDokument = {
  verze: typeof NA_KOLE_VERZE_DOKUMENTU;
  mista: readonly NaKoleMisto[];
};
