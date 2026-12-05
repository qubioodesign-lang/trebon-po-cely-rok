/**
 * Čistá validace dokumentu spolupráce.
 * Neznámý údaj odmítá, aby se při pozdějším rozšíření neztratil potichu.
 * Neplatný dokument se nesmí přepsat prázdným.
 */

import { jeNahodnyKlic } from "./nahoda";
import {
  SPOLUPRACE_MEZE,
  SPOLUPRACE_VERZE,
  type SpolupraceDokument,
  type SpolupraceOdkaz,
  type SpolupraceZaznam,
} from "./typy";

const VZOR_ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const VZOR_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const VZOR_CASU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const KLICE_DOKUMENTU = ["verze", "zaznamy"] as const;
const KLICE_ZAZNAMU = [
  "mistoId",
  "generace",
  "telefon",
  "poznamka",
  "overeniKontaktu",
  "odkazy",
] as const;
const VOLITELNY_KLIC_ZAZNAMU = "kontaktyUlozeny";
const KLICE_ODKAZU = ["identifikator", "generace", "stav", "vytvoreno", "zruseno"] as const;

export type SpolupraceVysledekValidace =
  | { ok: true; dokument: SpolupraceDokument }
  | { ok: false };

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

function maJenKlice(hodnota: Record<string, unknown>, klice: readonly string[]): boolean {
  const nalezene = Object.keys(hodnota);
  return nalezene.length === klice.length && klice.every((klic) => Object.hasOwn(hodnota, klic));
}

/** Povinné klíče musí být všechny. Čas kontaktu smí chybět kvůli starším dokumentům. */
function maKliceZaznamu(hodnota: Record<string, unknown>): boolean {
  if (!KLICE_ZAZNAMU.every((klic) => Object.hasOwn(hodnota, klic))) return false;
  return Object.keys(hodnota).every(
    (klic) => (KLICE_ZAZNAMU as readonly string[]).includes(klic) || klic === VOLITELNY_KLIC_ZAZNAMU,
  );
}

function maZakazanyZnak(text: string, povolitNovyRadek: boolean): boolean {
  for (const znak of text) {
    const kod = znak.charCodeAt(0);
    if (povolitNovyRadek && (kod === 10 || kod === 13)) continue;
    if (kod < 32 || kod === 127) return true;
  }
  return false;
}

export function jeCasSpoluprace(cas: string): boolean {
  if (!VZOR_CASU.test(cas)) return false;
  const datum = new Date(cas);
  if (Number.isNaN(datum.getTime())) return false;
  const kanon = datum.toISOString();
  return cas === kanon || cas === kanon.replace(".000Z", "Z");
}

export function jeDatumOvereni(hodnota: string): boolean {
  const nalez = VZOR_DATA.exec(hodnota);
  if (!nalez) return false;
  const rok = Number(nalez[1]);
  const mesic = Number(nalez[2]);
  const den = Number(nalez[3]);
  if (rok < 2000 || rok > 2100) return false;
  const kontrola = new Date(Date.UTC(rok, mesic - 1, den));
  return (
    kontrola.getUTCFullYear() === rok &&
    kontrola.getUTCMonth() === mesic - 1 &&
    kontrola.getUTCDate() === den
  );
}

export function jeIdMista(hodnota: string): boolean {
  return VZOR_ID.test(hodnota);
}

function cistText(
  hodnota: unknown,
  nejvic: number,
  povolitNovyRadek: boolean,
): string | null | undefined {
  if (hodnota === null) return null;
  if (typeof hodnota !== "string") return undefined;
  const text = hodnota.trim();
  if (text === "") return null;
  if (text.length > nejvic) return undefined;
  if (maZakazanyZnak(text, povolitNovyRadek)) return undefined;
  return text;
}

