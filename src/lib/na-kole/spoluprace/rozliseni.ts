import { overitIdentifikator } from "./overeni";
import { prazdnaSpoluprace, type SpolupraceDokument } from "./typy";

export type NazevZastavky = { id: string; nazev: string };

export type PodkladyOdkazu =
  | { stav: "pripraveno"; dokument: SpolupraceDokument; mista: readonly NazevZastavky[] }
  | { stav: "nedostupne" };

export type VysledekNazvuOdkazu = { stav: "platny"; nazev: string } | { stav: "neplatny" };

/**
 * Chybějící soubor znamená, že platný odkaz neexistuje.
 * Nečitelný soubor ověření zastaví a nic nepředstírá.
 */
export function podkladyZCteni(
  spolupraceStav: "platny" | "neexistuje" | "neplatny" | "nedostupne",
  dokument: SpolupraceDokument | null,
  mistaStav: "platny" | "neexistuje" | "neplatny" | "nedostupne",
  mista: readonly NazevZastavky[],
): PodkladyOdkazu {
  if (spolupraceStav === "platny" && !dokument) return { stav: "nedostupne" };
  if (spolupraceStav === "neplatny" || spolupraceStav === "nedostupne") return { stav: "nedostupne" };
  if (mistaStav === "neplatny" || mistaStav === "nedostupne") return { stav: "nedostupne" };
  if (spolupraceStav !== "platny" && spolupraceStav !== "neexistuje") return { stav: "nedostupne" };
  if (mistaStav !== "platny" && mistaStav !== "neexistuje") return { stav: "nedostupne" };
  return {
    stav: "pripraveno",
    dokument: spolupraceStav === "platny" && dokument ? dokument : prazdnaSpoluprace(),
    mista: mistaStav === "platny" ? mista : [],
  };
}

/** Aktuální název bere jen z existující zastávky a platného odkazu její generace. */
export function nazevPlatnehoOdkazu(
  dokument: SpolupraceDokument,
  identifikator: string,
  mista: readonly NazevZastavky[],
): VysledekNazvuOdkazu {
  const overeni = overitIdentifikator(dokument, identifikator, (id) =>
    mista.some((misto) => misto.id === id),
  );
  if (overeni.stav !== "platny") return { stav: "neplatny" };
  const nazev = mista.find((misto) => misto.id === overeni.mistoId)?.nazev.trim() ?? "";
  if (!nazev) return { stav: "neplatny" };
  return { stav: "platny", nazev };
}
