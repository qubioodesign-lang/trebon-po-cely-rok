import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { pripravitZalohuAnalytiky } from "@/lib/na-kole/analytika/blob";
import { serializovatZalohu } from "@/lib/na-kole/analytika/zaloha";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Stažení celé analytické historie. Jen přihlášený správce a jen testovací náhled.
 * Čtení nic nezapisuje a neúplný výsledek se nevydává jako kompletní soubor.
 */
export async function GET() {
  if (!(await jeAdminPrihlasen())) {
    return NextResponse.json({ chyba: "Přihlášení správce je nutné." }, { status: 401 });
  }
  if (!jeNaKoleTestovaciBeh()) {
    return NextResponse.json(
      { chyba: "Analytika je dostupná jen v testovacím náhledu. Soubor nebyl vydán." },
      { status: 404 },
    );
  }

  const priprava = await pripravitZalohuAnalytiky(new Date());
  if (priprava.stav === "neuplna") {
    return NextResponse.json(
      { chyba: "Historie není kompletní, protože některé měsíce jsou nečitelné. Soubor nebyl vydán." },
      { status: 409 },
    );
  }
  if (priprava.stav !== "pripraveno") {
    return NextResponse.json(
      { chyba: "Historii se nepodařilo načíst. Soubor nebyl vydán jako kompletní." },
      { status: 503 },
    );
  }

  const telo = Buffer.from(serializovatZalohu(priprava.zaloha), "utf8");
  return new NextResponse(telo, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="na-kole-analytika-historie.json"',
      "Content-Length": String(telo.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
