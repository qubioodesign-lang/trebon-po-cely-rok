"use server";

import { revalidatePath } from "next/cache";
import { NA_KOLE_ZALOHA_HLASKY, otiskZalohy, validovatSouborZalohy } from "@/lib/na-kole/zaloha/obalka";
import {
  nacistZnackuZivehoDokumentuNaKole,
  obnovitDokumentNaKoleZeSouboru,
  obnovitDokumentNaKoleZeZalohy,
  smazatJednuZalohuNaKole,
  stahnoutSouborZalohyNaKole,
  vytvoritZalohuDokumentuNaKole,
} from "@/lib/na-kole/zaloha/sit";

export type VysledekZalohyAkce = { ok: boolean; hlaska: string };

export type PripravaObnovyZalohy =
  | { ok: true; vytvoreno: string; pocetMist: number; otisk: string; znacka: string }
  | { ok: false; hlaska: string };

const MEZ_TEXTU_SOUBORU = 1_500_000;

function obnovitZobrazeni() {
  revalidatePath("/na-kole/admin/sprava/zaloha");
  revalidatePath("/na-kole/admin/sprava/mista");
  revalidatePath("/na-kole");
}

export async function vytvoritZalohuAkce(): Promise<VysledekZalohyAkce> {
  const vysledek = await vytvoritZalohuDokumentuNaKole();
  if (vysledek.stav === "vytvorena") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}

export async function pripravitObnovuZalohyAkce(id: string): Promise<PripravaObnovyZalohy> {
  const [soubor, znacka] = await Promise.all([
    stahnoutSouborZalohyNaKole(id),
    nacistZnackuZivehoDokumentuNaKole(),
  ]);
  if (soubor.stav !== "soubor") return { ok: false, hlaska: soubor.hlaska };
  if (znacka.stav !== "platny") return { ok: false, hlaska: znacka.hlaska };
  return {
    ok: true,
    vytvoreno: soubor.zaloha.vytvoreno,
    pocetMist: soubor.zaloha.dokument.mista.length,
    otisk: otiskZalohy(soubor.zaloha),
    znacka: znacka.znacka,
  };
}

/** Soubor se jen ověří. Do online záloh se neukládá. */
export async function pripravitObnovuZeSouboruAkce(text: string): Promise<PripravaObnovyZalohy> {
  if (typeof text !== "string" || text.length === 0 || text.length > MEZ_TEXTU_SOUBORU) {
    return { ok: false, hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
  }
  const validace = validovatSouborZalohy(text);
  if (!validace.ok) {
    return {
      ok: false,
      hlaska:
        validace.duvod === "nekompatibilniVerze"
          ? NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze
          : NA_KOLE_ZALOHA_HLASKY.poskozena,
    };
  }
  const znacka = await nacistZnackuZivehoDokumentuNaKole();
  if (znacka.stav !== "platny") return { ok: false, hlaska: znacka.hlaska };
  return {
    ok: true,
    vytvoreno: validace.zaloha.vytvoreno,
    pocetMist: validace.zaloha.dokument.mista.length,
    otisk: otiskZalohy(validace.zaloha),
    znacka: znacka.znacka,
  };
}

export async function obnovitZalohuAkce(vstup: {
  id: string;
  otisk: string;
  znacka: string;
}): Promise<VysledekZalohyAkce> {
  const vysledek = await obnovitDokumentNaKoleZeZalohy({
    id: vstup.id,
    potvrzeni: true,
    ocekavanaZnacka: vstup.znacka,
    otisk: vstup.otisk,
  });
  if (vysledek.stav === "obnoveno") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}

/** Obnova souboru nevytváří jeho další online kopii. */
export async function obnovitZalohuZeSouboruAkce(vstup: {
  text: string;
  otisk: string;
  znacka: string;
}): Promise<VysledekZalohyAkce> {
  const vysledek = await obnovitDokumentNaKoleZeSouboru({
    text: vstup.text,
    potvrzeni: true,
    ocekavanaZnacka: vstup.znacka,
    otisk: vstup.otisk,
  });
  if (vysledek.stav === "obnoveno") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}

export async function odstranitZalohuAkce(id: string): Promise<VysledekZalohyAkce> {
  const vysledek = await smazatJednuZalohuNaKole(id);
  if (vysledek.stav === "smazano") {
    obnovitZobrazeni();
    return { ok: true, hlaska: vysledek.hlaska };
  }
  return { ok: false, hlaska: vysledek.hlaska };
}
