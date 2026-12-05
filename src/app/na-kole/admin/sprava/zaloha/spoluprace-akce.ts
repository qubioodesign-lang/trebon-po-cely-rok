"use server";

import { revalidatePath } from "next/cache";
import { ZALOHA_SPOLUPRACE_HLASKY } from "@/lib/na-kole/zaloha-spoluprace/obalka";
import {
  obnovitSouborZalohySpoluprace,
  obnovitSouborZalohySpolupraceZeSouboru,
  pripravitSouborZalohySpoluprace,
  pripravitSouborZalohySpolupraceZeSouboru,
  smazatJednuZalohuSpoluprace,
  vytvoritSouborZalohySpoluprace,
} from "@/lib/na-kole/zaloha-spoluprace/sit";

export type VysledekZalohySpolupraceAkce = { ok: boolean; hlaska: string };

export type PripravaObnovySpolupraceAkce =
  | {
      ok: true;
      vytvoreno: string;
      vety: string[];
      otisk: string;
      znacka: string;
      znackaMist: string;
    }
  | { ok: false; hlaska: string };

const MEZ_TEXTU_SOUBORU = 1_500_000;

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

export async function pripravitObnovuZalohySpolupraceAkce(id: string): Promise<PripravaObnovySpolupraceAkce> {
  const vysledek = await pripravitSouborZalohySpoluprace(id);
  if (vysledek.stav !== "pripraveno") return { ok: false, hlaska: vysledek.hlaska };
  return {
    ok: true,
    vytvoreno: vysledek.vytvoreno,
    vety: [...vysledek.prehled.vety],
    otisk: vysledek.otisk,
    znacka: vysledek.znacka,
    znackaMist: vysledek.znackaMist,
  };
}

export async function pripravitObnovuSpolupraceZeSouboruAkce(text: string): Promise<PripravaObnovySpolupraceAkce> {
  if (typeof text !== "string" || text.length === 0 || text.length > MEZ_TEXTU_SOUBORU) {
    return { ok: false, hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  const vysledek = await pripravitSouborZalohySpolupraceZeSouboru(text);
  if (vysledek.stav !== "pripraveno") return { ok: false, hlaska: vysledek.hlaska };
  return {
    ok: true,
    vytvoreno: vysledek.vytvoreno,
    vety: [...vysledek.prehled.vety],
    otisk: vysledek.otisk,
    znacka: vysledek.znacka,
    znackaMist: vysledek.znackaMist,
  };
}

export async function obnovitZalohuSpolupraceAkce(vstup: {
  id: string;
  otisk: string;
  znacka: string;
  znackaMist: string;
}): Promise<VysledekZalohySpolupraceAkce> {
  const vysledek = await obnovitSouborZalohySpoluprace({
    id: vstup.id,
    potvrzeni: true,
    ocekavanaZnacka: vstup.znacka,
    ocekavanaZnackaMist: vstup.znackaMist,
    otisk: vstup.otisk,
  });
  if (vysledek.stav === "obnoveno" || vysledek.stav === "bezeZmeny") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}

export async function obnovitSpolupraciZeSouboruAkce(vstup: {
  text: string;
  otisk: string;
  znacka: string;
  znackaMist: string;
}): Promise<VysledekZalohySpolupraceAkce> {
  const vysledek = await obnovitSouborZalohySpolupraceZeSouboru({
    text: vstup.text,
    potvrzeni: true,
    ocekavanaZnacka: vstup.znacka,
    ocekavanaZnackaMist: vstup.znackaMist,
    otisk: vstup.otisk,
  });
  if (vysledek.stav === "obnoveno" || vysledek.stav === "bezeZmeny") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}
