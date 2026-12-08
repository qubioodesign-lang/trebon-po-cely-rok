import { NextRequest, NextResponse } from "next/server";
import { klasifikovatOblastZHlavicek } from "@/lib/brana/analytika/vercel-geo";
import { klasifikovatZarizeniZUserAgent } from "@/lib/brana/analytika/zarizeni";
import { vytvoritBlobAnalytiky } from "@/lib/na-kole/analytika/blob";
import { priraditOkamzik } from "@/lib/na-kole/analytika/prirazeni";
import {
  cistDavkuAnalytiky,
  doplnitPuvodSpolecne,
  prirustekSpolecnyZUdalosti,
  prirustekZUdalosti,
  teloPresahujeLimit,
} from "@/lib/na-kole/analytika/prijem";
import { hraniceSpolecnehoMereni, jeSpolecneMereniZapnute } from "@/lib/na-kole/analytika/zapnuti";
import { zapsatPrirustek, zapsatSpolecnyPrirustek } from "@/lib/na-kole/analytika/zapis";

export const dynamic = "force-dynamic";

/**
 * Příjem jedné návštěvy NA KOLE.
 * Vypnuté měření se odmítne dřív, než se otevře úložiště.
 * Veřejné čtení souhrnu tu není.
 */
export async function GET() {
  return NextResponse.json({ chyba: "Metoda není povolena." }, { status: 405 });
}

export async function POST(request: NextRequest) {
  if (!jeSpolecneMereniZapnute()) {
    return NextResponse.json({ chyba: "Nenalezeno." }, { status: 404 });
  }
  const hranice = hraniceSpolecnehoMereni();
  if (hranice === null) {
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

    const telo = cistDavkuAnalytiky(teloSurove);
    if (!telo) return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });

    const ted = new Date();
    const zarizeni = klasifikovatZarizeniZUserAgent(request.headers.get("user-agent"));
    const oblast = klasifikovatOblastZHlavicek(request.headers);
    if (telo.typ === "spolecne") {
      const vysledek = await zapsatSpolecnyPrirustek(
        vytvoritBlobAnalytiky(),
        { okamzik: ted, den: doplnitPuvodSpolecne(telo.den, zarizeni, oblast) },
        ted,
        hranice,
        telo.doklad,
      );
      if (vysledek.stav === "ulozeno") return NextResponse.json({ uspech: true });
      if (vysledek.stav === "odmitnuto") {
        return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });
      }
      return NextResponse.json({ chyba: "Analytiku se nepodařilo zapsat." }, { status: 503 });
    }

    const prirustek = prirustekZUdalosti(telo, zarizeni, oblast, ted);
    const prirazeni = priraditOkamzik(ted, ted);
    const stin =
      prirazeni.ok && prirazeni.den >= hranice ? prirustekSpolecnyZUdalosti(telo) : null;
    const vysledek = await zapsatPrirustek(vytvoritBlobAnalytiky(), prirustek, ted, telo.doklad, stin);
    if (vysledek.stav === "ulozeno") return NextResponse.json({ uspech: true });
    if (vysledek.stav === "odmitnuto") {
      return NextResponse.json({ chyba: "Neplatná dávka." }, { status: 400 });
    }
    return NextResponse.json({ chyba: "Analytiku se nepodařilo zapsat." }, { status: 503 });
  } catch {
    return NextResponse.json({ chyba: "Analytiku se nepodařilo zapsat." }, { status: 503 });
  }
}
