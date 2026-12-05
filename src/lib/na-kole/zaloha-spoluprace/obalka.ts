import { validovatSpolupraci } from "@/lib/na-kole/spoluprace/validace";
import type { SpolupraceDokument } from "@/lib/na-kole/spoluprace/typy";

/**
 * Samostatný soubor zálohy spolupráce.
 * Není to živý dokument spolupráce, záloha zastávek ani Učení.
 */

export const VERZE_ZALOHY_SPOLUPRACE = 1;
export const PREFIX_ZALOH_SPOLUPRACE = "na-kole/zalohy-spoluprace/";

const VZOR_ID = /^[0-9]{8}T[0-9]{9}Z-[a-z0-9]{8}$/;
const VZOR_CASU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const KLICE_OBALKY = new Set(["verzeZalohy", "vytvoreno", "dokument"]);

export const ZALOHA_SPOLUPRACE_HLASKY = {
  vytvorena: "Záloha spolupráce je uložená a ověřená.",
  neexistuje: "Dokument spolupráce neexistuje. Náhradní prázdná záloha nevznikla.",
  neplatnyDokument: "Dokument spolupráce je neplatný. Záloha nevznikla.",
  nedostupne: "Dokument spolupráce se nepodařilo načíst. Záloha nevznikla.",
  nepotvrzena: "Uložení zálohy spolupráce se nepodařilo potvrdit.",
  selhala: "Zálohu spolupráce se nepodařilo uložit. Starší záloha zůstala nedotčená.",
  seznam: "Seznam záloh spolupráce je načtený.",
  seznamNedostupny: "Seznam záloh spolupráce se nepodařilo načíst.",
  soubor: "Soubor zálohy spolupráce je připravený ke stažení.",
  chybi: "Vybraná záloha spolupráce neexistuje.",
  poskozena: "Záloha spolupráce je poškozená. Nebyla použitá.",
  nekompatibilniVerze: "Verze zálohy spolupráce není kompatibilní. Nebyla použitá.",
  neplatneId: "Identifikátor zálohy je neplatný. Nic nebylo změněno.",
  smazano: "Vybraná záloha spolupráce je smazaná.",
  smazaniNepotvrzeno: "Smazání zálohy spolupráce se nepodařilo potvrdit.",
  smazaniSelhalo: "Zálohu spolupráce se nepodařilo smazat.",
  neprihlaseno: "Přihlášení správce je nutné. Nic nebylo změněno.",
  mimoTest: "Záloha spolupráce je dostupná jen v testovacím běhu. Nic nebylo změněno.",
  vyzadujePotvrzeni: "Obnova čeká na výslovné potvrzení. Nic nebylo přepsáno.",
  zivyNedostupny: "Živý dokument spolupráce se nepodařilo načíst. Obnova neproběhla.",
  zivyNeplatny: "Živý dokument spolupráce je poškozený. Obnova neproběhla.",
  zivyChybi: "Dokument spolupráce neexistuje. Běžná obnova nic nezapsala a starý odkaz nezapnula.",
  mistaNedostupna: "Zastávky se nepodařilo načíst. Obnova neproběhla.",
  mistaNeplatna: "Dokument zastávek je poškozený. Obnova neproběhla.",
  bezpecnostSelhala: "Bezpečnostní zálohu se nepodařilo ověřit. Obnova neproběhla.",
  konflikt: "Spolupráce se mezitím změnila. Obnova byla zastavena. Posouzení je třeba zopakovat.",
  obnovaSelhala: "Obnovu se nepodařilo uložit. Nebyla označená za úspěšnou.",
  obnovaNepotvrzena: "Výsledek obnovy se nepodařilo potvrdit. Nebyl označen za úspěšný.",
  neshoda: "Dokument po obnově neodpovídá bezpečnému výsledku. Obnova není úspěšná.",
  obnoveno: "Obnova spolupráce je ověřená.",
  bezeZmeny: "Obnova nic nepřepsala. Novější údaje a zneplatněné odkazy zůstaly.",
  jinyObsah: "Vybraná záloha nesouhlasí s potvrzením. Obnova neproběhla.",
  zalohaNedostupna: "Vybranou zálohu se nepodařilo načíst. Obnova neproběhla.",
} as const;

