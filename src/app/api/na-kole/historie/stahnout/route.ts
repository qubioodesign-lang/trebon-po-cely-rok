import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jsonKeStazeniHistorie } from "@/lib/na-kole/historie/archiv";
import { nacistNaKoleHistoriiProZobrazeni } from "@/lib/na-kole/historie/blob";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/** Stažení soukromé historie míst. Jen přihlášený správce a jen testovací náhled. */
export async function GET() {
  if (!(await jeAdminPrihlasen())) {
    return NextResponse.json({ chyba: "Přihlášení správce je nutné." }, { status: 401 });
  }
  if (!jeNaKoleTestovaciBeh()) {
    return NextResponse.json(
      { chyba: "Historie je dostupná jen v testovacím náhledu. Soubor nebyl přepsán." },
      { status: 404 },
    );
  }

  const stazeni = jsonKeStazeniHistorie(await nacistNaKoleHistoriiProZobrazeni());
  if (!stazeni.ok) {
    return NextResponse.json({ chyba: stazeni.hlaska }, { status: 500 });
  }

  const telo = Buffer.from(stazeni.telo, "utf8");
  return new NextResponse(telo, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="na-kole-historie.json"',
      "Content-Length": String(telo.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
