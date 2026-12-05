import { jeNahodnyKlic } from "./nahoda";
import type { SpolupraceDokument, SpolupraceOdkaz } from "./typy";

export function najitUlozenyOdkaz(
  dokument: SpolupraceDokument,
  identifikator: string,
): { mistoId: string; odkaz: SpolupraceOdkaz } | null {
  if (!jeNahodnyKlic(identifikator)) return null;
  const nalezene: Array<{ mistoId: string; odkaz: SpolupraceOdkaz }> = [];
  for (const zaznam of dokument.zaznamy) {
    for (const odkaz of zaznam.odkazy) {
      if (odkaz.identifikator === identifikator) {
        nalezene.push({ mistoId: zaznam.mistoId, odkaz });
      }
    }
  }
  if (nalezene.length !== 1) return null;
  return nalezene[0] ?? null;
}

/**
 * Serverové ověření odkazu.
 * Platný je jen odkaz aktuální generace, který nebyl zneplatněn
 * a jehož zastávka právě existuje. Samotný řetězec nestačí.
 */
export type VysledekOvereniOdkazu =
  | { stav: "platny"; mistoId: string }
  | { stav: "neplatny" };

export function overitIdentifikator(
  dokument: SpolupraceDokument,
  identifikator: string,
  mistoExistuje: (mistoId: string) => boolean,
): VysledekOvereniOdkazu {
  if (!jeNahodnyKlic(identifikator)) return { stav: "neplatny" };
  const nalezene = dokument.zaznamy.flatMap((zaznam) =>
    zaznam.odkazy
      .filter((odkaz) => odkaz.identifikator === identifikator)
      .map((odkaz) => ({ zaznam, odkaz })),
  );
  if (nalezene.length !== 1) return { stav: "neplatny" };
  const nalez = nalezene[0];
  if (!nalez) return { stav: "neplatny" };
  if (nalez.odkaz.stav !== "platny") return { stav: "neplatny" };
  if (nalez.odkaz.generace !== nalez.zaznam.generace) return { stav: "neplatny" };
  if (!mistoExistuje(nalez.zaznam.mistoId)) return { stav: "neplatny" };
  return { stav: "platny", mistoId: nalez.zaznam.mistoId };
}
