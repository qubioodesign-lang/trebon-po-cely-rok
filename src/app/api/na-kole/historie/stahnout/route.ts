import { NextResponse } from "next/server";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jsonKeStazeniHistorie, nazevSouboruHistorie } from "@/lib/na-kole/historie/archiv";
import { vydatDukazStazeni } from "@/lib/na-kole/historie/dukaz";
import { nacistNaKoleHistoriiProZobrazeni } from "@/lib/na-kole/historie/blob";
import { jeNaKoleTestovaciBeh, prostrediNaKole } from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/** Stažení soukromé historie míst. Jen přihlášený správce. Nic nezapisuje. */
export async function GET() {
  if (!(await jeAdminPrihlasen())) {
    return NextResponse.json({ chyba: "Přihlášení správce je nutné." }, { status: 401 });
  }
  if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") {
    return NextResponse.json(
      { chyba: "Historie je v tomto běhu nedostupná. Soubor nebyl přepsán." },
      { status: 404 },
    );
  }

  const cteni = await nacistNaKoleHistoriiProZobrazeni();
  const stazeni = jsonKeStazeniHistorie(cteni);
  if (!stazeni.ok) {
    return NextResponse.json({ chyba: stazeni.hlaska }, { status: 500 });
  }

  const telo = Buffer.from(stazeni.telo, "utf8");
  const hlavicky = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": `attachment; filename="${nazevSouboruHistorie(new Date())}"`,
    "Content-Length": String(telo.byteLength),
    "Cache-Control": "no-store",
  });
  if (cteni.stav === "platny" && cteni.archiv.zaznamy.length > 0) {
    const dukaz = vydatDukazStazeni(cteni.etag);
    if (dukaz) hlavicky.set("X-Na-Kole-Historie-Dukaz", dukaz);
  }
  return new NextResponse(telo, { status: 200, headers: hlavicky });
}
