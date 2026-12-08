import "server-only";

import { del, list, put } from "@/lib/blob-sit";
import sharp from "sharp";
import { volbyVerejnehoUlozisteFacebookNaKole } from "@/lib/na-kole/pojistka-blob";
import { overitSouborVerejne } from "@/lib/soubory";

/** Veřejné karty NA KOLE. Mimo soukromé dokumenty a mimo kulturní snímky. */
export const NA_KOLE_FACEBOOK_NAHLED_PREFIX = "na-kole-facebook/";

export const NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD =
  "https://brana.trebonpocelyrok.cz/na-kole";

export const NA_KOLE_FACEBOOK_NAZEV = "Na kole";

export const NA_KOLE_FACEBOOK_POPIS = "Zastávky na kole v okolí Třeboně";

const MAX_BAJTU = 8 * 1024 * 1024;
const MAX_STRANA = 16_000;
const KARTA_SIRKA = 1200;
const KARTA_VYSKA = 630;
const KARTA_POZADI = { r: 0xfa, g: 0xf8, b: 0xf5 };
const MAX_PIXELU_KARTY = 24_000_000;

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PNG_SIGNATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

type OverenyNahled = {
  telo: Buffer;
  contentType: "image/png" | "image/jpeg";
};

export function jeNaKoleFacebookFbk(hodnota: string): boolean {
  return UUID.test(hodnota);
}

export function sestavitNaKoleFacebookOdkaz(id: string): string {
  return `${NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD}?fbk=${id.toLowerCase()}`;
}

function jePng(telo: Buffer): boolean {
  if (telo.length < PNG_SIGNATURA.length) return false;
  return PNG_SIGNATURA.every((bajt, index) => telo[index] === bajt);
}

function jeJpeg(telo: Buffer): boolean {
  return telo.length >= 4 && telo[0] === 0xff && telo[1] === 0xd8 && telo[2] === 0xff;
}

/** PNG musí mít IHDR a končit chunkem IEND. Obrázek se nepřekódovává. */
function jeCelyPng(telo: Buffer): boolean {
  if (!jePng(telo)) return false;

  let offset = 8;
  let prvniChunk = true;
  let videlIhdr = false;
  let sirka = 0;
  let vyska = 0;

  while (offset + 12 <= telo.length) {
    const delka = telo.readUInt32BE(offset);
    const typ = telo.toString("ascii", offset + 4, offset + 8);
    const konec = offset + 12 + delka;
    if (delka > telo.length || konec > telo.length) return false;
    if (prvniChunk && typ !== "IHDR") return false;
    prvniChunk = false;

    if (typ === "IHDR") {
      if (videlIhdr || delka < 13) return false;
      sirka = telo.readUInt32BE(offset + 8);
      vyska = telo.readUInt32BE(offset + 12);
      if (sirka < 1 || vyska < 1 || sirka > MAX_STRANA || vyska > MAX_STRANA) {
        return false;
      }
      videlIhdr = true;
    }

    if (typ === "IEND") {
      return videlIhdr && delka === 0 && konec === telo.length && sirka > 0 && vyska > 0;
    }

    offset = konec;
  }

  return false;
}

/** Konec snímku může mít za sebou jen krátký doslov editoru. */
function maKonecJpeg(telo: Buffer): boolean {
  const od = Math.max(2, telo.length - 32);
  for (let i = telo.length - 2; i >= od; i -= 1) {
    if (telo[i] === 0xff && telo[i + 1] === 0xd9) return true;
  }
  return false;
}

function jeZnackaBezDelky(znacka: number): boolean {
  return znacka === 0x01 || (znacka >= 0xd0 && znacka <= 0xd9);
}

function jeSof(znacka: number): boolean {
  return (
    znacka >= 0xc0 &&
    znacka <= 0xcf &&
    znacka !== 0xc4 &&
    znacka !== 0xc8 &&
    znacka !== 0xcc
  );
}

