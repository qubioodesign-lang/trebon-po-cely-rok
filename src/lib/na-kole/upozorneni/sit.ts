import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jenProSpravce, type OdmitnutyPristupAdmin } from "@/lib/na-kole/admin/pristup";
import { jeNaKoleTestovaciBeh, prostrediNaKole } from "@/lib/na-kole/pojistka-blob";
import { vytvoritBlobUpozorneniProSpravu } from "./blob";
import {
  terminProVypocet,
  ulozitTermin,
  type CteniUpozorneni,
  type TerminProVypocet,
  type VysledekUlozeniTerminu,
} from "./smycka";

const MIMO_TEST = "Nastavení upozornění NA KOLE je dostupné jen v testovacím náhledu. Nic nebylo uloženo.";

type MimoTest = { stav: "nedostupne"; hlaska: string };

async function vPovolenemBehu<T>(operace: () => Promise<T>): Promise<T | OdmitnutyPristupAdmin | MimoTest> {
  return jenProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") {
      return { stav: "nedostupne", hlaska: MIMO_TEST };
    }
    return operace();
  });
}

export async function nacistUpozorneniProSpravu(): Promise<CteniUpozorneni | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(async () => {
    const cteni = await vytvoritBlobUpozorneniProSpravu().nacist();
    return cteni;
  });
}

export async function terminUpozorneniProSpravu(): Promise<TerminProVypocet | OdmitnutyPristupAdmin | MimoTest> {
  const cteni = await nacistUpozorneniProSpravu();
  if (cteni.stav === "odmitnuto" || "hlaska" in cteni) return cteni;
  return terminProVypocet(cteni);
}

export async function ulozitTerminProSpravu(
  mesic: number,
  den: number,
  ocekavanyEtag: string | null,
): Promise<VysledekUlozeniTerminu | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(() => ulozitTermin(vytvoritBlobUpozorneniProSpravu(), mesic, den, ocekavanyEtag));
}
