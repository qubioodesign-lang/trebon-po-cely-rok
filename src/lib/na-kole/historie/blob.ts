import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@/lib/blob-sit";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import {
  jeNaKoleTestovaciBeh,
  prostrediNaKole,
  volbySoukromehoUlozisteNaKole,
} from "@/lib/na-kole/pojistka-blob";
import {
  NA_KOLE_CESTA_HISTORIE,
  parsovatNaKoleHistorii,
  type CteniNaKoleHistorie,
  type NaKoleArchivHistorie,
  type NaKoleZaznamHistorie,
} from "./archiv";
import { etagZDukazuStazeni } from "./dukaz";
import { pripojitZaznamHistorie, provestVyprazdneniHistorie, type VysledekVyprazdneniHistorie } from "./smycka";

/**
 * Soukromý archiv historie.
 * Prohlížení a stažení berou volby ze společné funkce a nic nezapisují.
 * Vyprázdnění v testovacím náhledu a produkci používá stejné volby jako čtení.
 * Připisování pro správu míst bere volby ze společné funkce.
 */

class HistorieMimoTestError extends Error {
  constructor() {
    super("Historie NA KOLE je dostupná jen v testovacím běhu. Soubor nebyl přepsán.");
    this.name = "HistorieMimoTestError";
  }
}

function vyzadovatTestovaciBeh(): void {
  if (!jeNaKoleTestovaciBeh()) throw new HistorieMimoTestError();
}

function jeKonfliktZapisu(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

async function nacistZTestovacihoUloziste(): Promise<CteniNaKoleHistorie> {
  noStore();
  try {
    vyzadovatTestovaciBeh();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(NA_KOLE_CESTA_HISTORIE, {});
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") {
      return { stav: "nedostupne" };
    }
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(NA_KOLE_CESTA_HISTORIE, {
      access: "private",
      useCache: false,
    });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await new Response(vysledek.stream).text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny" };
    }
    const archiv = parsovatNaKoleHistorii(parsed);
    if (!archiv) return { stav: "neplatny" };
    return {
      stav: "platny",
      archiv,
      etag,
      velikostBajtu: new TextEncoder().encode(text).length,
    };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitDoTestovacihoUloziste(
  archiv: NaKoleArchivHistorie,
  etag: string | null,
): Promise<void> {
  noStore();
  vyzadovatTestovaciBeh();
  await put(NA_KOLE_CESTA_HISTORIE, JSON.stringify(archiv), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 0,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
}

/** Čtení pro záložku Záloha a stažení. Nezakládá ani nepřepisuje soubor. */
export async function nacistNaKoleHistoriiProZobrazeni(): Promise<CteniNaKoleHistorie> {
  return nacistHistoriiDleProstredi();
}

/**
 * Připíše záznam až po potvrzeném zápisu místa.
 * Neúspěch vrací selhání a uložené místo nechává být.
 */
export async function zaznamenatNaKoleHistorii(
  zaznam: NaKoleZaznamHistorie,
): Promise<"zapsano" | "selhalo"> {
  try {
    return await pripojitZaznamHistorie(
      {
        nacist: nacistZTestovacihoUloziste,
        ulozit: ulozitDoTestovacihoUloziste,
        jeKonflikt: jeKonfliktZapisu,
      },
      zaznam,
    );
  } catch {
    return "selhalo";
  }
}

/**
 * Vyprázdní jen staženou verzi souboru na-kole/historie.json.
 * Mimo testovací náhled a produkci a bez platného důkazu se nezapisuje.
 * Špatné volby se zastaví před sítí. Konflikt se neopakuje proti novější verzi.
 */
export async function vyprazdnitNaKoleHistorii(dukaz: string): Promise<VysledekVyprazdneniHistorie> {
  if (!(await jeAdminPrihlasen())) return { stav: "odmitnuto", duvod: "neprihlasen" };
  if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") {
    return { stav: "odmitnuto", duvod: "mimoTest" };
  }
  try {
    return await provestVyprazdneniHistorie(
      {
        nacist: nacistHistoriiDleProstredi,
        ulozit: ulozitHistoriiDleProstredi,
        jeKonflikt: jeKonfliktZapisu,
      },
      etagZDukazuStazeni(dukaz),
    );
  } catch {
    return { stav: "odmitnuto", duvod: "nedostupne" };
  }
}

/** Správa podle společných voleb. */
async function nacistHistoriiDleProstredi(): Promise<CteniNaKoleHistorie> {
  noStore();
  let volby: ReturnType<typeof volbySoukromehoUlozisteNaKole>;
  try {
    volby = volbySoukromehoUlozisteNaKole();
  } catch {
    return { stav: "nedostupne" };
  }

  let etag: string;
  try {
    const meta = await head(NA_KOLE_CESTA_HISTORIE, volby);
    if (typeof meta.etag !== "string" || meta.etag.trim() === "") return { stav: "nedostupne" };
    etag = meta.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "neexistuje" };
    return { stav: "nedostupne" };
  }

  try {
    const vysledek = await get(NA_KOLE_CESTA_HISTORIE, { ...volby, useCache: false });
    if (vysledek === null || !vysledek.stream) return { stav: "nedostupne" };
    const text = await new Response(vysledek.stream).text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { stav: "neplatny" };
    }
    const archiv = parsovatNaKoleHistorii(parsed);
    if (!archiv) return { stav: "neplatny" };
    return {
      stav: "platny",
      archiv,
      etag,
      velikostBajtu: new TextEncoder().encode(text).length,
    };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { stav: "nedostupne" };
    return { stav: "nedostupne" };
  }
}

async function ulozitHistoriiDleProstredi(
  archiv: NaKoleArchivHistorie,
  etag: string | null,
): Promise<void> {
  noStore();
  const volby = volbySoukromehoUlozisteNaKole();
  await put(NA_KOLE_CESTA_HISTORIE, JSON.stringify(archiv), {
    ...volby,
    addRandomSuffix: false,
    allowOverwrite: etag !== null,
    contentType: "application/json",
    cacheControlMaxAge: 0,
    ...(etag !== null ? { ifMatch: etag } : {}),
  });
}

/**
 * Připíše záznam správy míst až po potvrzeném zápisu místa.
 * Neúspěch vrací selhání a uložené místo nechává být.
 */
export async function zaznamenatNaKoleHistoriiProSpravu(
  zaznam: NaKoleZaznamHistorie,
): Promise<"zapsano" | "selhalo"> {
  try {
    return await pripojitZaznamHistorie(
      {
        nacist: nacistHistoriiDleProstredi,
        ulozit: ulozitHistoriiDleProstredi,
        jeKonflikt: jeKonfliktZapisu,
      },
      zaznam,
    );
  } catch {
    return "selhalo";
  }
}
