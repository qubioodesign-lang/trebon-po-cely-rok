/**
 * Soukromé nastavení upozornění NA KOLE.
 * Není to dokument míst, spolupráce, historie ani kulturní BRÁNY.
 */

export const UPOZORNENI_VERZE = 1;

export const UPOZORNENI_CESTA = "na-kole/upozorneni.json";

export type TerminKontaktuNastaveni = {
  mesic: number;
  den: number;
};

export type StavSouhrnu = "rezervovano" | "odeslano";

/** Evidence jednoho souhrnného slotu. Starší slot další termín neblokuje. */
export type PosledniSouhrn = {
  slot: string;
  stav: StavSouhrnu;
};

export type UpozorneniDokument = {
  verze: typeof UPOZORNENI_VERZE;
  terminKontaktu: TerminKontaktuNastaveni;
  posledniSouhrn?: PosledniSouhrn;
};

export const MESICE_KONTAKTU = [
  { mesic: 1, nazev: "leden" },
  { mesic: 2, nazev: "únor" },
  { mesic: 3, nazev: "březen" },
  { mesic: 4, nazev: "duben" },
  { mesic: 5, nazev: "květen" },
  { mesic: 6, nazev: "červen" },
  { mesic: 7, nazev: "červenec" },
  { mesic: 8, nazev: "srpen" },
  { mesic: 9, nazev: "září" },
  { mesic: 10, nazev: "říjen" },
  { mesic: 11, nazev: "listopad" },
  { mesic: 12, nazev: "prosinec" },
] as const;

export const HLASKA_TERMIN_NEPLATNY = "Den a měsíc nejsou platné datum. Nic nebylo uloženo.";
export const HLASKA_TERMIN_KONFLIKT = "Změnu mezitím upravil jiný zápis. Nic nebylo přepsáno.";
export const HLASKA_TERMIN_NEDOSTUPNE = "Úložiště je nedostupné. Nic nebylo uloženo.";
export const HLASKA_TERMIN_POSKOZENY = "Nastavení kontroly kontaktů je poškozené. Nebylo přepsáno.";
export const HLASKA_TERMIN_NEPOTVRZENO = "Výsledek zápisu se nepodařilo potvrdit. Nic dalšího se nezapisovalo.";
export const HLASKA_TERMIN_NENACTENO = "Nastavení kontroly kontaktů se nepodařilo načíst. Seznam se nezobrazil.";
