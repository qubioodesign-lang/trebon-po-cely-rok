"use server";

import { revalidatePath } from "next/cache";
import { ulozitTerminProSpravu } from "@/lib/na-kole/upozorneni/sit";
import { HLASKA_TERMIN_NEPLATNY } from "@/lib/na-kole/upozorneni/typy";

export type VysledekFormulareTerminu =
  | { stav: "ulozeno"; hlaska: "Uloženo."; etag: string; den: number; mesic: number }
  | { stav: "neulozeno"; hlaska: string };

function celeCislo(text: string): number | null {
  const orez = text.trim();
  if (!/^\d{1,2}$/.test(orez)) return null;
  return Number(orez);
}

export async function ulozitTerminKontaktuAkce(
  denText: string,
  mesicText: string,
  etag: string | null,
): Promise<VysledekFormulareTerminu> {
  const den = celeCislo(denText);
  const mesic = celeCislo(mesicText);
  if (den === null || mesic === null) return { stav: "neulozeno", hlaska: HLASKA_TERMIN_NEPLATNY };

  const vysledek = await ulozitTerminProSpravu(mesic, den, etag);
  if (vysledek.stav === "ulozeno") {
    revalidatePath("/na-kole/admin/sprava/upozorneni");
    revalidatePath("/na-kole/admin/sprava/pozornost");
    return {
      stav: "ulozeno",
      hlaska: "Uloženo.",
      etag: vysledek.etag,
      den: vysledek.dokument.terminKontaktu.den,
      mesic: vysledek.dokument.terminKontaktu.mesic,
    };
  }
  return { stav: "neulozeno", hlaska: "hlaska" in vysledek ? vysledek.hlaska : HLASKA_TERMIN_NEPLATNY };
}
