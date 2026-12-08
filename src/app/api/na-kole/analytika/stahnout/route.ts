import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeSpolecneCteniPovolene } from "@/lib/na-kole/analytika/zapnuti";
import { pripravitZalohuAnalytiky } from "@/lib/na-kole/analytika/blob";
import { nacistBranaAnalytikuKeCteni } from "@/lib/brana/analytika/uloziste";
import { pripojitKulturniHistorii, serializovatZalohu } from "@/lib/na-kole/analytika/zaloha";

export const dynamic = "force-dynamic";

/**
 * Společný export verze 2. Jen přihlášený správce v náhledu nebo v produkci.
 * Čtení nic nezapisuje. Nepřipojená nebo nečitelná historie se jako úplný soubor nevydá.
 */
export async function GET() {
  if (!(await jeAdminPrihlasen())) {
    return NextResponse.json({ chyba: "Přihlášení správce je nutné." }, { status: 401 });
  }
  if (!jeSpolecneCteniPovolene()) {
    return NextResponse.json(
      { chyba: "Analytika v tomto běhu není dostupná. Soubor nebyl vydán." },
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

  const kulturni = await nacistBranaAnalytikuKeCteni();
  if (kulturni.stav === "poskozeny") {
    return NextResponse.json(
      { chyba: "Kulturní historie je poškozená. Soubor nebyl vydán." },
      { status: 409 },
    );
  }
  if (kulturni.stav === "chyba") {
    return NextResponse.json(
      { chyba: "Kulturní historii se nepodařilo načíst. Soubor nebyl vydán." },
      { status: 503 },
    );
  }

  const spojeno = pripojitKulturniHistorii(
    priprava.zaloha,
    kulturni.stav === "neexistuje" ? { stav: "neexistuje" } : { stav: "dokument", dokument: kulturni.dokument },
  );
  if (spojeno.kulturni.stav === "nepripojena") {
    return NextResponse.json(
      { chyba: "Kulturní historie nebyla připojena. Soubor nebyl vydán jako úplná historie." },
      { status: 503 },
    );
  }

  const telo = Buffer.from(serializovatZalohu(spojeno), "utf8");
  return new NextResponse(telo, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="analytika-historie-v2.json"',
      "Content-Length": String(telo.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
