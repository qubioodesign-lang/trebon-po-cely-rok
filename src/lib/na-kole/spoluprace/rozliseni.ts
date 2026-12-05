import { jeNahodnyKlic } from "./nahoda";
import { overitIdentifikator } from "./overeni";
import { prazdnaSpoluprace, type SpolupraceDokument } from "./typy";

export type NazevZastavky = { id: string; nazev: string };

export type PodkladyOdkazu =
  | { stav: "pripraveno"; dokument: SpolupraceDokument; mista: readonly NazevZastavky[] }
  | { stav: "nedostupne" };

export type VysledekNazvuOdkazu = { stav: "platny"; nazev: string } | { stav: "neplatny" };

export type UdajeZastavky =
  | { stav: "platny"; mistoId: string; generace: string; nazev: string }
  | { stav: "neplatny" };

const VZOR_ID_MISTA = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const MAX_NAZEV = 160;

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

/** Aktuální zastávka a její generace. Identifikátor odkazu se ven nevrací. */
export function udajePlatnehoOdkazu(
  dokument: SpolupraceDokument,
  identifikator: string,
  mista: readonly NazevZastavky[],
): UdajeZastavky {
  const nazev = nazevPlatnehoOdkazu(dokument, identifikator, mista);
  if (nazev.stav !== "platny" || nazev.nazev.length > MAX_NAZEV) return { stav: "neplatny" };
  const overeni = overitIdentifikator(dokument, identifikator, (id) =>
    mista.some((misto) => misto.id === id),
  );
  if (overeni.stav !== "platny") return { stav: "neplatny" };
  const zaznam = dokument.zaznamy.find((polozka) => polozka.mistoId === overeni.mistoId);
  if (!zaznam || !jeNahodnyKlic(zaznam.generace) || !VZOR_ID_MISTA.test(zaznam.mistoId)) {
    return { stav: "neplatny" };
  }
  return {
    stav: "platny",
    mistoId: zaznam.mistoId,
    generace: zaznam.generace,
    nazev: nazev.nazev,
  };
}
