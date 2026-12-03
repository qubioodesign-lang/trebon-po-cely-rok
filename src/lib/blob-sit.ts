import {
  del as smazatSdk,
  get as cistSdk,
  head as hlavickaSdk,
  list as seznamSdk,
  put as ulozitSdk,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import {
  tykaSeFacebookoveKarty,
  vykonatAzPoPojistce,
  vykonatFacebookovouKartu,
} from "@/lib/na-kole/pojistka-blob";

export { BlobNotFoundError, BlobPreconditionFailedError };

/**
 * Jediný vstup do sítě Blobu.
 * Mimo testovací větev volá SDK se stejnými volbami.
 * V testovací větvi pojistka buď volby očistí, nebo síť vůbec nezavolá.
 */
function sit<T>(volby: unknown, operace: (volby: unknown) => T): T {
  return vykonatAzPoPojistce(volby, operace);
}

type OperaceKarty = "put" | "get" | "head" | "del" | "list";

function sitNeboKarta<T>(
  operaceSit: OperaceKarty,
  cesta: string | string[] | undefined,
  volby: unknown,
  operace: (volby: unknown) => T,
): T {
  const zdroj = (volby ?? {}) as { storeId?: string; prefix?: string };
  const kusy = Array.isArray(cesta) ? cesta : [cesta];
  const tykaSe = kusy.some((kus) =>
    tykaSeFacebookoveKarty({
      pathname: kus,
      prefix: zdroj.prefix,
      storeId: zdroj.storeId,
    }),
  );
  if (tykaSe) {
    return vykonatFacebookovouKartu(
      operaceSit,
      typeof cesta === "string" ? cesta : undefined,
      volby,
      operace,
    );
  }
  return sit(volby, operace);
}

export function put(
  ...args: Parameters<typeof ulozitSdk>
): ReturnType<typeof ulozitSdk> {
  return sitNeboKarta("put", args[0], args[2], (volby) =>
    ulozitSdk(args[0], args[1], volby as typeof args[2]),
  );
}

export function get(
  ...args: Parameters<typeof cistSdk>
): ReturnType<typeof cistSdk> {
  return sitNeboKarta("get", args[0], args[1], (volby) =>
    cistSdk(args[0], volby as typeof args[1]),
  );
}

export function head(
  ...args: Parameters<typeof hlavickaSdk>
): ReturnType<typeof hlavickaSdk> {
  return sitNeboKarta("head", args[0], args[1], (volby) =>
    hlavickaSdk(args[0], volby as typeof args[1]),
  );
}

export function del(
  ...args: Parameters<typeof smazatSdk>
): ReturnType<typeof smazatSdk> {
  return sitNeboKarta("del", args[0], args[1], (volby) =>
    smazatSdk(args[0], volby as typeof args[1]),
  );
}

export function list(
  ...args: Parameters<typeof seznamSdk>
): ReturnType<typeof seznamSdk> {
  const prefix = (args[0] as { prefix?: string } | undefined)?.prefix;
  return sitNeboKarta("list", prefix, args[0], (volby) =>
    seznamSdk(volby as typeof args[0]),
  );
}
