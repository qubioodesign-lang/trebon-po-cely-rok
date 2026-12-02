"use server";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { nacistUlozenyNaKoleDokument, ulozitNaKolePrikaz } from "@/lib/na-kole/uloziste/blob";
import {
  spustitZkouskuUlozeniNaKole,
  type VysledekZkouskyUlozeniNaKole,
} from "@/lib/na-kole/uloziste/zkouska";

function zastaveno(zaver: string): VysledekZkouskyUlozeniNaKole {
  return {
    vysledek: "zastaveno",
    zaver,
    skutecnyStav: "Zkouška se nespustila.",
    kroky: [],
  };
}

/** Jednorázové spuštění praktické zkoušky. Chrání ho stejné přihlášení jako administraci. */
export async function spustitZkouskuUlozeniAkce(): Promise<VysledekZkouskyUlozeniNaKole> {
  if (!(await jeAdminPrihlasen())) {
    return zastaveno("Nejste přihlášeni. Nic nebylo zapsáno.");
  }
  if (!jeNaKoleTestovaciBeh()) {
    return zastaveno("Tohle není testovací náhled větve na-kole-etapa-1. Nic nebylo zapsáno.");
  }

  return spustitZkouskuUlozeniNaKole({
    nacist: nacistUlozenyNaKoleDokument,
    ulozit: ulozitNaKolePrikaz,
  });
}
