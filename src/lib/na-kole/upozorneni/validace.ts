import {
  UPOZORNENI_VERZE,
  type TerminKontaktuNastaveni,
  type UpozorneniDokument,
} from "./typy";

/** Únor má nejvýš 28 dní, aby termín nastal každý rok. */
const DELKA_MESICE = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const KLICE = ["verze", "terminKontaktu"] as const;
const KLICE_TERMINU = ["mesic", "den"] as const;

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
  return { verze: UPOZORNENI_VERZE, terminKontaktu: { mesic, den } };
}

export function stejnyTermin(a: UpozorneniDokument, b: UpozorneniDokument): boolean {
  return a.verze === b.verze && a.terminKontaktu.mesic === b.terminKontaktu.mesic && a.terminKontaktu.den === b.terminKontaktu.den;
}

export function validovatUpozorneni(vstup: unknown): { ok: true; dokument: UpozorneniDokument } | { ok: false } {
  if (!jeObjekt(vstup) || !maJenKlice(vstup, KLICE)) return { ok: false };
  if (vstup.verze !== UPOZORNENI_VERZE || !jeObjekt(vstup.terminKontaktu)) return { ok: false };
  if (!maJenKlice(vstup.terminKontaktu, KLICE_TERMINU)) return { ok: false };
  const { mesic, den } = vstup.terminKontaktu;
  if (typeof mesic !== "number" || typeof den !== "number" || !jePlatnyTerminKontaktu(mesic, den)) {
    return { ok: false };
  }
  const termin: TerminKontaktuNastaveni = { mesic, den };
  return { ok: true, dokument: { verze: UPOZORNENI_VERZE, terminKontaktu: termin } };
}
