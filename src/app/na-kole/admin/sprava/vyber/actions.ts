"use server";

import { ulozitZmenuVyberu } from "@/lib/na-kole/admin/mista-sit";
import { NA_KOLE_HLASKA_HISTORIE_ULOZENI } from "@/lib/na-kole/historie/archiv";
import type { NaKoleAkceVyberu } from "@/lib/na-kole/vyber";

export type VysledekAkceVyberu =
  | { stav: "ulozeno"; hlaska: string; upozorneni: string | null }
  | { stav: "neulozeno"; hlaska: string };

const HLASKY: Record<NaKoleAkceVyberu, string> = {
  zaradit: "Místo je ve Výběru.",
  odebrat: "Místo je z Výběru odebrané.",
  nahoru: "Pořadí je uložené.",
  dolu: "Pořadí je uložené.",
};

export async function zmenitVyberAkce(
  id: string,
  akce: NaKoleAkceVyberu,
): Promise<VysledekAkceVyberu> {
  if (id.trim() === "") {
    return { stav: "neulozeno", hlaska: "Místo se nepodařilo určit. Výběr se nezměnil." };
  }
  const vysledek = await ulozitZmenuVyberu(id, akce);
  if (vysledek.stav === "ulozeno") {
    return {
      stav: "ulozeno",
      hlaska: HLASKY[akce],
      upozorneni: vysledek.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null,
    };
  }
  return {
    stav: "neulozeno",
    hlaska: vysledek.hlaska ?? "Výběr se nepodařilo uložit.",
  };
}
