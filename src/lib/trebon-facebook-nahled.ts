import "server-only";

import type { Metadata } from "next";
import sharp from "sharp";
import { put, list } from "@/lib/blob-sit";
import {
  maBlobAutentizaciProZapis,
  pouzivaBlobUloziste,
  ziskatOidcZHlavicek,
  ziskatVolbyBlobAsync,
} from "@/lib/env-blob";
import { SDILENI_TEXT, SDILENI_TITULEK } from "@/lib/sdileni";
import { overitSouborVerejne } from "@/lib/soubory";

/** Vlastní karty Třeboně. Mimo uploads/ galerie i mimo BRÁNU. */
export const TREBON_FACEBOOK_NAHLED_PREFIX = "trebon-facebook/";

export const TREBON_FACEBOOK_PARAM = "vlastni";

export const TREBON_FACEBOOK_ODKAZ_ZAKLAD = "https://www.trebonpocelyrok.cz";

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
};

export function jeTrebonFacebookVlastni(hodnota: string): boolean {
  return UUID.test(hodnota);
}

/** Odkaz otevře veřejnou galerii. Parametr čte jen náhled, ne pořadí. */
export function sestavitTrebonFacebookOdkaz(id: string): string {
  const parametry = new URLSearchParams({
    [TREBON_FACEBOOK_PARAM]: id.toLowerCase(),
  });
  return `${TREBON_FACEBOOK_ODKAZ_ZAKLAD}/?${parametry.toString()}`;
}

export function cestaTrebonFacebookNahledu(id: string): string {
  return `${TREBON_FACEBOOK_NAHLED_PREFIX}${id.toLowerCase()}.jpg`;
}

function jePng(telo: Buffer): boolean {
  if (telo.length < PNG_SIGNATURA.length) return false;
  return PNG_SIGNATURA.every((bajt, index) => telo[index] === bajt);
}

function jeJpeg(telo: Buffer): boolean {
  return telo.length >= 4 && telo[0] === 0xff && telo[1] === 0xd8 && telo[2] === 0xff;
}

/** PNG musí mít IHDR a končit chunkem IEND. Před složením karty se nepřekódovává. */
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

/** JPEG musí mít rozměr v SOF a konec snímku. Před složením karty se nepřekódovává. */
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

function jePngTyp(typ: string): boolean {
  return typ === "image/png";
}

function jeJpegTyp(typ: string): boolean {
  return typ === "image/jpeg" || typ === "image/jpg" || typ === "image/pjpeg";
}

function overitNahled(soubor: File, telo: Buffer): OverenyNahled {
  if (telo.length > MAX_BAJTU) {
    throw new Error("Obrázek je větší než 8 MB. Odkaz nebyl vytvořen.");
  }
  if (telo.length < 32) {
    throw new Error("Lze nahrát jen úplný PNG nebo JPEG. Odkaz nebyl vytvořen.");
  }

  const typ = soubor.type.toLowerCase();
  const png = jeCelyPng(telo);
  const jpeg = jeCelyJpeg(telo);
  const typSedi =
    (jePngTyp(typ) && png) ||
    (jeJpegTyp(typ) && jpeg) ||
    (typ === "" && (png || jpeg));

  if (!typSedi || (!png && !jpeg)) {
    throw new Error("Lze nahrát jen úplný PNG nebo JPEG. Odkaz nebyl vytvořen.");
  }

  return { telo };
}

/**
 * Celý snímek doprostřed plátna 1200×630, bez ořezu a deformace.
 * Volné plochy jsou #FAF8F5. JPEG 90 bez podvzorkování barvy, aby text zůstal čitelný.
 */
export async function slozitTrebonFacebookKartu(vstup: Buffer): Promise<Buffer> {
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
        kernel: "lanczos3",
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
      .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
      .toBuffer();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.endsWith("Odkaz nebyl vytvořen.")
    ) {
      throw error;
    }
    throw new Error(
      "Facebookovou kartu se nepodařilo vytvořit. Odkaz nebyl vytvořen.",
    );
  }
}

/**
 * Uloží novou kartu pod vlastní id. Starší soubory nepřepisuje a nemaže.
 * Odkaz vrátí až po veřejném ověření.
 */
export async function ulozitTrebonFacebookNahled(soubor: File): Promise<{
  id: string;
  odkaz: string;
  nahledUrl: string;
}> {
  const oidc = await ziskatOidcZHlavicek();
  if (!pouzivaBlobUloziste() || !maBlobAutentizaciProZapis(oidc)) {
    throw new Error("Obrázek nelze uložit. Odkaz nebyl vytvořen.");
  }

  if (typeof soubor.size === "number" && soubor.size > MAX_BAJTU) {
    throw new Error("Obrázek je větší než 8 MB. Odkaz nebyl vytvořen.");
  }

  const overeny = overitNahled(soubor, Buffer.from(await soubor.arrayBuffer()));
  const karta = await slozitTrebonFacebookKartu(overeny.telo);
  const id = crypto.randomUUID().toLowerCase();
  const cesta = cestaTrebonFacebookNahledu(id);
  const volby = await ziskatVolbyBlobAsync(oidc);

  const blob = await put(cesta, karta, {
    ...volby,
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: false,
    contentType: "image/jpeg",
  });

  if (blob.pathname !== cesta) {
    throw new Error("Obrázek se nepodařilo uložit. Odkaz nebyl vytvořen.");
  }

  try {
    await overitSouborVerejne(blob.url);
  } catch {
    throw new Error(
      "Obrázek zatím není veřejně dostupný. Odkaz nebyl vytvořen.",
    );
  }

  return {
    id,
    odkaz: sestavitTrebonFacebookOdkaz(id),
    nahledUrl: blob.url,
  };
}

/** Najde už uloženou kartu. Neznámé nebo chybějící id vrátí null a nic nezapisuje. */
export async function najitTrebonFacebookNahled(
  id: string,
): Promise<{ url: string } | null> {
  if (!jeTrebonFacebookVlastni(id)) return null;

  const cesta = cestaTrebonFacebookNahledu(id);
  try {
    const volby = await ziskatVolbyBlobAsync(await ziskatOidcZHlavicek());
    const nalezene = await list({
      ...volby,
      prefix: `${TREBON_FACEBOOK_NAHLED_PREFIX}${id.toLowerCase()}.`,
      limit: 3,
    });
    const shody = nalezene.blobs.filter((blob) => blob.pathname === cesta);
    if (shody.length !== 1) return null;
    return { url: shody[0].url };
  } catch {
    return null;
  }
}

/** Metadata jen pro vlastní kartu. Galerii ani starší odkazy neskládá. */
export function sestavitMetadataVlastnihoFacebookNahledu(
  id: string,
  obrazekUrl: string,
): Metadata {
  const strankaUrl = sestavitTrebonFacebookOdkaz(id);
  return {
    title: SDILENI_TITULEK,
    description: SDILENI_TEXT,
    openGraph: {
      title: SDILENI_TITULEK,
      description: SDILENI_TEXT,
      url: strankaUrl,
      type: "website",
      locale: "cs_CZ",
      images: [
        {
          url: obrazekUrl,
          alt: SDILENI_TITULEK,
          width: 1200,
          height: 630,
          type: "image/jpeg",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: SDILENI_TITULEK,
      description: SDILENI_TEXT,
      images: [obrazekUrl],
    },
  };
}
