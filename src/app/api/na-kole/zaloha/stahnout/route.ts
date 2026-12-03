import { NextResponse } from "next/server";
import { stahnoutSouborZalohyNaKole } from "@/lib/na-kole/zaloha/sit";

export const dynamic = "force-dynamic";

/** Stažení jedné záchranné zálohy. Jen přihlášený správce a jen testovací náhled. Nic nezapisuje. */
export async function GET(pozadavek: Request) {
  const id = new URL(pozadavek.url).searchParams.get("id") ?? "";
  const vysledek = await stahnoutSouborZalohyNaKole(id);
  if (vysledek.stav !== "soubor") {
    const status = vysledek.stav === "neprihlaseno" ? 401 : 404;
    return NextResponse.json({ chyba: vysledek.hlaska }, { status });
  }

  const telo = Buffer.from(vysledek.obsah, "utf8");
  return new NextResponse(telo, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${vysledek.nazev}"`,
      "Content-Length": String(telo.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
