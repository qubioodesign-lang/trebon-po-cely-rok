import { BlobPreconditionFailedError } from "@/lib/blob-sit";

const NEJASNE_NAZVY = new Set([
  "AbortError",
  "BlobRequestAbortedError",
  "BlobServiceNotAvailable",
  "BlobServiceRateLimited",
  "TypeError",
]);

/** Souběh verze, nebo odmítnuté první založení, protože dokument už vznikl. */
export function jeKonfliktZapisuNaKole(error: unknown): boolean {
  if (error instanceof BlobPreconditionFailedError) return true;
  if (!(error instanceof Error)) return false;
  const text = error.message.toLowerCase();
  return text.includes("already exists") || text.includes("precondition failed");
}

/**
 * Zápis mohl i nemusel projít. Před dalším pokusem se musí ověřit skutečný dokument.
 */
export function jeNejasnyZapisNaKole(error: unknown): boolean {
  if (jeKonfliktZapisuNaKole(error)) return false;
  return error instanceof Error && NEJASNE_NAZVY.has(error.name);
}
