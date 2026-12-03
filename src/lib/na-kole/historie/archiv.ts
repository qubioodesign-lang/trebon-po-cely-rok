import {
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleMisto,
} from "@/lib/na-kole/model";

/** Verze soukromého archivu. Starší záznamy se nepřepisují. */
export const NA_KOLE_VERZE_HISTORIE = 1;

/** Soukromý archiv. Není to živý dokument míst ani kulturní Učení. */
export const NA_KOLE_CESTA_HISTORIE = "na-kole/historie.json";

export const NA_KOLE_HLASKA_HISTORIE_ULOZENI =
  "Historie se nepodařila zapsat. Uložení místa zůstalo.";
export const NA_KOLE_HLASKA_HISTORIE_ODSTRANENI =
  "Historie se nepodařila zapsat. Odstranění místa zůstalo.";
export const NA_KOLE_HLASKA_HISTORIE_NECTENA =
  "Historii se nepodařilo načíst. Soubor nebyl přepsán.";

export type NaKoleTypOperaceHistorie = "ulozeni" | "odstraneni";

export type NaKoleZaznamHistorie = {
  cas: string;
  typ: NaKoleTypOperaceHistorie;
  id: string;
  misto: NaKoleMisto;
};

export type NaKoleArchivHistorie = {
  verze: typeof NA_KOLE_VERZE_HISTORIE;
  zaznamy: readonly NaKoleZaznamHistorie[];
};

/**
 * Čtení archivu. Jen prokazatelná neexistence smí založit nový soubor.
 * Neplatný nebo nedostupný archiv není prázdný archiv.
 */
export type CteniNaKoleHistorie =
  | { stav: "neexistuje" }
  | { stav: "platny"; archiv: NaKoleArchivHistorie; etag: string; velikostBajtu: number }
  | { stav: "neplatny" }
  | { stav: "nedostupne" };

export type PrehledNaKoleHistorie =
  | { stav: "prazdny"; pocet: 0; velikostBajtu: number; obdobi: null }
  | {
      stav: "zaznamy";
      pocet: number;
      velikostBajtu: number;
      obdobi: { od: string; do: string };
    }
  | { stav: "chyba"; hlaska: string };

const KLICE_ARCHIVU = ["verze", "zaznamy"] as const;
const KLICE_ZAZNAMU = ["cas", "typ", "id", "misto"] as const;

export function prazdnyArchivHistorie(): NaKoleArchivHistorie {
  return { verze: NA_KOLE_VERZE_HISTORIE, zaznamy: [] };
}

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

function maJenKlice(hodnota: Record<string, unknown>, klice: readonly string[]): boolean {
  const nalezene = Object.keys(hodnota);
  return (
    nalezene.length === klice.length && klice.every((klic) => Object.hasOwn(hodnota, klic))
  );
}

/** UTC z času operace. Platnost otevírací doby se sem neukládá. */
export function jeCasOperace(cas: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(cas)) return false;
  const datum = new Date(cas);
  if (Number.isNaN(datum.getTime())) return false;
  const kanon = datum.toISOString();
  return cas === kanon || cas === kanon.replace(".000Z", "Z");
}

function kanonMista(misto: unknown): NaKoleMisto | null {
  const vysledek = validovatNaKoleDokument({ verze: NA_KOLE_VERZE_DOKUMENTU, mista: [misto] });
  if (!vysledek.ok || vysledek.dokument.mista.length !== 1) return null;
  return vysledek.dokument.mista[0] ?? null;
}

function parsovatZaznam(hodnota: unknown): NaKoleZaznamHistorie | null {
  if (!jeObjekt(hodnota) || !maJenKlice(hodnota, KLICE_ZAZNAMU)) return null;
  if (typeof hodnota.cas !== "string" || !jeCasOperace(hodnota.cas)) return null;
  if (hodnota.typ !== "ulozeni" && hodnota.typ !== "odstraneni") return null;
  if (typeof hodnota.id !== "string" || hodnota.id.trim() === "") return null;
  const misto = kanonMista(hodnota.misto);
  if (!misto || misto.id !== hodnota.id) return null;
  return { cas: hodnota.cas, typ: hodnota.typ, id: hodnota.id, misto };
}

/** Neplatný archiv vrací null. Volající ho nesmí nahradit prázdným souborem. */
export function parsovatNaKoleHistorii(vstup: unknown): NaKoleArchivHistorie | null {
  if (!jeObjekt(vstup) || !maJenKlice(vstup, KLICE_ARCHIVU)) return null;
  if (vstup.verze !== NA_KOLE_VERZE_HISTORIE || !Array.isArray(vstup.zaznamy)) return null;
  const zaznamy: NaKoleZaznamHistorie[] = [];
  for (const polozka of vstup.zaznamy) {
    const zaznam = parsovatZaznam(polozka);
    if (!zaznam) return null;
    zaznamy.push(zaznam);
  }
  return { verze: NA_KOLE_VERZE_HISTORIE, zaznamy };
}

export function overitZaznamHistorie(zaznam: NaKoleZaznamHistorie): NaKoleZaznamHistorie | null {
  return parsovatZaznam(zaznam);
}

