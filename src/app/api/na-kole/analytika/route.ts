import { NextRequest, NextResponse } from "next/server";
import { klasifikovatOblastZHlavicek } from "@/lib/brana/analytika/vercel-geo";
import { klasifikovatZarizeniZUserAgent } from "@/lib/brana/analytika/zarizeni";
import { vytvoritBlobAnalytiky } from "@/lib/na-kole/analytika/blob";
import { cistUdalostAnalytiky, prirustekZUdalosti, teloPresahujeLimit } from "@/lib/na-kole/analytika/prijem";
import { zapsatPrirustek } from "@/lib/na-kole/analytika/zapis";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Příjem jedné návštěvy NA KOLE.
 * Mimo testovací běh se úložiště neotevírá.
 * Veřejné čtení souhrnu tu není.
 */
export async function GET() {
  return NextResponse.json({ chyba: "Metoda není povolena." }, { status: 405 });
}

export async function POST(request: NextRequest) {
  if (!jeNaKoleTestovaciBeh()) {
    return NextResponse.json({ chyba: "Nenalezeno." }, { status: 404 });
  }

  try {
    const text = await request.text();
    if (teloPresahujeLimit(text)) {
      return NextResponse.json({ chyba: "Příliš velká dávka." }, { status: 400 });
    }

    let teloSurove: unknown;
    try {
      teloSurove = JSON.parse(text) as unknown;
    } catch {
      return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });
    }

    const telo = cistUdalostAnalytiky(teloSurove);
    if (!telo) return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });

    const ted = new Date();
    const prirustek = prirustekZUdalosti(
      telo,
      klasifikovatZarizeniZUserAgent(request.headers.get("user-agent")),
      klasifikovatOblastZHlavicek(request.headers),
      ted,
    );
    const vysledek = await zapsatPrirustek(vytvoritBlobAnalytiky(), prirustek, ted, telo.doklad);
    if (vysledek.stav === "ulozeno") return NextResponse.json({ uspech: true });
    if (vysledek.stav === "odmitnuto") {
      return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });
    }
    return NextResponse.json({ chyba: "Analytiku se nepodařilo zapsat." }, { status: 503 });
  } catch {
    return NextResponse.json({ chyba: "Analytiku se nepodařilo zapsat." }, { status: 503 });
  }
}
