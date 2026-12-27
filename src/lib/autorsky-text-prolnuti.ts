import type { Polozka } from "@/types";

/** Chybějící příznak znamená vypnutou nabídku Číst dál. */
export function jeCistDalAktivni(
  polozka: Pick<Polozka, "typ" | "cistDalAktivni">
): boolean {
  return polozka.typ === "prolnuti" && polozka.cistDalAktivni === true;
}

/** Vrátí uložený autorský text. U fotografie a chybějícího pole nic. */
export function ziskatAutorskyText(
  polozka: Pick<Polozka, "typ" | "autorskyText">
): string | undefined {
  if (polozka.typ !== "prolnuti") return undefined;
  return typeof polozka.autorskyText === "string"
    ? polozka.autorskyText
    : undefined;
}

export function lzeUlozitAutorskyText(polozka: Pick<Polozka, "typ">): boolean {
  return polozka.typ === "prolnuti";
}
