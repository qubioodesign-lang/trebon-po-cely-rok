import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import {
  nacistSeznamZalohDokumentuNaKole,
  nacistZivyDokumentNaKole,
  overitAbsenciZalohyNaKole,
  smazatJednuZalohuNaKole,
  stahnoutSouborZalohyNaKole,
} from "./sit";
import { spustitUklidBezpecnostniZalohy, type VysledekUkliduZalohy } from "./uklid";

function zastaveno(zaver: string): VysledekUkliduZalohy {
  return {
    vysledek: "zastaveno",
    zaver,
    skutecnyStav: "Úklid se nespustil.",
    kroky: [],
  };
}

/** Smaže jen určenou bezpečnostní zálohu. Chrání ho stejné přihlášení jako administraci. */
export async function spustitUklidZalohyAkce(): Promise<VysledekUkliduZalohy> {
  if (!(await jeAdminPrihlasen())) {
    return zastaveno("Nejste přihlášeni. Nic nebylo smazáno.");
  }
  if (!jeNaKoleTestovaciBeh()) {
    return zastaveno("Tohle není testovací náhled větve na-kole-etapa-1. Nic nebylo smazáno.");
  }

  return spustitUklidBezpecnostniZalohy({
    nacist: nacistZivyDokumentNaKole,
    seznam: nacistSeznamZalohDokumentuNaKole,
    stahnout: stahnoutSouborZalohyNaKole,
    smazat: smazatJednuZalohuNaKole,
    overitAbsenci: overitAbsenciZalohyNaKole,
  });
}
