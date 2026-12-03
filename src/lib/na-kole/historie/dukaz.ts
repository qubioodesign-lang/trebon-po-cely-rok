import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Důkaz vydá jen stažení. Vyprázdnění přijme jen tento tvar
 * a jen když etag v něm pořád patří aktuální historii.
 */
const KLIC_DUKAZU = "na-kole-historie-snimek-v1";

export function vydatDukazStazeni(etag: string): string | null {
  if (etag.trim() === "") return null;
  const telo = Buffer.from(etag, "utf8").toString("base64url");
  const mac = createHmac("sha256", KLIC_DUKAZU).update(etag).digest("base64url");
  return `${telo}.${mac}`;
}

export function etagZDukazuStazeni(dukaz: string): string | null {
  const tecka = dukaz.indexOf(".");
  if (tecka <= 0 || tecka !== dukaz.lastIndexOf(".")) return null;
  const telo = dukaz.slice(0, tecka);
  const mac = dukaz.slice(tecka + 1);
  if (telo === "" || mac === "") return null;
  let etag = "";
  try {
    etag = Buffer.from(telo, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (etag.trim() === "") return null;
  const ocekavany = createHmac("sha256", KLIC_DUKAZU).update(etag).digest("base64url");
  const predlozeny = Buffer.from(mac);
  const spravny = Buffer.from(ocekavany);
  if (predlozeny.length !== spravny.length || !timingSafeEqual(predlozeny, spravny)) return null;
  return etag;
}
