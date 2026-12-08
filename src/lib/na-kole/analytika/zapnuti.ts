import { jeNaKoleProdukcniBeh, jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { SPOLECNE_ZKUSEBNI_OD } from "./prijem";
import { SPOLECNE_MERENI_OD } from "./typy";

/**
 * Sběr a zápis. Náhled je zapnutý na pevném zkušebním dni.
 * Produkce čeká na neprázdné datum. Každý jiný běh je vypnutý.
 */
export function jeSpolecneMereniZapnute(): boolean {
  if (jeNaKoleTestovaciBeh()) return true;
  return jeNaKoleProdukcniBeh() && SPOLECNE_MERENI_OD !== null;
}

/** Čtení grafů a export. Produkce čte i při prázdném datu, ostatní běhy ne. */
export function jeSpolecneCteniPovolene(): boolean {
  return jeNaKoleTestovaciBeh() || jeNaKoleProdukcniBeh();
}

/**
 * Hranice přiřazení. Náhled vrací zkušební den.
 * Produkce vrací prázdné datum, dokud není schválený konkrétní den.
 */
export function hraniceSpolecnehoMereni(): string | null {
  if (jeNaKoleTestovaciBeh()) return SPOLECNE_ZKUSEBNI_OD;
  if (jeNaKoleProdukcniBeh()) return SPOLECNE_MERENI_OD;
  return null;
}
