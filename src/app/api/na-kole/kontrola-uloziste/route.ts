import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { list } from "@/lib/blob-sit";
import { ziskatEnv } from "@/lib/env-blob";
import {
  jeNaKoleTestovaciBeh,
  duvodCteniZChyby,
  rozhodnoutKontroluUloziste,
  vysledekCteniSeznamu,
  type VysledekCteniTokenu,
} from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Identita tří tokenů a jejich čtecí test.
 * Odpovídá pouze přihlášenému správci na Preview větve na-kole-etapa-1.
 * Každý token čte samostatně přes pojistku, nanejvýš jeden záznam.
 */
async function cistJednimTokenem(
  token: string | null | undefined,
): Promise<VysledekCteniTokenu> {
  try {
    const seznam = await list({
      token: typeof token === "string" ? token : "",
      limit: 1,
    });
    return vysledekCteniSeznamu({
      pocet: seznam.blobs.length,
      dalsi: seznam.hasMore,
    });
  } catch (chyba) {
    return duvodCteniZChyby(chyba);
  }
}

export async function GET() {
  const galerie = ziskatEnv("BLOB_READ_WRITE_TOKEN");
  const brana = ziskatEnv("BLOB_BRANA_ADMIN_READ_WRITE_TOKEN");
  const spravce = ziskatEnv("TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN");
  const rozhodnuti = rozhodnoutKontroluUloziste({
    testovaciBeh: jeNaKoleTestovaciBeh(),
    prihlasen: await jeAdminPrihlasen(),
    galerie,
    brana,
    spravce,
  });

  if (rozhodnuti.status !== 200) {
    return NextResponse.json(rozhodnuti.telo, { status: rozhodnuti.status });
  }

  const cteni = {
    BLOB_READ_WRITE_TOKEN: await cistJednimTokenem(galerie),
    BLOB_BRANA_ADMIN_READ_WRITE_TOKEN: await cistJednimTokenem(brana),
    TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN: await cistJednimTokenem(spravce),
  };

  return NextResponse.json({ ...rozhodnuti.telo, cteni }, { status: 200 });
}
