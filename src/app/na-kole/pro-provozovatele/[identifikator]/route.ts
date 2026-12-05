import { NextRequest, NextResponse } from "next/server";
import { pripravitOtevreniOdkazu } from "@/lib/na-kole/vzkaz-identifikace-cteni";
import {
  hlavickyZapomenutiZastavky,
  sestavitPresmerovaniVzkazu,
  type PresmerovaniVzkazu,
} from "@/lib/na-kole/vzkaz-identifikace";

export const dynamic = "force-dynamic";

function odpovedPresmerovani(priprava: PresmerovaniVzkazu): NextResponse {
  const odpoved = NextResponse.redirect(priprava.location, 303);
  odpoved.headers.set("Cache-Control", priprava.headers["Cache-Control"]);
  odpoved.headers.set("Referrer-Policy", priprava.headers["Referrer-Policy"]);
  for (const cookie of priprava.cookies) {
    odpoved.headers.append("Set-Cookie", cookie);
  }
  return odpoved;
}

/** Ověří odkaz, zapamatuje nebo zapomene zastávku a adresu odkazu opustí. */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ identifikator: string }> },
) {
  const secure = request.nextUrl.protocol === "https:";
  let identifikator = "";
  try {
    identifikator = (await context.params).identifikator;
    const priprava = await pripravitOtevreniOdkazu(identifikator, request.nextUrl.origin, secure);
    return odpovedPresmerovani(priprava);
  } catch {
    return odpovedPresmerovani(
      sestavitPresmerovaniVzkazu(request.nextUrl.origin, identifikator, hlavickyZapomenutiZastavky(secure)),
    );
  }
}
