import {
  prazdnyArchivHistorie,
  rozhodnoutPripojeniHistorie,
  rozhodnoutVyprazdneniHistorie,
  type CteniNaKoleHistorie,
  type DuvodOdmitnutiVyprazdneni,
  type NaKoleArchivHistorie,
  type NaKoleZaznamHistorie,
} from "./archiv";

/** Stejný strop jako zápis místa. Další pokus už se nekoná. */
export const NA_KOLE_HISTORIE_MAX_POKUSU = 8;

export type NaKoleHistorieIo = {
  nacist: () => Promise<CteniNaKoleHistorie>;
  /** `etag` null zakládá soubor a nesmí přepsat už existující archiv. */
  ulozit: (archiv: NaKoleArchivHistorie, etag: string | null) => Promise<void>;
  jeKonflikt: (error: unknown) => boolean;
};

async function bezpecneNacist(io: NaKoleHistorieIo): Promise<CteniNaKoleHistorie> {
  try {
    const cteni = await io.nacist();
    if (cteni.stav === "platny" && cteni.etag.trim() === "") return { stav: "nedostupne" };
    return cteni;
  } catch {
    return { stav: "nedostupne" };
  }
}

/**
 * Připíše jeden záznam podmíněným zápisem.
 * Čas je součástí záznamu a při opakování téhož pokusu se nemění.
 * Neplatný archiv se nezakládá znovu a nenahrazuje se prázdným.
 * Selhání historie nevrací zápis místa; o ten se stará volající.
 */
export async function pripojitZaznamHistorie(
  io: NaKoleHistorieIo,
  zaznam: NaKoleZaznamHistorie,
): Promise<"zapsano" | "selhalo"> {
  for (let pokus = 1; pokus <= NA_KOLE_HISTORIE_MAX_POKUSU; pokus += 1) {
    const cteni = await bezpecneNacist(io);
    if (cteni.stav === "neplatny" || cteni.stav === "nedostupne") return "selhalo";

    const archiv = cteni.stav === "platny" ? cteni.archiv : prazdnyArchivHistorie();
    const etag = cteni.stav === "platny" ? cteni.etag : null;
    const rozhodnuti = rozhodnoutPripojeniHistorie(archiv, zaznam);
    if (rozhodnuti.typ === "uzJe") return "zapsano";
    if (rozhodnuti.typ !== "pridat") return "selhalo";

    try {
      await io.ulozit(rozhodnuti.archiv, etag);
      return "zapsano";
    } catch (error) {
      if (io.jeKonflikt(error)) continue;
      const potvrzeni = await bezpecneNacist(io);
      if (
        potvrzeni.stav === "platny" &&
        potvrzeni.archiv.zaznamy.some(
          (ulozeny) =>
            ulozeny.cas === zaznam.cas &&
            ulozeny.typ === zaznam.typ &&
            ulozeny.id === zaznam.id &&
            JSON.stringify(ulozeny.misto) === JSON.stringify(zaznam.misto),
        )
      ) {
        return "zapsano";
      }
      return "selhalo";
    }
  }

  return "selhalo";
}

export type VysledekVyprazdneniHistorie =
  | { stav: "vyprzdneno" }
  | { stav: "odmitnuto"; duvod: DuvodOdmitnutiVyprazdneni };

/**
 * Jediný podmíněný zápis prázdného archivu.
 * Při konfliktu se novější verze nečte a nevyprázdní.
 */
export async function provestVyprazdneniHistorie(
  io: NaKoleHistorieIo,
  etagStazeni: string | null,
): Promise<VysledekVyprazdneniHistorie> {
  const cteni = await bezpecneNacist(io);
  const rozhodnuti = rozhodnoutVyprazdneniHistorie(cteni, etagStazeni);
  if (rozhodnuti.typ === "odmitnout") return { stav: "odmitnuto", duvod: rozhodnuti.duvod };

  try {
    await io.ulozit(prazdnyArchivHistorie(), rozhodnuti.etag);
    return { stav: "vyprzdneno" };
  } catch (error) {
    if (io.jeKonflikt(error)) return { stav: "odmitnuto", duvod: "zmeneno" };
    return { stav: "odmitnuto", duvod: "nedostupne" };
  }
}
