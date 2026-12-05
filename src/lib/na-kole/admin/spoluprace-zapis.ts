/**
 * Kontakt se ukládá až po zastávce a jen když se opravdu změnil.
 * Neúspěch kontaktu není úplný úspěch uložení.
 */

import {
  kontaktZeZaznamu,
  rozhodnoutZapisKontaktu,
  type KontaktHodnoty,
} from "@/lib/na-kole/admin/spoluprace-formular";
import { nacistSpolupraci, type SpolupraceIo } from "@/lib/na-kole/spoluprace/smycka";
import { ulozitKontaktMista } from "@/lib/na-kole/spoluprace/zivot-mista";

type IoMist = Parameters<typeof ulozitKontaktMista>[0];

export async function ulozitKontaktPokudJeTreba(
  mista: IoMist,
  spoluprace: SpolupraceIo,
  mistoId: string,
  pripraveny: KontaktHodnoty,
  snapshot: KontaktHodnoty | null,
  nacteno: boolean,
  generace: () => string,
): Promise<"preskoceno" | "ulozeno" | "selhalo"> {
  const cteni = await nacistSpolupraci(spoluprace);
  const cteniSelhalo = cteni.stav === "nedostupne" || cteni.stav === "neplatny";
  const ulozeny =
    cteni.stav === "platny"
      ? kontaktZeZaznamu(cteni.dokument.zaznamy.find((polozka) => polozka.mistoId === mistoId) ?? null)
      : cteni.stav === "neexistuje"
        ? null
        : null;
  const rozhodnuti = rozhodnoutZapisKontaktu({
    pripraveny,
    snapshot: nacteno ? snapshot : null,
    ulozeny: cteniSelhalo ? null : ulozeny,
    cteni: cteniSelhalo ? "selhalo" : "podarilo",
  });
  if (rozhodnuti === "preskocit") return "preskoceno";

  const vysledek = await ulozitKontaktMista(mista, spoluprace, mistoId, pripraveny, { generace });
  if (vysledek.stav !== "ulozeno") return "selhalo";

  const kontrola = await nacistSpolupraci(spoluprace);
  if (kontrola.stav !== "platny") return "selhalo";
  const poZapisu = kontaktZeZaznamu(
    kontrola.dokument.zaznamy.find((polozka) => polozka.mistoId === mistoId) ?? null,
  );
  return poZapisu.telefon === pripraveny.telefon &&
    poZapisu.poznamka === pripraveny.poznamka &&
    poZapisu.overeniKontaktu === pripraveny.overeniKontaktu
    ? "ulozeno"
    : "selhalo";
}
