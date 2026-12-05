import { after, NextRequest, NextResponse } from "next/server";
import { odeslatUpozorneniNaNovyVzkaz } from "@/lib/brana/admin/odeslat-vzkaz-upozorneni";
import {
  BRANA_MAX_DELKA_VZKAZU,
  pridatBranaVzkaz,
} from "@/lib/brana/vzkaz";
import { ziskatOidcZHlavicek } from "@/lib/env-blob";
import { NAZEV_COOKIE_ZASTAVKY } from "@/lib/na-kole/vzkaz-identifikace";
import { pripravitOdeslaniVzkazu } from "@/lib/na-kole/vzkaz-identifikace-cteni";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** Veřejné odeslání vzkazu BRÁNĚ – bez jména a e-mailu */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { text?: unknown; identifikace?: unknown };
    const text = typeof body.text === "string" ? body.text : "";

    if (!text.trim()) {
      return NextResponse.json({ chyba: "Vzkaz je prázdný" }, { status: 400 });
    }

    if (text.trim().length > BRANA_MAX_DELKA_VZKAZU) {
      return NextResponse.json(
        {
          chyba: `Vzkaz může mít nejvýše ${BRANA_MAX_DELKA_VZKAZU} znaků`,
        },
        { status: 400 },
      );
    }

    const odeslani = await pripravitOdeslaniVzkazu(
      request.cookies.get(NAZEV_COOKIE_ZASTAVKY)?.value,
      body.identifikace === true,
      request.nextUrl.protocol === "https:",
    );
    if (odeslani.stav === "odmitnout") {
      const odmitnuto = NextResponse.json(
        odeslani.hlaseni ? { uspech: false, stav: "neulozeno" } : { uspech: false },
        { status: 409 },
      );
      odmitnuto.headers.set("Cache-Control", "private, no-store");
      for (const cookie of odeslani.cookies) odmitnuto.headers.append("Set-Cookie", cookie);
      return odmitnuto;
    }

    const oidcHeader = await ziskatOidcZHlavicek();
    await pridatBranaVzkaz(text, oidcHeader);

    after(async () => {
      try {
        await odeslatUpozorneniNaNovyVzkaz();
      } catch (error) {
        console.error("[brana-vzkaz-push] neočekávané selhání", error);
      }
    });

    const uspech = NextResponse.json({ uspech: true });
    uspech.headers.set("Cache-Control", "private, no-store");
    for (const cookie of odeslani.cookies) uspech.headers.append("Set-Cookie", cookie);
    return uspech;
  } catch (error) {
    const zprava =
      error instanceof Error ? error.message : "Chyba při odeslání vzkazu";
    return NextResponse.json({ chyba: zprava }, { status: 500 });
  }
}
