import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { odeslatBranaWebPush } from "@/lib/brana/admin/odeslat-brana-web-push";
import {
  nacistUpozorneniNastaveniProScheduler,
  validovatPushSubscriptionVstup,
} from "@/lib/brana/admin/upozorneni-uloziste";
import { jeNaKoleProdukcniBeh } from "@/lib/na-kole/pojistka-blob";
import { vytvoritBlobSpolupraceProSpravu } from "@/lib/na-kole/spoluprace/blob";
import { nacistSpolupraci, type CteniSpoluprace } from "@/lib/na-kole/spoluprace/smycka";
import type { PodkladSpolupracePozornosti } from "@/lib/na-kole/pozornost/vypocet";
import { nacistDokumentMistProSpravu } from "@/lib/na-kole/uloziste/blob";
import type { NacteniNaKoleDokumentu } from "@/lib/na-kole/uloziste/vysledky";
import { vytvoritBlobUpozorneniProSpravu } from "@/lib/na-kole/upozorneni/blob";
import {
  jeJisteNeodeslanoPredPokusem,
  klasifikovatVysledekKulturnihoOdeslani,
  vyhodnotitSouhrn,
  type PodkladySouhrnu,
  type VysledekDoruceni,
  type ZpravaSouhrnu,
} from "@/lib/na-kole/upozorneni/souhrn";

export const dynamic = "force-dynamic";

/**
 * Samostatný plán souhrnu Pozornosti.
 * Produkční běh a CRON_SECRET ověří dřív, než otevře úložiště nebo společný odběr.
 * Kulturní plánovač se odsud nevolá.
 */

function jePlatnaCronAutorizace(authHeader: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authHeader) return false;
  const predlozeno = Buffer.from(authHeader);
  const ocekavano = Buffer.from(`Bearer ${secret}`);
  if (predlozeno.length !== ocekavano.length) return false;
  return timingSafeEqual(predlozeno, ocekavano);
}

function podkladyZeCteni(mista: NacteniNaKoleDokumentu, spoluprace: CteniSpoluprace): PodkladySouhrnu {
  if (mista.stav === "nedostupne" || mista.stav === "neplatny") return { ok: false };
  if (spoluprace.stav === "nedostupne" || spoluprace.stav === "neplatny") return { ok: false };
  const zaznamy = spoluprace.stav === "platny" ? spoluprace.dokument.zaznamy : [];
  const podklady: PodkladSpolupracePozornosti[] = zaznamy.map((zaznam) => ({
    mistoId: zaznam.mistoId,
    generace: zaznam.generace,
    telefon: zaznam.telefon,
    overeniKontaktu: zaznam.overeniKontaktu,
    odkazy: zaznam.odkazy.map((odkaz) => ({ generace: odkaz.generace, stav: odkaz.stav })),
  }));
  return {
    ok: true,
    mista: mista.stav === "platny" ? mista.dokument.mista : [],
    spoluprace: podklady,
  };
}

async function nacistPodkladySouhrnu(): Promise<PodkladySouhrnu> {
  try {
    const [mista, spoluprace] = await Promise.all([
      nacistDokumentMistProSpravu(),
      nacistSpolupraci(vytvoritBlobSpolupraceProSpravu()),
    ]);
    return podkladyZeCteni(mista, spoluprace);
  } catch {
    return { ok: false };
  }
}

async function dorucitSouhrn(zprava: ZpravaSouhrnu): Promise<VysledekDoruceni> {
  let nacteni: Awaited<ReturnType<typeof nacistUpozorneniNastaveniProScheduler>>;
  try {
    nacteni = await nacistUpozorneniNastaveniProScheduler();
  } catch {
    return false;
  }
  const validace =
    nacteni.ok && nacteni.dokument.pushSubscription
      ? validovatPushSubscriptionVstup(nacteni.dokument.pushSubscription)
      : { ok: false as const };
  if (
    jeJisteNeodeslanoPredPokusem({
      nacteno: nacteni.ok,
      aktivni: nacteni.ok && nacteni.dokument.upozorneniAktivni,
      platnaSubscription: validace.ok,
    })
  ) {
    return false;
  }
  if (!validace.ok) return false;
  try {
    const vysledek = await odeslatBranaWebPush(
      validace.pushSubscription,
      { title: zprava.title, body: zprava.body },
      "na-kole-pozornost-souhrn",
    );
    return klasifikovatVysledekKulturnihoOdeslani(vysledek);
  } catch {
    return "nejiste";
  }
}

export async function GET(request: NextRequest) {
  if (!jeNaKoleProdukcniBeh()) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  if (!jePlatnaCronAutorizace(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const vysledek = await vyhodnotitSouhrn(
    vytvoritBlobUpozorneniProSpravu(),
    await nacistPodkladySouhrnu(),
    new Date(),
    dorucitSouhrn,
  );
  return NextResponse.json({ ok: true, stav: vysledek.stav });
}
