import { randomBytes } from "node:crypto";

/** 32 bajtů, v dokumentu jako 64 znaků malých šestnáctkových číslic. */
export const SPOLUPRACE_DELKA_NAHODY = 32;

export const SPOLUPRACE_VZOR_NAHODY = /^[0-9a-f]{64}$/;

export function jeNahodnyKlic(hodnota: string): boolean {
  return SPOLUPRACE_VZOR_NAHODY.test(hodnota);
}

export function nahodnyKlic(): string {
  return randomBytes(SPOLUPRACE_DELKA_NAHODY).toString("hex");
}
