import { stejnaSpoluprace } from "@/lib/na-kole/spoluprace/prikazy";
import type { SpolupraceDokument } from "@/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "@/lib/na-kole/spoluprace/validace";
import {
  jeIdZalohySpoluprace,
  nazevSouboruZalohySpoluprace,
  serializovatZalohuSpoluprace,
  sestavitIdZalohySpoluprace,
  validovatSouborZalohySpoluprace,
  VERZE_ZALOHY_SPOLUPRACE,
  ZALOHA_SPOLUPRACE_HLASKY,
  type ZalohaSpoluprace,
} from "./obalka";

/**
 * Vytvoření, seznam, stažení a smazání zálohy spolupráce.
 * Modul sám na síť nesahá a živý dokument nezapisuje.
 * Úspěch vytvoření hlásí až po shodě uloženého textu.
 */

const POCET_ID = 3;

export type NacteniZiveSpoluprace =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: SpolupraceDokument }
  | { stav: "neplatny" }
  | { stav: "nedostupne" };

export type VysledekZapisuZalohySpoluprace =
  | { stav: "ulozeno" }
  | { stav: "obsazeno" }
  | { stav: "nejiste" }
  | { stav: "selhalo" };

export type VysledekCteniZalohySpoluprace =
  | { stav: "nacteno"; text: string }
  | { stav: "chybi" }
  | { stav: "nedostupne" };

export type ZalohaSpolupraceIo = {
  nacistZivy: () => Promise<NacteniZiveSpoluprace>;
  nacistZalohu: (id: string) => Promise<VysledekCteniZalohySpoluprace>;
  ulozitZalohu: (id: string, text: string) => Promise<VysledekZapisuZalohySpoluprace>;
  seznamId: () => Promise<{ stav: "nacteno"; id: readonly string[] } | { stav: "nedostupne" }>;
  smazatZalohu: (id: string) => Promise<{ stav: "smazano" } | { stav: "chybi" } | { stav: "selhalo" }>;
};

export type ZdrojeZalohySpoluprace = {
  cas: () => Date;
  nahoda: () => string;
};

export type VysledekVytvoreniZalohySpoluprace =
  | {
      stav: "vytvorena";
      id: string;
      vytvoreno: string;
      dokument: SpolupraceDokument;
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.vytvorena;
    }
  | { stav: "neexistuje"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neexistuje }
  | { stav: "neplatnyDokument"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatnyDokument }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nedostupne }
  | { stav: "nepotvrzena"; id: string; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nepotvrzena }
  | { stav: "selhala"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.selhala };

export type PolozkaSeznamuZalohySpoluprace =
  | {
      id: string;
      stav: "platna";
      vytvoreno: string;
      pocetZastavek: number;
      velikostBajtu: number;
    }
  | { id: string; stav: "neplatna" }
  | { id: string; stav: "nekompatibilni" }
  | { id: string; stav: "neoverena" };

export type VysledekSeznamuZalohSpoluprace =
  | {
      stav: "nacteno";
      polozky: readonly PolozkaSeznamuZalohySpoluprace[];
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.seznam;
    }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };

export type VysledekStazeniZalohySpoluprace =
  | {
      stav: "soubor";
      id: string;
      nazev: string;
      obsah: string;
      zaloha: ZalohaSpoluprace;
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.soubor;
    }
  | { stav: "neplatneId"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.chybi }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nedostupne }
  | { stav: "poskozena"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.poskozena }
  | { stav: "nekompatibilniVerze"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze };

export type VysledekSmazaniZalohySpoluprace =
  | { stav: "smazano"; id: string; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazano }
  | { stav: "neplatneId"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.chybi }
  | { stav: "selhalo"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo }
  | { stav: "nepotvrzeno"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };

type UlozenaObalka =
  | { stav: "vytvorena"; id: string; zaloha: ZalohaSpoluprace }
  | { stav: "nepotvrzena"; id: string }
  | { stav: "selhala" };

function kopie<T>(hodnota: T): T {
  return JSON.parse(JSON.stringify(hodnota)) as T;
}

async function nacistZivy(io: ZalohaSpolupraceIo): Promise<NacteniZiveSpoluprace> {
  try {
    return await io.nacistZivy();
  } catch {
    return { stav: "nedostupne" };
  }
}

async function shodaTextu(
  io: ZalohaSpolupraceIo,
  id: string,
  text: string,
): Promise<"shoda" | "jiny" | "chybi" | "nelze"> {
  try {
    const cteni = await io.nacistZalohu(id);
    if (cteni.stav === "nedostupne") return "nelze";
    if (cteni.stav === "chybi") return "chybi";
    return cteni.text === text ? "shoda" : "jiny";
  } catch {
    return "nelze";
  }
}

async function ulozitOverenouZalohu(
  io: ZalohaSpolupraceIo,
  dokument: SpolupraceDokument,
  zdroje: ZdrojeZalohySpoluprace,
): Promise<UlozenaObalka> {
  const validace = validovatSpolupraci(kopie(dokument));
  if (!validace.ok) return { stav: "selhala" };
  if (!stejnaSpoluprace(validace.dokument, dokument)) return { stav: "selhala" };

  const pouzite = new Set<string>();
  for (let pokus = 0; pokus < POCET_ID; pokus += 1) {
    let cas: Date;
    let nahoda: string;
    try {
      cas = zdroje.cas();
      nahoda = zdroje.nahoda();
    } catch {
      return { stav: "selhala" };
    }
    const id = sestavitIdZalohySpoluprace(cas, nahoda);
    if (!id || pouzite.has(id)) continue;
    pouzite.add(id);

    const zaloha: ZalohaSpoluprace = {
      verzeZalohy: VERZE_ZALOHY_SPOLUPRACE,
      vytvoreno: cas.toISOString(),
      dokument: validace.dokument,
    };
    const text = serializovatZalohuSpoluprace(zaloha);
    let zapis: VysledekZapisuZalohySpoluprace;
    try {
      zapis = await io.ulozitZalohu(id, text);
    } catch {
      return { stav: "nepotvrzena", id };
    }
    if (zapis.stav === "obsazeno") continue;
    if (zapis.stav === "selhalo") return { stav: "selhala" };

    const shoda = await shodaTextu(io, id, text);
    if (shoda === "shoda") return { stav: "vytvorena", id, zaloha };
    return { stav: "nepotvrzena", id };
  }
  return { stav: "selhala" };
}

