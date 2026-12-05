"use server";

import { revalidatePath } from "next/cache";
import {
  smazatJednuZalohuSpoluprace,
  vytvoritSouborZalohySpoluprace,
} from "@/lib/na-kole/zaloha-spoluprace/sit";

export type VysledekZalohySpolupraceAkce = { ok: boolean; hlaska: string };

function obnovitZobrazeni() {
  revalidatePath("/na-kole/admin/sprava/zaloha");
}

export async function vytvoritZalohuSpolupraceAkce(): Promise<VysledekZalohySpolupraceAkce> {
  const vysledek = await vytvoritSouborZalohySpoluprace();
  if (vysledek.stav === "vytvorena") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}

export async function smazatZalohuSpolupraceAkce(id: string): Promise<VysledekZalohySpolupraceAkce> {
  const vysledek = await smazatJednuZalohuSpoluprace(id);
  if (vysledek.stav === "smazano") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}