/** JPEG musí mít rozměr v SOF a konec snímku. Obrázek se nepřekódovává. */
function jeCelyJpeg(telo: Buffer): boolean {
  if (!jeJpeg(telo) || !maKonecJpeg(telo)) return false;

  let i = 2;
  let sirka = 0;
  let vyska = 0;

  while (i + 1 < telo.length) {
    if (telo[i] !== 0xff) return false;
    while (i < telo.length && telo[i] === 0xff) i += 1;
    if (i >= telo.length) return false;

    const znacka = telo[i];
    i += 1;

    if (znacka === 0xd9) return false;
    if (znacka === 0xda) return sirka > 0 && vyska > 0;
    if (jeZnackaBezDelky(znacka)) continue;
    if (i + 1 >= telo.length) return false;

    const delka = telo.readUInt16BE(i);
    if (delka < 2 || i + delka > telo.length) return false;

    if (jeSof(znacka)) {
      if (delka < 7 || sirka > 0) return false;
      vyska = telo.readUInt16BE(i + 3);
      sirka = telo.readUInt16BE(i + 5);
      if (sirka < 1 || vyska < 1 || sirka > MAX_STRANA || vyska > MAX_STRANA) {
        return false;
      }
    }

    i += delka;
  }

  return false;
}

function overitNahled(soubor: File, telo: Buffer): OverenyNahled {
  if (telo.length > MAX_BAJTU) {
    throw new Error("Obrázek je větší než 8 MB. Odkaz nebyl vytvořen.");
  }
  if (telo.length < 32) {
    throw new Error("Lze nahrát jen úplný PNG nebo JPEG. Odkaz nebyl vytvořen.");
  }

  const typ = soubor.type.toLowerCase();
  if (typ === "image/png" && jeCelyPng(telo)) {
    return { telo, contentType: "image/png" };
  }
  if (typ === "image/jpeg" && jeCelyJpeg(telo)) {
    return { telo, contentType: "image/jpeg" };
  }

  throw new Error("Lze nahrát jen úplný PNG nebo JPEG. Odkaz nebyl vytvořen.");
}

/**
 * Celý snímek doprostřed plátna 1200×630, bez ořezu a deformace.
 * Volné plochy jsou #FAF8F5. Výsledek je samostatný JPEG.
 */
async function slozitNaKoleFacebookKartu(vstup: Buffer): Promise<Buffer> {
  try {
    const { data, info } = await sharp(vstup, {
      failOn: "error",
      limitInputPixels: MAX_PIXELU_KARTY,
      pages: 1,
    })
      .rotate()
      .resize(KARTA_SIRKA, KARTA_VYSKA, {
        fit: "inside",
        withoutEnlargement: false,
      })
      .toBuffer({ resolveWithObject: true });

    if (
      info.width < 1 ||
      info.height < 1 ||
      info.width > KARTA_SIRKA ||
      info.height > KARTA_VYSKA
    ) {
      throw new Error("rozmer");
    }

    const left = Math.floor((KARTA_SIRKA - info.width) / 2);
    const top = Math.floor((KARTA_VYSKA - info.height) / 2);

    return await sharp({
      create: {
        width: KARTA_SIRKA,
        height: KARTA_VYSKA,
        channels: 3,
        background: KARTA_POZADI,
      },
    })
      .composite([{ input: data, left, top }])
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("Odkaz nebyl vytvořen.")) {
      throw error;
    }
    throw new Error("Facebookovou kartu se nepodařilo vytvořit. Odkaz nebyl vytvořen.");
  }
}

function hostVerejnehoUloziste(storeId: string): string {
  return `${storeId.toLowerCase()}.public.blob.vercel-storage.com`;
}

