import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import { BRANA_MAX_DELKA_VZKAZU } from "@/lib/brana/vzkaz/konstanty";

/** Soukromé soubory identifikovaných vzkazů. Nejsou to veřejné vzkazy BRÁNY ani dokument spolupráce. */
export const PREFIX_VZKAZU_ZASTAVEK = "na-kole/vzkazy-zastavky/";

export const PUVOD_INDIVIDUALNIHO_ODKAZU = "individualni-odkaz";

export const VETA_INDIVIDUALNIHO_ODKAZU = "Vzkaz prostřednictvím individuálního odkazu";

export const HLASKA_ANONYMNI_NEDOSTUPNE = "Anonymní vzkazy se nepodařilo načíst.";

export const HLASKA_ZASTAVKY_NEDOSTUPNE = "Vzkazy ze zastávek se nepodařilo načíst.";

export const HLASKA_ZASTAVKY_NEUPLNE = "Vzkazy ze zastávek se nepodařilo načíst celé.";

export const HLASKA_OVERENI_ZASTAVEK =
  "Ověření zastávek se nepodařilo. Odkaz na úpravu provozu teď není.";

const VZOR_ID_VZKAZU =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const VZOR_ID_MISTA = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

const VZOR_GENERACE = /^[0-9a-f]{64}$/;

const MAX_NAZEV = 160;

const KLICE_VZKAZU = ["id", "vytvoreno", "text", "mistoId", "nazev", "puvod", "generace"] as const;

export type IdentifikovanyVzkaz = {
  id: string;
  vytvoreno: string;
  text: string;
  mistoId: string;
  nazev: string;
  puvod: typeof PUVOD_INDIVIDUALNIHO_ODKAZU;
  generace: string;
};

/**
 * Skutečné get() z Blobu při chybějícím souboru vrací null a nevyhodí chybu.
 * Null znamená, že soubor ještě není. Chybějící tělo nebo výpadek zůstává nedostupné čtení.
 */
export function cteniZVysledkuGet(
  vysledek: { stream?: ReadableStream<Uint8Array> | null } | null,
): "chybi" | "nedostupne" | "telo" {
  if (vysledek === null) return "chybi";
  if (!vysledek.stream) return "nedostupne";
  return "telo";
}

export type CteniVzkazu =
  | { stav: "chybi" }
  | { stav: "je"; vzkaz: IdentifikovanyVzkaz }
  | { stav: "cizi" }
  | { stav: "nedostupne" };

export type PokusZapisu = "zalozeno" | "uzJe" | "nejasne" | "selhalo";

export type VysledekZapisuVzkazu =
  | { stav: "potvrzeno"; nove: boolean }
  | { stav: "odmitnuto" }
  | { stav: "nepotvrzeno" };

export type RadekAnonymni = {
  typ: "anonymni";
  id: string;
  text: string;
  vytvoreno: string;
};

export type RadekZastavky = {
  typ: "identifikovany";
  id: string;
  text: string;
  vytvoreno: string;
  nazev: string;
  uprava: string | null;
};

export type RadekSchranky = RadekAnonymni | RadekZastavky;

export function jeIdVzkazu(hodnota: string): boolean {
  return VZOR_ID_VZKAZU.test(hodnota);
}

export function cestaVzkazuZastavky(id: string): string | null {
  const klic = id.toLowerCase();
  if (!jeIdVzkazu(klic)) return null;
  return `${PREFIX_VZKAZU_ZASTAVEK}${klic}.json`;
}

export function sestavitVzkaz(vstup: {
  id: string;
  text: string;
  mistoId: string;
  generace: string;
  nazev: string;
  vytvoreno: string;
}): IdentifikovanyVzkaz | null {
  const id = vstup.id.toLowerCase();
  const text = vstup.text.trim();
  const nazev = vstup.nazev.trim();
  if (!jeIdVzkazu(id) || !VZOR_ID_MISTA.test(vstup.mistoId) || !VZOR_GENERACE.test(vstup.generace)) {
    return null;
  }
  if (!text || text.length > BRANA_MAX_DELKA_VZKAZU || !nazev || nazev.length > MAX_NAZEV) return null;
  if (Number.isNaN(Date.parse(vstup.vytvoreno))) return null;
  return {
    id,
    vytvoreno: vstup.vytvoreno,
    text,
    mistoId: vstup.mistoId,
    nazev,
    puvod: PUVOD_INDIVIDUALNIHO_ODKAZU,
    generace: vstup.generace,
  };
}

export function parsovatVzkazZastavky(text: string): IdentifikovanyVzkaz | null {
  try {
    const data = JSON.parse(text) as unknown;
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const zaznam = data as Record<string, unknown>;
    if (Object.keys(zaznam).some((klic) => !KLICE_VZKAZU.includes(klic as (typeof KLICE_VZKAZU)[number]))) {
      return null;
    }
    if (
      typeof zaznam.id !== "string" ||
      typeof zaznam.vytvoreno !== "string" ||
      typeof zaznam.text !== "string" ||
      typeof zaznam.mistoId !== "string" ||
      typeof zaznam.nazev !== "string" ||
      zaznam.puvod !== PUVOD_INDIVIDUALNIHO_ODKAZU ||
      typeof zaznam.generace !== "string"
    ) {
      return null;
    }
    return sestavitVzkaz({
      id: zaznam.id,
      text: zaznam.text,
      mistoId: zaznam.mistoId,
      generace: zaznam.generace,
      nazev: zaznam.nazev,
      vytvoreno: zaznam.vytvoreno,
    });
  } catch {
    return null;
  }
}

