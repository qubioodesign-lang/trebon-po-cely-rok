import "server-only";

import type { NaKoleVerejneMisto } from "@/lib/na-kole/model/verejny-pohled";
import { nacistDokumentMistProVerejneCteni } from "@/lib/na-kole/uloziste/blob";
import { vysledekVerejnehoCteni, type VysledekVerejnehoCteni } from "@/lib/na-kole/vyhodnoceni";

export type NacteniVerejnehoNaKole =
  | Extract<VysledekVerejnehoCteni, { stav: "chyba" }>
  | {
      stav: "mista";
      mista: readonly NaKoleVerejneMisto[];
      /** Jen pro serverové řazení. Do prohlížeče se neposílá. */
      lokality: ReadonlyMap<string, string | null>;
    };

/** Veřejné čtení dokumentu. Nezapisuje a při chybě nevrací ukázková místa. */
export async function nacistVerejnyDokumentNaKole(): Promise<NacteniVerejnehoNaKole> {
  const cteni = await nacistDokumentMistProVerejneCteni();
  if (cteni.stav !== "platny") {
    const vysledek = vysledekVerejnehoCteni(cteni.stav, null);
    if (vysledek.stav === "chyba") return vysledek;
    return { stav: "mista", mista: vysledek.mista, lokality: new Map() };
  }

  const vysledek = vysledekVerejnehoCteni("platny", cteni.dokument);
  if (vysledek.stav === "chyba") return vysledek;

  const lokality = new Map<string, string | null>();
  for (const misto of cteni.dokument?.mista ?? []) {
    if (misto.verejne) lokality.set(misto.id, misto.interniLokalita);
  }
  return { stav: "mista", mista: vysledek.mista, lokality };
}
