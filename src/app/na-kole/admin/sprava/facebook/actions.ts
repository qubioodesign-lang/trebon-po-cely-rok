"use server";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { ulozitNaKoleFacebookNahled } from "@/lib/na-kole/facebook-nahled";

export type NaKoleFacebookNahledAkceVysledek =
  | { uspech: true; odkaz: string; nahledUrl: string }
  | { uspech: false; chyba: string };

/** Uloží ruční snímek a vrátí odkaz až po veřejném ověření. */
export async function nahratNaKoleFacebookNahledAkce(
  soubor: File,
): Promise<NaKoleFacebookNahledAkceVysledek> {
  if (!(await jeAdminPrihlasen())) {
    return { uspech: false, chyba: "Nejste přihlášeni." };
  }

  if (!(soubor instanceof File)) {
    return { uspech: false, chyba: "Chybí obrázek. Odkaz nebyl vytvořen." };
  }

  try {
    const ulozeno = await ulozitNaKoleFacebookNahled(soubor);
    return {
      uspech: true,
      odkaz: ulozeno.odkaz,
      nahledUrl: ulozeno.nahledUrl,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message.trim() : "";
    return {
      uspech: false,
      chyba: detail.endsWith("Odkaz nebyl vytvořen.")
        ? detail
        : "Obrázek se nepodařilo nahrát. Odkaz nebyl vytvořen.",
    };
  }
}
