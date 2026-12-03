import type { NaKoleDokument, NaKoleValidacniChyba } from "@/lib/na-kole/model";

/**
 * Čtyři výsledky čtení. Jen prokazatelná neexistence smí vést k prvnímu založení.
 * Chyba, neplatný obsah ani výpadek úložiště nejsou prázdný dokument.
 */
export type NacteniNaKoleDokumentu =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: NaKoleDokument; etag: string }
  | { stav: "neplatny"; etag: string | null }
  | { stav: "nedostupne" };

/** Historie po potvrzeném zápisu místa. Neúspěch historii nezakládá ani nevrací zápis místa. */
export type VysledekNaKoleHistorie = "zapsana" | "bezeZmeny" | "selhala";

export const NA_KOLE_HLASKY = {
  ulozeno: "Uloženo.",
  neplatne: "Údaje nejsou platné. Nic nebylo uloženo.",
  konflikt: "Změnu mezitím upravil jiný zápis. Nic nebylo přepsáno.",
  vycerpano: "Souběžné zápisy se nepodařilo sloučit. Nic nebylo přepsáno.",
  nedostupne: "Úložiště je nedostupné. Nic nebylo uloženo.",
  nepotvrzeno: "Výsledek zápisu se nepodařilo potvrdit. Rozpracované údaje zůstávají.",
  neplatnyDokument: "Uložený dokument je neplatný. Nebyl přepsán.",
} as const;

/**
 * Výsledek operace pro budoucí administraci.
 * Při neúspěchu se nevrací náhradní dokument, takže rozpracované údaje zůstanou ve formuláři.
 */
export type VysledekNaKoleZapisu =
  | {
      stav: "ulozeno";
      dokument: NaKoleDokument;
      etag: string | null;
      hlaska: typeof NA_KOLE_HLASKY.ulozeno;
      historie: VysledekNaKoleHistorie;
    }
  | {
      stav: "neplatne";
      chyby: readonly NaKoleValidacniChyba[];
      hlaska: typeof NA_KOLE_HLASKY.neplatne;
    }
  | {
      stav: "konflikt";
      duvod: "udaj" | "vycerpano";
      hlaska: string;
    }
  | { stav: "nedostupne"; hlaska: typeof NA_KOLE_HLASKY.nedostupne }
  | { stav: "nepotvrzeno"; hlaska: typeof NA_KOLE_HLASKY.nepotvrzeno }
  | { stav: "neplatnyDokument"; hlaska: typeof NA_KOLE_HLASKY.neplatnyDokument };
