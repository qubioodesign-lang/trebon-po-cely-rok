import "server-only";

import { jeCistDalAktivni, ziskatAutorskyText } from "@/lib/autorsky-text-prolnuti";
import { mapovatPolozkuVerejnou } from "@/lib/polozka-soubory";
import { polozkyVerejneGalerie } from "@/lib/rotace-prolnuti";
import { nacistDataCerstve } from "@/lib/uloziste-dat";

export interface VerejneCteniMeziBazinou {
  id: string;
  autorskyText: string;
  aktualniIndex: number;
}

/**
 * Veřejné čtení jen u dostupného prolnutí s aktivní nabídkou Číst dál.
 * Dostupnost bere stejná pravidla jako veřejná galerie a čte úložiště čerstvě.
 */
export async function ziskatVerejneCteniMeziBazinou(
  id: string | undefined,
  oidcZHeaderu?: string | null
): Promise<VerejneCteniMeziBazinou | null> {
  const polozkaId = id?.trim() ?? "";
  if (!polozkaId) return null;

  const uloziste = await nacistDataCerstve(oidcZHeaderu);
  const polozka = uloziste.polozky.find((radek) => radek.id === polozkaId);
  if (!polozka || polozka.typ !== "prolnuti") return null;
  if (!jeCistDalAktivni(polozka)) return null;

  const verejne = polozkyVerejneGalerie(
    uloziste.polozky,
    uloziste.rotaceProlnutiOd,
    Date.now()
  ).map(mapovatPolozkuVerejnou);
  const aktualniIndex = verejne.findIndex((radek) => radek.id === polozkaId);
  if (aktualniIndex < 0) return null;

  return {
    id: polozkaId,
    autorskyText: ziskatAutorskyText(polozka) ?? "",
    aktualniIndex,
  };
}