/** Přesná https adresa zvoleného úložiště a očekávané cesty. Podřetězec hostitele nestačí. */
function jePresnaAdresaKarty(url: string, storeId: string, cesta: string): boolean {
  if (storeId.trim() === "" || cesta.trim() === "") return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username !== "" || parsed.password !== "") return false;
  if (parsed.port !== "") return false;
  if (parsed.search !== "" || parsed.hash !== "") return false;
  if (parsed.hostname !== hostVerejnehoUloziste(storeId)) return false;
  let cestaZAdresy: string;
  try {
    cestaZAdresy = decodeURIComponent(parsed.pathname);
  } catch {
    return false;
  }
  if (!cestaZAdresy.startsWith("/")) return false;
  return cestaZAdresy.slice(1) === cesta;
}

/**
 * Úklid jen právě ověřené karty v jejím úložišti.
 * Cizí adresa se jako cíl mazání nepoužije.
 */
async function smazatJenOverenouKartu(
  url: string,
  volby: ReturnType<typeof volbyVerejnehoUlozisteFacebookNaKole>,
  cesta: string,
): Promise<void> {
  if (!jePresnaAdresaKarty(url, volby.storeId, cesta)) return;
  try {
    await del(url, volby);
  } catch {
    // Selhání úklidu nesmí vrátit odkaz.
  }
}

/**
 * Uloží širokou kartu a vrátí odkaz až po veřejném ověření.
 * Neověřenou, ale přesně vrácenou kartu smaže. Cizí adresa se nemaže.
 * Selhání put ani úklidu odkaz nevrátí. Starší snímky nemění.
 */
export async function ulozitNaKoleFacebookNahled(soubor: File): Promise<{
  id: string;
  odkaz: string;
  nahledUrl: string;
}> {
  if (typeof soubor.size === "number" && soubor.size > MAX_BAJTU) {
    throw new Error("Obrázek je větší než 8 MB. Odkaz nebyl vytvořen.");
  }

  const overeny = overitNahled(soubor, Buffer.from(await soubor.arrayBuffer()));
  const karta = await slozitNaKoleFacebookKartu(overeny.telo);
  const id = crypto.randomUUID().toLowerCase();
  const cesta = `${NA_KOLE_FACEBOOK_NAHLED_PREFIX}${id}.jpg`;

  let volby: ReturnType<typeof volbyVerejnehoUlozisteFacebookNaKole>;
  try {
    volby = volbyVerejnehoUlozisteFacebookNaKole();
  } catch {
    throw new Error("Obrázek nelze uložit. Odkaz nebyl vytvořen.");
  }

  const blob = await put(cesta, karta, {
    ...volby,
    addRandomSuffix: false,
    allowOverwrite: false,
    contentType: "image/jpeg",
  });

  if (blob.pathname !== cesta || !jePresnaAdresaKarty(blob.url, volby.storeId, cesta)) {
    throw new Error("Obrázek se nepodařilo uložit. Odkaz nebyl vytvořen.");
  }

  try {
    await overitSouborVerejne(blob.url);
  } catch {
    await smazatJenOverenouKartu(blob.url, volby, cesta);
    throw new Error("Obrázek zatím není veřejně dostupný. Odkaz nebyl vytvořen.");
  }

  return {
    id,
    odkaz: sestavitNaKoleFacebookOdkaz(id),
    nahledUrl: blob.url,
  };
}

/** Najde už uloženou JPEG kartu. Neznámé nebo chybějící id vrátí null a nic nevyhazuje. */
export async function najitNaKoleFacebookNahled(
  id: string,
): Promise<{ url: string; contentType: "image/jpeg" } | null> {
  if (!jeNaKoleFacebookFbk(id)) return null;

  const cesta = `${NA_KOLE_FACEBOOK_NAHLED_PREFIX}${id.toLowerCase()}.jpg`;

  try {
    const volby = volbyVerejnehoUlozisteFacebookNaKole();
    const nalezene = await list({
      ...volby,
      prefix: cesta,
      limit: 2,
    });
    const shody = nalezene.blobs.filter((blob) => blob.pathname === cesta);
    if (shody.length !== 1) return null;
    return { url: shody[0].url, contentType: "image/jpeg" };
  } catch {
    return null;
  }
}
