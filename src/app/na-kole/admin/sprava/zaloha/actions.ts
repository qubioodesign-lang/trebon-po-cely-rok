"use server";

import { revalidatePath } from "next/cache";
import {
  NA_KOLE_HLASKA_HISTORIE_VYPRADZNENA,
  textOdmitnutiVyprazdneni,
} from "@/lib/na-kole/historie/archiv";
import { vyprazdnitNaKoleHistorii } from "@/lib/na-kole/historie/blob";

export type VysledekVyprazdneniAkce =
  | { uspech: true; hlaska: string }
  | { uspech: false; hlaska: string };

/** Vyprázdní jen staženou verzi na-kole/historie.json. Jiný soubor nemění. */
export async function vyprazdnitNaKoleHistoriiAkce(dukaz: string): Promise<VysledekVyprazdneniAkce> {
  const vysledek = await vyprazdnitNaKoleHistorii(dukaz);
  if (vysledek.stav === "vyprzdneno") {
    revalidatePath("/na-kole/admin/sprava/zaloha");
    return { uspech: true, hlaska: NA_KOLE_HLASKA_HISTORIE_VYPRADZNENA };
  }
  return { uspech: false, hlaska: textOdmitnutiVyprazdneni(vysledek.duvod) };
}