export type ZalohaSpoluprace = {
  verzeZalohy: typeof VERZE_ZALOHY_SPOLUPRACE;
  vytvoreno: string;
  dokument: SpolupraceDokument;
};

export type VysledekValidaceZalohySpoluprace =
  | { ok: true; zaloha: ZalohaSpoluprace }
  | { ok: false; duvod: "poskozena" | "nekompatibilniVerze" };

export function jeIdZalohySpoluprace(id: string): boolean {
  return VZOR_ID.test(id);
}

/** Cesta jen pro přesné id. Mimo předponu záloh spolupráce se cesta nesestaví. */
export function cestaZalohySpoluprace(id: string): string | null {
  if (!jeIdZalohySpoluprace(id)) return null;
  return `${PREFIX_ZALOH_SPOLUPRACE}${id}.json`;
}

export function idZCestyZalohySpoluprace(pathname: string): string | null {
  if (!pathname.startsWith(PREFIX_ZALOH_SPOLUPRACE) || !pathname.endsWith(".json")) return null;
  const id = pathname.slice(PREFIX_ZALOH_SPOLUPRACE.length, -".json".length);
  return jeIdZalohySpoluprace(id) ? id : null;
}

export function nazevSouboruZalohySpoluprace(id: string): string | null {
  if (!jeIdZalohySpoluprace(id)) return null;
  return `na-kole-spoluprace-zaloha-${id}.json`;
}

export function sestavitIdZalohySpoluprace(cas: Date, nahoda: string): string | null {
  if (!(cas instanceof Date) || Number.isNaN(cas.getTime())) return null;
  if (!/^[a-z0-9]{8}$/.test(nahoda)) return null;
  const id = `${cas.toISOString().replace(/[-:.]/g, "")}-${nahoda}`;
  return jeIdZalohySpoluprace(id) ? id : null;
}

export function serializovatZalohuSpoluprace(zaloha: ZalohaSpoluprace): string {
  return JSON.stringify({
    verzeZalohy: zaloha.verzeZalohy,
    vytvoreno: zaloha.vytvoreno,
    dokument: zaloha.dokument,
  });
}

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

/** Ověření souboru bez úložiště. Poškozený soubor se za zálohu nepokládá. */
export function validovatSouborZalohySpoluprace(text: string): VysledekValidaceZalohySpoluprace {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, duvod: "poskozena" };
  }
  if (!jeObjekt(parsed)) return { ok: false, duvod: "poskozena" };
  const klice = Object.keys(parsed);
  if (klice.length !== KLICE_OBALKY.size || klice.some((klic) => !KLICE_OBALKY.has(klic))) {
    return { ok: false, duvod: "poskozena" };
  }

  const verze = parsed.verzeZalohy;
  if (typeof verze !== "number" || !Number.isInteger(verze)) {
    return { ok: false, duvod: "poskozena" };
  }
  if (verze !== VERZE_ZALOHY_SPOLUPRACE) {
    return { ok: false, duvod: "nekompatibilniVerze" };
  }

  if (typeof parsed.vytvoreno !== "string" || !VZOR_CASU.test(parsed.vytvoreno)) {
    return { ok: false, duvod: "poskozena" };
  }
  const cas = new Date(parsed.vytvoreno);
  if (Number.isNaN(cas.getTime()) || cas.toISOString() !== parsed.vytvoreno) {
    return { ok: false, duvod: "poskozena" };
  }

  const dokument = validovatSpolupraci(parsed.dokument);
  if (!dokument.ok) return { ok: false, duvod: "poskozena" };

  return {
    ok: true,
    zaloha: {
      verzeZalohy: VERZE_ZALOHY_SPOLUPRACE,
      vytvoreno: parsed.vytvoreno,
      dokument: dokument.dokument,
    },
  };
}
