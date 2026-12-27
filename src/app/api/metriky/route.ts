import { NextRequest, NextResponse } from "next/server";
import { klasifikovatOblastZHlavicek } from "@/lib/brana/analytika/vercel-geo";
import { zaznamenatMetrikyBatch } from "@/lib/metriky";
import { ziskatOidcZHlavicek } from "@/lib/env-blob";
import type {
  KategorieOdchoduNavstevy,
  PayloadMetriky,
  PayloadMetrikyBatch,
  TypUdalostiMetriky,
} from "@/types";

export const dynamic = "force-dynamic";

const POVOLENE_TYPY: TypUdalostiMetriky[] = [
  "navsteva",
  "zobrazeni_fotografie",
  "sdileni_fotografie",
  "posun_vpred",
  "navrat_zpet",
  "klik_chci_se_vracet",
  "klik_na_branu",
  "povoleno_upozorneni",
  "klik_pridat_na_plochu",
  "navsteva_standalone",
  "replay_prolnuti",
  "klik_cist_dal",
  "odchod_navstevy",
];

function jePlatnyOdchod(odchod: unknown): odchod is KategorieOdchoduNavstevy {
  return odchod === "pribeh" || odchod === "chci_se_vracet" || odchod === "ostatni";
}

function jePlatnaUdalost(payload: PayloadMetriky): boolean {
  if (!POVOLENE_TYPY.includes(payload.typ)) {
    return false;
  }

  if (payload.typ === "odchod_navstevy") {
    return (
      typeof payload.delkaMs === "number" &&
      Number.isFinite(payload.delkaMs) &&
      payload.delkaMs >= 0 &&
      payload.delkaMs <= 3_600_000 &&
      jePlatnyOdchod(payload.odchod)
    );
  }

  if (payload.typ === "klik_cist_dal") {
    return typeof payload.polozkaId === "string" && payload.polozkaId.trim() !== "";
  }

  return true;
}

function normalizovatTeloo(body: PayloadMetriky | PayloadMetrikyBatch): PayloadMetriky[] {
  if ("udalosti" in body && Array.isArray(body.udalosti)) {
    return body.udalosti;
  }

  if ("typ" in body && typeof body.typ === "string") {
    return [body as PayloadMetriky];
  }

  return [];
}

/** API pro záznam metrik – podporuje jednotlivou událost i dávku */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as PayloadMetriky | PayloadMetrikyBatch;
    const udalosti = normalizovatTeloo(body);

    if (udalosti.length === 0) {
      return NextResponse.json({ chyba: "Neplatný payload metrik" }, { status: 400 });
    }

    if (!udalosti.every(jePlatnaUdalost)) {
      return NextResponse.json({ chyba: "Neplatný typ události" }, { status: 400 });
    }

    const oidcHeader = await ziskatOidcZHlavicek();
    const oblast = klasifikovatOblastZHlavicek(request.headers);
    await zaznamenatMetrikyBatch(udalosti, oidcHeader, oblast);
    return NextResponse.json({ uspech: true });
  } catch (error) {
    const zprava =
      error instanceof Error ? error.message : "Chyba při záznamu metriky";
    return NextResponse.json({ chyba: zprava }, { status: 500 });
  }
}
