import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { list } from "@/lib/blob-sit";
import {
  jeNaKoleTestovaciBeh,
  duvodCteniZChyby,
  rozhodnoutKontroluUloziste,
  vysledekCteniSeznamu,
  type VysledekCteniTokenu,
} from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Tři čtení přes pojistku. Na testovací větvi jde jen OIDC
 * do brana-na-kole-test, bez statického tokenu.
 * Odpovídá pouze přihlášenému správci na Preview větve na-kole-etapa-1.
 */
async function cistPresPojistku(): Promise<VysledekCteniTokenu> {
  try {
    const seznam = await list({ limit: 1 });
    return vysledekCteniSeznamu({
      pocet: seznam.blobs.length,
      dalsi: seznam.hasMore,
    });
  } catch (chyba) {
    return duvodCteniZChyby(chyba);
  }
}

export async function GET() {
  const rozhodnuti = rozhodnoutKontroluUloziste({
    testovaciBeh: jeNaKoleTestovaciBeh(),
    prihlasen: await jeAdminPrihlasen(),
    galerie: undefined,
    brana: undefined,
    spravce: undefined,
  });

  if (rozhodnuti.status !== 200) {
    return NextResponse.json(rozhodnuti.telo, { status: rozhodnuti.status });
  }

  const cteni = {
    BLOB_READ_WRITE_TOKEN: await cistPresPojistku(),
    BLOB_BRANA_ADMIN_READ_WRITE_TOKEN: await cistPresPojistku(),
    TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN: await cistPresPojistku(),
  };

  return NextResponse.json({ ...rozhodnuti.telo, cteni }, { status: 200 });
}
