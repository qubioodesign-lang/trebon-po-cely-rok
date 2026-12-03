import { validovatNaKoleDokument, type NaKoleDokument } from "@/lib/na-kole/model";

/**
 * Samostatný soubor zálohy NA KOLE.
 * Není to živý dokument a nejsou v něm kulturní data, hesla ani tokeny.
 */

export const NA_KOLE_VERZE_ZALOHY = 1;
export const NA_KOLE_PREFIX_ZALOH = "na-kole/zalohy/";
export const ID_BEZPECNOSTNI_ZALOHY_UKLIDU = "20261202T134942441Z-c8df4177";

const VZOR_ID = /^[0-9]{8}T[0-9]{9}Z-[a-z0-9]{8}$/;
const VZOR_CASU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const KLICE_OBALKY = new Set(["verzeZalohy", "vytvoreno", "dokument"]);

export const NA_KOLE_ZALOHA_HLASKY = {
  vytvorena: "Záloha je uložená a ověřená.",
  neexistuje: "Dokument neexistuje. Náhradní prázdná záloha nevznikla.",
  neplatnyDokument: "Dokument je neplatný. Záloha nevznikla.",
  nedostupne: "Dokument se nepodařilo načíst. Záloha nevznikla.",
  zalohaNedostupna: "Vybranou zálohu se nepodařilo načíst. Obnova neproběhla.",
  nepotvrzena: "Uložení zálohy se nepodařilo potvrdit.",
  selhala: "Zálohu se nepodařilo uložit. Starší záloha zůstala nedotčená.",
  seznam: "Seznam záloh je načtený.",
  seznamNedostupny: "Seznam záloh se nepodařilo načíst.",
  soubor: "Soubor zálohy je připravený ke stažení.",
  chybi: "Vybraná záloha neexistuje.",
  poskozena: "Záloha je poškozená. Nebyla použitá.",
  nekompatibilniVerze: "Verze zálohy není kompatibilní. Nebyla použitá.",
  neplatneId: "Identifikátor zálohy je neplatný. Nic nebylo změněno.",
  smazano: "Vybraná záloha je smazaná.",
  smazaniNepotvrzeno: "Smazání zálohy se nepodařilo potvrdit.",
  smazaniSelhalo: "Zálohu se nepodařilo smazat.",
  neprihlaseno: "Přihlášení správce je nutné. Nic nebylo změněno.",
  mimoTest: "Zálohy NA KOLE jsou dostupné jen v testovacím běhu. Nic nebylo změněno.",
  vyzadujePotvrzeni: "Obnova čeká na výslovné potvrzení. Nic nebylo přepsáno.",
  zivyNedostupny: "Živý dokument se nepodařilo načíst. Obnova neproběhla.",
  zivyNeplatny: "Živý dokument je neplatný. Obnova neproběhla.",
  zivyChybi: "Živý dokument neexistuje. Obnova neproběhla.",
  bezpecnostSelhala: "Bezpečnostní zálohu se nepodařilo ověřit. Obnova neproběhla.",
  konflikt: "Živý dokument se mezitím změnil. Obnova byla zastavena.",
  obnovaSelhala: "Obnovu se nepodařilo uložit. Nebyla označená za úspěšnou.",
  obnovaNepotvrzena: "Výsledek obnovy se nepodařilo potvrdit. Nebyl označen za úspěšný.",
  neshoda: "Dokument po obnově neodpovídá vybrané záloze. Obnova není úspěšná.",
  obnoveno: "Obnova je ověřená. Dokument odpovídá vybrané záloze.",
  jinyObsah: "Vybraná záloha nesouhlasí s potvrzením. Obnova neproběhla.",
} as const;

export type NaKoleZaloha = {
  verzeZalohy: typeof NA_KOLE_VERZE_ZALOHY;
  vytvoreno: string;
  dokument: NaKoleDokument;
};

export type VysledekValidaceZalohy =
  | { ok: true; zaloha: NaKoleZaloha }
  | { ok: false; duvod: "poskozena" | "nekompatibilniVerze" };

export function jeIdZalohyNaKole(id: string): boolean {
  return VZOR_ID.test(id);
}

/** Cesta jen pro přesné id. Mimo předponu záloh se cesta nesestaví. */
export function cestaZalohyNaKole(id: string): string | null {
  if (!jeIdZalohyNaKole(id)) return null;
  return `${NA_KOLE_PREFIX_ZALOH}${id}.json`;
}

export function idZCestyZalohy(pathname: string): string | null {
  if (!pathname.startsWith(NA_KOLE_PREFIX_ZALOH) || !pathname.endsWith(".json")) return null;
  const id = pathname.slice(NA_KOLE_PREFIX_ZALOH.length, -".json".length);
  return jeIdZalohyNaKole(id) ? id : null;
}

export function nazevSouboruZalohy(id: string): string | null {
  if (!jeIdZalohyNaKole(id)) return null;
  return `na-kole-zaloha-${id}.json`;
}

export function sestavitIdZalohy(cas: Date, nahoda: string): string | null {
  if (!(cas instanceof Date) || Number.isNaN(cas.getTime())) return null;
  if (!/^[a-z0-9]{8}$/.test(nahoda)) return null;
  const id = `${cas.toISOString().replace(/[-:.]/g, "")}-${nahoda}`;
  return jeIdZalohyNaKole(id) ? id : null;
}

export function serializovatZalohu(zaloha: NaKoleZaloha): string {
  return JSON.stringify({
    verzeZalohy: zaloha.verzeZalohy,
    vytvoreno: zaloha.vytvoreno,
    dokument: zaloha.dokument,
  });
}

/** Otisk přesného obsahu, na který se váže potvrzení obnovy. */
export function otiskZalohy(zaloha: NaKoleZaloha): string {
  return serializovatZalohu(zaloha);
}

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

/** Ověření souboru bez úložiště. Hodí se i pro budoucí přenos mimo současný Blob. */
export function validovatSouborZalohy(text: string): VysledekValidaceZalohy {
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
  if (verze !== NA_KOLE_VERZE_ZALOHY) {
    return { ok: false, duvod: "nekompatibilniVerze" };
  }

  if (typeof parsed.vytvoreno !== "string" || !VZOR_CASU.test(parsed.vytvoreno)) {
    return { ok: false, duvod: "poskozena" };
  }
  const cas = new Date(parsed.vytvoreno);
  if (Number.isNaN(cas.getTime()) || cas.toISOString() !== parsed.vytvoreno) {
    return { ok: false, duvod: "poskozena" };
  }

  if (jeObjekt(parsed.dokument) && "verze" in parsed.dokument && parsed.dokument.verze !== 1) {
    return { ok: false, duvod: "nekompatibilniVerze" };
  }

  const dokument = validovatNaKoleDokument(parsed.dokument);
  if (!dokument.ok) return { ok: false, duvod: "poskozena" };

  return {
    ok: true,
    zaloha: {
      verzeZalohy: NA_KOLE_VERZE_ZALOHY,
      vytvoreno: parsed.vytvoreno,
      dokument: dokument.dokument,
    },
  };
}
