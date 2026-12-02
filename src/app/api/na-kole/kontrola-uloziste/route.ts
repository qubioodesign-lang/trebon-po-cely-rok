import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { ziskatEnv } from "@/lib/env-blob";
import {
  jeNaKoleTestovaciBeh,
  rozhodnoutKontroluUloziste,
} from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Čte jen identitu tří tokenů.
 * Odpovídá pouze přihlášenému správci na Preview větve na-kole-etapa-1.
 * Do Blobu nesahá.
 */
export async function GET() {
  const rozhodnuti = rozhodnoutKontroluUloziste({
    testovaciBeh: jeNaKoleTestovaciBeh(),
    prihlasen: await jeAdminPrihlasen(),
    galerie: ziskatEnv("BLOB_READ_WRITE_TOKEN"),
    brana: ziskatEnv("BLOB_BRANA_ADMIN_READ_WRITE_TOKEN"),
    spravce: ziskatEnv("TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN"),
  });

  return NextResponse.json(rozhodnuti.telo, { status: rozhodnuti.status });
}
