import {
  UPOZORNENI_VERZE,
  type PosledniSouhrn,
  type StavSouhrnu,
  type TerminKontaktuNastaveni,
  type UpozorneniDokument,
} from "./typy";

/** Únor má nejvýš 28 dní, aby termín nastal každý rok. */
const DELKA_MESICE = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const KLICE_DOKUMENTU = new Set(["verze", "terminKontaktu", "posledniSouhrn"]);
const KLICE_TERMINU = ["mesic", "den"] as const;
const KLICE_SOUHRNU = ["slot", "stav"] as const;

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === "object" && hodnota !== null && !Array.isArray(hodnota);
}

function maJenKlice(hodnota: Record<string, unknown>, klice: readonly string[]): boolean {
  const nalezene = Object.keys(hodnota);
  return nalezene.length === klice.length && klice.every((klic) => nalezene.includes(klic));
}

export function jePlatnyTerminKontaktu(mesic: number, den: number): boolean {
  if (!Number.isInteger(mesic) || !Number.isInteger(den)) return false;
  if (mesic < 1 || mesic > 12) return false;
  return den >= 1 && den <= DELKA_MESICE[mesic];
}

export function dokumentTerminu(mesic: number, den: number): UpozorneniDokument {
  return sestavitDokumentUpozorneni(mesic, den);
}

export function sestavitDokumentUpozorneni(
  mesic: number,
  den: number,
  souhrn?: PosledniSouhrn,
): UpozorneniDokument {
  const dokument: UpozorneniDokument = { verze: UPOZORNENI_VERZE, terminKontaktu: { mesic, den } };
  if (souhrn) dokument.posledniSouhrn = { slot: souhrn.slot, stav: souhrn.stav };
  return dokument;
}

export function stejnyTermin(a: UpozorneniDokument, b: UpozorneniDokument): boolean {
  return a.verze === b.verze && a.terminKontaktu.mesic === b.terminKontaktu.mesic && a.terminKontaktu.den === b.terminKontaktu.den;
}

export function stejnyDokument(a: UpozorneniDokument, b: UpozorneniDokument): boolean {
  return stejnyTermin(a, b) && stejnySouhrn(a.posledniSouhrn, b.posledniSouhrn);
}

function stejnySouhrn(a: PosledniSouhrn | undefined, b: PosledniSouhrn | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.slot === b.slot && a.stav === b.stav;
}

function jeSlotSouhrnu(slot: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slot)) return false;
  const [rok, mesic, den] = slot.split("-").map(Number);
  if (rok < 2000 || rok > 2100) return false;
  const datum = new Date(Date.UTC(rok, mesic - 1, den));
  return datum.getUTCFullYear() === rok && datum.getUTCMonth() === mesic - 1 && datum.getUTCDate() === den;
}

function validovatSouhrn(vstup: unknown): PosledniSouhrn | null {
  if (!jeObjekt(vstup) || !maJenKlice(vstup, KLICE_SOUHRNU)) return null;
  const { slot, stav } = vstup;
  if (typeof slot !== "string" || !jeSlotSouhrnu(slot)) return null;
  if (stav !== "rezervovano" && stav !== "odeslano") return null;
  const platnyStav: StavSouhrnu = stav;
  return { slot, stav: platnyStav };
}

export function validovatUpozorneni(vstup: unknown): { ok: true; dokument: UpozorneniDokument } | { ok: false } {
  if (!jeObjekt(vstup)) return { ok: false };
  const klice = Object.keys(vstup);
  if (!klice.includes("verze") || !klice.includes("terminKontaktu")) return { ok: false };
  if (!klice.every((klic) => KLICE_DOKUMENTU.has(klic))) return { ok: false };
  if (vstup.verze !== UPOZORNENI_VERZE || !jeObjekt(vstup.terminKontaktu)) return { ok: false };
  if (!maJenKlice(vstup.terminKontaktu, KLICE_TERMINU)) return { ok: false };
  const { mesic, den } = vstup.terminKontaktu;
  if (typeof mesic !== "number" || typeof den !== "number" || !jePlatnyTerminKontaktu(mesic, den)) {
    return { ok: false };
  }
  const termin: TerminKontaktuNastaveni = { mesic, den };
  if (!("posledniSouhrn" in vstup)) return { ok: true, dokument: sestavitDokumentUpozorneni(termin.mesic, termin.den) };
  const souhrn = validovatSouhrn(vstup.posledniSouhrn);
  if (!souhrn) return { ok: false };
  return { ok: true, dokument: sestavitDokumentUpozorneni(termin.mesic, termin.den, souhrn) };
}