/** Záloha vznikne jen z aktuálního platného dokumentu. Prázdná náhrada se nezakládá. */
export async function vytvoritZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  zdroje: ZdrojeZalohySpoluprace,
): Promise<VysledekVytvoreniZalohySpoluprace> {
  const nacteni = await nacistZivy(io);
  if (nacteni.stav === "neexistuje") {
    return { stav: "neexistuje", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neexistuje };
  }
  if (nacteni.stav === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatnyDokument };
  }
  if (nacteni.stav !== "platny") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }

  const ulozeni = await ulozitOverenouZalohu(io, nacteni.dokument, zdroje);
  if (ulozeni.stav === "vytvorena") {
    return {
      stav: "vytvorena",
      id: ulozeni.id,
      vytvoreno: ulozeni.zaloha.vytvoreno,
      dokument: kopie(ulozeni.zaloha.dokument),
      hlaska: ZALOHA_SPOLUPRACE_HLASKY.vytvorena,
    };
  }
  if (ulozeni.stav === "nepotvrzena") {
    return { stav: "nepotvrzena", id: ulozeni.id, hlaska: ZALOHA_SPOLUPRACE_HLASKY.nepotvrzena };
  }
  return { stav: "selhala", hlaska: ZALOHA_SPOLUPRACE_HLASKY.selhala };
}

export async function nacistSeznamZalohSpoluprace(
  io: ZalohaSpolupraceIo,
): Promise<VysledekSeznamuZalohSpoluprace> {
  let seznam: Awaited<ReturnType<ZalohaSpolupraceIo["seznamId"]>>;
  try {
    seznam = await io.seznamId();
  } catch {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };
  }
  if (seznam.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };
  }

  const polozky: PolozkaSeznamuZalohySpoluprace[] = [];
  for (const id of seznam.id) {
    if (!jeIdZalohySpoluprace(id)) continue;
    let cteni: VysledekCteniZalohySpoluprace;
    try {
      cteni = await io.nacistZalohu(id);
    } catch {
      cteni = { stav: "nedostupne" };
    }
    if (cteni.stav !== "nacteno") {
      polozky.push({ id, stav: "neoverena" });
      continue;
    }
    const validace = validovatSouborZalohySpoluprace(cteni.text);
    if (!validace.ok) {
      polozky.push({
        id,
        stav: validace.duvod === "nekompatibilniVerze" ? "nekompatibilni" : "neplatna",
      });
      continue;
    }
    polozky.push({
      id,
      stav: "platna",
      vytvoreno: validace.zaloha.vytvoreno,
      pocetZastavek: validace.zaloha.dokument.zaznamy.length,
      velikostBajtu: new TextEncoder().encode(cteni.text).length,
    });
  }

  polozky.sort((a, b) => {
    const casA = a.stav === "platna" ? a.vytvoreno : "";
    const casB = b.stav === "platna" ? b.vytvoreno : "";
    if (casA !== casB) return casB.localeCompare(casA);
    return b.id.localeCompare(a.id);
  });

  return { stav: "nacteno", polozky, hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznam };
}

export async function stahnoutZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  id: string,
): Promise<VysledekStazeniZalohySpoluprace> {
  if (!jeIdZalohySpoluprace(id)) {
    return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  }
  const nazev = nazevSouboruZalohySpoluprace(id);
  if (!nazev) return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };

  let cteni: VysledekCteniZalohySpoluprace;
  try {
    cteni = await io.nacistZalohu(id);
  } catch {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }
  if (cteni.stav === "chybi") return { stav: "chybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (cteni.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }

  const validace = validovatSouborZalohySpoluprace(cteni.text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze }
      : { stav: "poskozena", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  if (serializovatZalohuSpoluprace(validace.zaloha) !== cteni.text) {
    return { stav: "poskozena", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }

  return {
    stav: "soubor",
    id,
    nazev,
    obsah: cteni.text,
    zaloha: validace.zaloha,
    hlaska: ZALOHA_SPOLUPRACE_HLASKY.soubor,
  };
}

/** Smaže jednu určenou zálohu. Živý dokument ani ostatní zálohy nemění. */
export async function smazatZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  id: string,
): Promise<VysledekSmazaniZalohySpoluprace> {
  if (!jeIdZalohySpoluprace(id)) {
    return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  }
  let zapis: Awaited<ReturnType<ZalohaSpolupraceIo["smazatZalohu"]>>;
  try {
    zapis = await io.smazatZalohu(id);
  } catch {
    return { stav: "selhalo", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo };
  }
  if (zapis.stav === "chybi") return { stav: "chybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (zapis.stav !== "smazano") {
    return { stav: "selhalo", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo };
  }

  try {
    const cteni = await io.nacistZalohu(id);
    if (cteni.stav === "chybi") {
      return { stav: "smazano", id, hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazano };
    }
  } catch {
    return { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };
  }
  return { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };
}
