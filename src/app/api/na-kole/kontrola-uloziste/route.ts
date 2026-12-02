import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { list } from "@/lib/blob-sit";
import { provestZkouskuUloziste } from "@/lib/na-kole/zkouska-uloziste";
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

export async function GET(pozadavek: Request) {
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

  if (new URL(pozadavek.url).searchParams.get("zkouska") === "zapis") {
    const zkouska = await provestZkouskuUloziste();
    const hotovo =
      zkouska.zapis === "ok" &&
      zkouska.cteni === "shoda" &&
      zkouska.smazani === "ok" &&
      zkouska.prazdne === "ano";
    return NextResponse.json(
      { uloziste: rozhodnuti.telo.uloziste, ...zkouska },
      { status: hotovo ? 200 : 409 },
    );
  }

  const cteni = {
    BLOB_READ_WRITE_TOKEN: await cistPresPojistku(),
    BLOB_BRANA_ADMIN_READ_WRITE_TOKEN: await cistPresPojistku(),
    TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN: await cistPresPojistku(),
  };

  return NextResponse.json({ ...rozhodnuti.telo, cteni }, { status: 200 });
}