export function serializovatVzkazZastavky(vzkaz: IdentifikovanyVzkaz): string {
  return JSON.stringify({
    id: vzkaz.id,
    vytvoreno: vzkaz.vytvoreno,
    text: vzkaz.text,
    mistoId: vzkaz.mistoId,
    nazev: vzkaz.nazev,
    puvod: vzkaz.puvod,
    generace: vzkaz.generace,
  });
}

export function stejnyObsahVzkazu(ulozeny: IdentifikovanyVzkaz, navrh: IdentifikovanyVzkaz): boolean {
  return (
    ulozeny.id === navrh.id &&
    ulozeny.text === navrh.text &&
    ulozeny.mistoId === navrh.mistoId &&
    ulozeny.nazev === navrh.nazev &&
    ulozeny.puvod === navrh.puvod &&
    ulozeny.generace === navrh.generace
  );
}

/**
 * Úspěch je až po opětovném přečtení.
 * Nejasný zápis se neopakuje jako nový soubor: stejné id se jen znovu ověří.
 * Upozornění patří jen prvnímu potvrzenému vzniku souboru.
 */
export async function dokoncitZapisVzkazu(
  navrh: IdentifikovanyVzkaz,
  io: {
    nacist: (id: string) => Promise<CteniVzkazu>;
    zalozit: (vzkaz: IdentifikovanyVzkaz) => Promise<PokusZapisu>;
  },
): Promise<VysledekZapisuVzkazu> {
  const prvni = await io.nacist(navrh.id);
  if (prvni.stav === "nedostupne") return { stav: "nepotvrzeno" };
  if (prvni.stav === "cizi") return { stav: "odmitnuto" };
  if (prvni.stav === "je") {
    return stejnyObsahVzkazu(prvni.vzkaz, navrh)
      ? { stav: "potvrzeno", nove: false }
      : { stav: "odmitnuto" };
  }

  const pokus = await io.zalozit(navrh);
  if (pokus === "selhalo") return { stav: "nepotvrzeno" };
  const druhy = await io.nacist(navrh.id);
  if (druhy.stav === "je" && stejnyObsahVzkazu(druhy.vzkaz, navrh)) {
    return { stav: "potvrzeno", nove: pokus === "zalozeno" || pokus === "nejasne" };
  }
  if (druhy.stav === "je" || druhy.stav === "cizi") return { stav: "odmitnuto" };
  return { stav: "nepotvrzeno" };
}

export function maSeOdeslatUpozorneni(vysledek: VysledekZapisuVzkazu): boolean {
  return vysledek.stav === "potvrzeno" && vysledek.nove;
}

export function lzeUpravitProvoz(
  mistoId: string,
  generace: string,
  mista: readonly { id: string }[],
  zaznamy: readonly { mistoId: string; generace: string }[],
): boolean {
  if (!mista.some((misto) => misto.id === mistoId)) return false;
  return zaznamy.some((zaznam) => zaznam.mistoId === mistoId && zaznam.generace === generace);
}

export function odkazNaUpravuProvozu(
  mistoId: string,
  generace: string,
  mista: readonly { id: string }[],
  zaznamy: readonly { mistoId: string; generace: string }[],
): string | null {
  if (!lzeUpravitProvoz(mistoId, generace, mista, zaznamy)) return null;
  return `${naKoleAdminCesta(`sprava/mista/${mistoId}`)}?cast=provoz`;
}

export function sloucitSchranku(
  anonymni: readonly { id: string; text: string; vytvoreno: string }[],
  zastavky: readonly {
    id: string;
    text: string;
    vytvoreno: string;
    nazev: string;
    uprava: string | null;
  }[],
): RadekSchranky[] {
  const radky: RadekSchranky[] = [
    ...anonymni.map((vzkaz) => ({ typ: "anonymni" as const, ...vzkaz })),
    ...zastavky.map((vzkaz) => ({ typ: "identifikovany" as const, ...vzkaz })),
  ];
  return radky.sort((a, b) => {
    const cas = b.vytvoreno.localeCompare(a.vytvoreno);
    if (cas !== 0) return cas;
    const typ = a.typ.localeCompare(b.typ);
    if (typ !== 0) return typ;
    return a.id.localeCompare(b.id);
  });
}

export function hlaseniSchranky(vstup: {
  anonymni: "nacteno" | "nedostupne";
  zastavky: "nacteno" | "neuplne" | "nedostupne";
  overeni: "nacteno" | "nedostupne";
  maVzkazyZastavek: boolean;
}): string | null {
  const casti: string[] = [];
  if (vstup.anonymni === "nedostupne") casti.push(HLASKA_ANONYMNI_NEDOSTUPNE);
  if (vstup.zastavky === "nedostupne") casti.push(HLASKA_ZASTAVKY_NEDOSTUPNE);
  if (vstup.zastavky === "neuplne") casti.push(HLASKA_ZASTAVKY_NEUPLNE);
  if (vstup.overeni === "nedostupne" && vstup.maVzkazyZastavek) casti.push(HLASKA_OVERENI_ZASTAVEK);
  return casti.length > 0 ? casti.join(" ") : null;
}

/** Selhání mazání řádek neschová. Chybějící soubor už ve schránce není. */
export function radekZustavaPoSmazani(vysledek: "smazano" | "chybi" | "selhalo"): boolean {
  return vysledek === "selhalo";
}