function cistOdkaz(hodnota: unknown): SpolupraceOdkaz | null {
  if (!jeObjekt(hodnota) || !maJenKlice(hodnota, KLICE_ODKAZU)) return null;
  if (typeof hodnota.identifikator !== "string" || !jeNahodnyKlic(hodnota.identifikator)) return null;
  if (typeof hodnota.generace !== "string" || !jeNahodnyKlic(hodnota.generace)) return null;
  if (hodnota.stav !== "platny" && hodnota.stav !== "neplatny") return null;
  if (typeof hodnota.vytvoreno !== "string" || !jeCasSpoluprace(hodnota.vytvoreno)) return null;
  const zruseno = hodnota.zruseno;
  if (hodnota.stav === "platny") {
    if (zruseno !== null) return null;
    return {
      identifikator: hodnota.identifikator,
      generace: hodnota.generace,
      stav: "platny",
      vytvoreno: hodnota.vytvoreno,
      zruseno: null,
    };
  }
  if (typeof zruseno !== "string" || !jeCasSpoluprace(zruseno)) return null;
  return {
    identifikator: hodnota.identifikator,
    generace: hodnota.generace,
    stav: "neplatny",
    vytvoreno: hodnota.vytvoreno,
    zruseno,
  };
}

function cistCasKontaktu(hodnota: unknown, jeUveden: boolean): string | null | undefined {
  if (!jeUveden || hodnota === null) return null;
  if (typeof hodnota !== "string" || !jeCasSpoluprace(hodnota)) return undefined;
  return hodnota;
}

function cistZaznam(hodnota: unknown): SpolupraceZaznam | null {
  if (!jeObjekt(hodnota) || !maKliceZaznamu(hodnota)) return null;
  if (typeof hodnota.mistoId !== "string" || !jeIdMista(hodnota.mistoId)) return null;
  if (typeof hodnota.generace !== "string" || !jeNahodnyKlic(hodnota.generace)) return null;
  const telefon = cistText(hodnota.telefon, SPOLUPRACE_MEZE.telefon, false);
  const poznamka = cistText(hodnota.poznamka, SPOLUPRACE_MEZE.poznamka, true);
  if (telefon === undefined || poznamka === undefined) return null;
  if (hodnota.overeniKontaktu !== null && typeof hodnota.overeniKontaktu !== "string") return null;
  if (typeof hodnota.overeniKontaktu === "string" && !jeDatumOvereni(hodnota.overeniKontaktu)) {
    return null;
  }
  if (!Array.isArray(hodnota.odkazy) || hodnota.odkazy.length > SPOLUPRACE_MEZE.odkazu) return null;
  const casKontaktu = cistCasKontaktu(hodnota.kontaktyUlozeny, Object.hasOwn(hodnota, VOLITELNY_KLIC_ZAZNAMU));
  if (casKontaktu === undefined) return null;
  const odkazy: SpolupraceOdkaz[] = [];
  for (const polozka of hodnota.odkazy) {
    const odkaz = cistOdkaz(polozka);
    if (!odkaz) return null;
    odkazy.push(odkaz);
  }
  return {
    mistoId: hodnota.mistoId,
    generace: hodnota.generace,
    telefon,
    poznamka,
    overeniKontaktu: hodnota.overeniKontaktu,
    ...(casKontaktu ? { kontaktyUlozeny: casKontaktu } : {}),
    odkazy,
  };
}

/** Neplatný vstup vrací neúspěch. Volající ho nesmí nahradit prázdným dokumentem. */
export function validovatSpolupraci(vstup: unknown): SpolupraceVysledekValidace {
  if (!jeObjekt(vstup) || !maJenKlice(vstup, KLICE_DOKUMENTU)) return { ok: false };
  if (vstup.verze !== SPOLUPRACE_VERZE || !Array.isArray(vstup.zaznamy)) return { ok: false };
  if (vstup.zaznamy.length > SPOLUPRACE_MEZE.mist) return { ok: false };
  const zaznamy: SpolupraceZaznam[] = [];
  const mista = new Set<string>();
  const identifikatory = new Set<string>();
  for (const polozka of vstup.zaznamy) {
    const zaznam = cistZaznam(polozka);
    if (!zaznam) return { ok: false };
    if (mista.has(zaznam.mistoId)) return { ok: false };
    mista.add(zaznam.mistoId);
    for (const odkaz of zaznam.odkazy) {
      if (identifikatory.has(odkaz.identifikator)) return { ok: false };
      identifikatory.add(odkaz.identifikator);
    }
    zaznamy.push(zaznam);
  }
  return { ok: true, dokument: { verze: SPOLUPRACE_VERZE, zaznamy } };
}