export function stejnyZaznamHistorie(a: NaKoleZaznamHistorie, b: NaKoleZaznamHistorie): boolean {
  return (
    a.cas === b.cas &&
    a.typ === b.typ &&
    a.id === b.id &&
    JSON.stringify(a.misto) === JSON.stringify(b.misto)
  );
}

function vlozitPodleCasu(
  zaznamy: readonly NaKoleZaznamHistorie[],
  zaznam: NaKoleZaznamHistorie,
): NaKoleZaznamHistorie[] {
  const cas = Date.parse(zaznam.cas);
  let index = zaznamy.length;
  for (let i = 0; i < zaznamy.length; i += 1) {
    const ulozeny = zaznamy[i];
    if (!ulozeny) continue;
    if (Date.parse(ulozeny.cas) > cas) {
      index = i;
      break;
    }
  }
  return [...zaznamy.slice(0, index), zaznam, ...zaznamy.slice(index)];
}

/**
 * Stejný záznam se nepřidá podruhé. To kryje opakování téhož zápisu.
 * Jiný stav se stejným obsahem místa a jiným časem zůstává, takže A–B–A drží tři stavy.
 * Opožděný záznam se zařadí podle svého času a nevypadá jako novější změna.
 */
export function rozhodnoutPripojeniHistorie(
  archiv: NaKoleArchivHistorie,
  zaznam: NaKoleZaznamHistorie,
): { typ: "uzJe" } | { typ: "pridat"; archiv: NaKoleArchivHistorie } | { typ: "odmitnout" } {
  const overeny = overitZaznamHistorie(zaznam);
  if (!overeny) return { typ: "odmitnout" };
  if (archiv.zaznamy.some((ulozeny) => stejnyZaznamHistorie(ulozeny, overeny))) {
    return { typ: "uzJe" };
  }
  const dalsi = parsovatNaKoleHistorii({
    verze: NA_KOLE_VERZE_HISTORIE,
    zaznamy: vlozitPodleCasu(archiv.zaznamy, overeny),
  });
  if (!dalsi) return { typ: "odmitnout" };
  return { typ: "pridat", archiv: dalsi };
}

export function prehledZCteniHistorie(cteni: CteniNaKoleHistorie): PrehledNaKoleHistorie {
  if (cteni.stav === "neexistuje") {
    return { stav: "prazdny", pocet: 0, velikostBajtu: 0, obdobi: null };
  }
  if (cteni.stav !== "platny") {
    return { stav: "chyba", hlaska: NA_KOLE_HLASKA_HISTORIE_NECTENA };
  }
  if (cteni.archiv.zaznamy.length === 0) {
    return { stav: "prazdny", pocet: 0, velikostBajtu: cteni.velikostBajtu, obdobi: null };
  }
  let od = cteni.archiv.zaznamy[0]?.cas ?? "";
  let konec = od;
  for (const zaznam of cteni.archiv.zaznamy) {
    if (Date.parse(zaznam.cas) < Date.parse(od)) od = zaznam.cas;
    if (Date.parse(zaznam.cas) > Date.parse(konec)) konec = zaznam.cas;
  }
  return {
    stav: "zaznamy",
    pocet: cteni.archiv.zaznamy.length,
    velikostBajtu: cteni.velikostBajtu,
    obdobi: { od, do: konec },
  };
}

export function textCasuOperace(cas: string): string {
  return new Intl.DateTimeFormat("cs-CZ", {
    timeZone: "Europe/Prague",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(cas));
}

/** Období z času záznamů. Datum platnosti provozu se nepoužije. */
export function textObdobiHistorie(od: string, konec: string): string {
  const prvni = textCasuOperace(od);
  const druhy = textCasuOperace(konec);
  return prvni === druhy ? prvni : `${prvni} – ${druhy}`;
}

export function textVelikostiSouboru(bajty: number): string {
  if (bajty < 1024) return `${bajty} B`;
  const kilobajty = bajty / 1024;
  if (kilobajty < 1024) {
    const text = kilobajty >= 10 ? String(Math.round(kilobajty)) : kilobajty.toFixed(1);
    return `${text.replace(".", ",")} KB`;
  }
  const megabajty = bajty / (1024 * 1024);
  const text = megabajty >= 10 ? String(Math.round(megabajty)) : megabajty.toFixed(1);
  return `${text.replace(".", ",")} MB`;
}

/**
 * Stažení. Chybějící soubor je prázdný archiv a nic nezapisuje.
 * Neplatný nebo nedostupný archiv se jako prázdný JSON nevrací.
 */
export function jsonKeStazeniHistorie(
  cteni: CteniNaKoleHistorie,
): { ok: true; telo: string } | { ok: false; hlaska: string } {
  if (cteni.stav === "neplatny" || cteni.stav === "nedostupne") {
    return { ok: false, hlaska: NA_KOLE_HLASKA_HISTORIE_NECTENA };
  }
  if (cteni.stav === "neexistuje") {
    return { ok: true, telo: JSON.stringify(prazdnyArchivHistorie()) };
  }
  return { ok: true, telo: JSON.stringify(cteni.archiv) };
}
