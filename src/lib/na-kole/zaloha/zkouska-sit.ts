import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { nacistUlozenyNaKoleDokument, ulozitNaKolePrikaz } from "@/lib/na-kole/uloziste/blob";
import {
  obnovitDokumentNaKoleZeZalohy,
  smazatJednuZalohuNaKole,
  stahnoutSouborZalohyNaKole,
  vytvoritZalohuDokumentuNaKole,
} from "./sit";
import {
  spustitZkouskuZalohyNaKole,
  type VysledekZkouskyZalohyNaKole,
} from "./zkouska";

function zastaveno(zaver: string): VysledekZkouskyZalohyNaKole {
  return {
    vysledek: "zastaveno",
    zaver,
    skutecnyStav: "Zkouška se nespustila.",
    kroky: [],
  };
}

/** Jednorázové spuštění praktické zkoušky. Chrání ho stejné přihlášení jako administraci. */
export async function spustitZkouskuZalohyAkce(): Promise<VysledekZkouskyZalohyNaKole> {
  if (!(await jeAdminPrihlasen())) {
    return zastaveno("Nejste přihlášeni. Nic nebylo zapsáno.");
  }
  if (!jeNaKoleTestovaciBeh()) {
    return zastaveno("Tohle není testovací náhled větve na-kole-etapa-1. Nic nebylo zapsáno.");
  }

  return spustitZkouskuZalohyNaKole({
    nacist: nacistUlozenyNaKoleDokument,
    ulozitPrikaz: ulozitNaKolePrikaz,
    vytvoritZalohu: vytvoritZalohuDokumentuNaKole,
    stahnoutZalohu: stahnoutSouborZalohyNaKole,
    obnovit: (vstup) => obnovitDokumentNaKoleZeZalohy(vstup),
    smazatZalohu: smazatJednuZalohuNaKole,
  });
}
