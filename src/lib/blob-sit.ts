import {
  del as smazatSdk,
  get as cistSdk,
  head as hlavickaSdk,
  list as seznamSdk,
  put as ulozitSdk,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import { vykonatAzPoPojistce } from "@/lib/na-kole/pojistka-blob";

export { BlobNotFoundError, BlobPreconditionFailedError };

/**
 * Jediný vstup do sítě Blobu.
 * Mimo testovací větev volá SDK se stejnými volbami.
 * V testovací větvi pojistka buď volby očistí, nebo síť vůbec nezavolá.
 */
function sit<T>(volby: unknown, operace: (volby: unknown) => T): T {
  return vykonatAzPoPojistce(volby, operace);
}

export function put(
  ...args: Parameters<typeof ulozitSdk>
): ReturnType<typeof ulozitSdk> {
  return sit(args[2], (volby) => ulozitSdk(args[0], args[1], volby as typeof args[2]));
}

export function get(
  ...args: Parameters<typeof cistSdk>
): ReturnType<typeof cistSdk> {
  return sit(args[1], (volby) => cistSdk(args[0], volby as typeof args[1]));
}

export function head(
  ...args: Parameters<typeof hlavickaSdk>
): ReturnType<typeof hlavickaSdk> {
  return sit(args[1], (volby) => hlavickaSdk(args[0], volby as typeof args[1]));
}

export function del(
  ...args: Parameters<typeof smazatSdk>
): ReturnType<typeof smazatSdk> {
  return sit(args[1], (volby) => smazatSdk(args[0], volby as typeof args[1]));
}

export function list(
  ...args: Parameters<typeof seznamSdk>
): ReturnType<typeof seznamSdk> {
  return sit(args[0], (volby) => seznamSdk(volby as typeof args[0]));
}
