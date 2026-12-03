import "server-only";

import { nacistUlozenyNaKoleDokument } from "@/lib/na-kole/uloziste/blob";
import { vysledekVerejnehoCteni, type VysledekVerejnehoCteni } from "@/lib/na-kole/vyhodnoceni";

/** Veřejné čtení dokumentu. Nezapisuje a při chybě nevrací ukázková místa. */
export async function nacistVerejnyDokumentNaKole(): Promise<VysledekVerejnehoCteni> {
  const cteni = await nacistUlozenyNaKoleDokument();
  if (cteni.stav === "platny") return vysledekVerejnehoCteni("platny", cteni.dokument);
  return vysledekVerejnehoCteni(cteni.stav, null);
}
