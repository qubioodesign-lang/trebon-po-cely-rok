import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jenProSpravce, type OdmitnutyPristupAdmin } from "@/lib/na-kole/admin/pristup";
import {
  nacistDokumentMistProVerejneCteni,
  vytvoritBlobUlozisteNaKoleProSpravu,
} from "@/lib/na-kole/uloziste/blob";
import { jeNaKoleTestovaciBeh, prostrediNaKole } from "@/lib/na-kole/pojistka-blob";
import type { KontaktHodnoty } from "@/lib/na-kole/admin/spoluprace-formular";
import { ulozitKontaktPokudJeTreba } from "@/lib/na-kole/admin/spoluprace-zapis";
import { nahodnyKlic } from "./nahoda";
import { podkladyZCteni, type PodkladyOdkazu } from "./rozliseni";
import { nacistSpolupraci, type CteniSpoluprace, type VysledekSpoluprace } from "./smycka";
import { vytvoritBlobSpolupraceProSpravu } from "./blob";
import {
  ulozitKontaktMista,
  vytvoritIdentifikatorMista,
  zneplatnitUlozenyIdentifikator,
  type VysledekNovehoIdentifikatoru,
} from "./zivot-mista";

const MIMO_TEST = "Spolupráce NA KOLE je dostupná jen v testovacím náhledu. Nic nebylo uloženo.";

type MimoTest = { stav: "nedostupne"; hlaska: string };

async function vPovolenemBehu<T>(operace: () => Promise<T>): Promise<T | OdmitnutyPristupAdmin | MimoTest> {
  return jenProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") {
      return { stav: "nedostupne", hlaska: MIMO_TEST };
    }
    return operace();
  });
}

function ted(): string {
  return new Date().toISOString();
}

/** Čtení pro ověření odkazu. Bez přihlášení a bez zápisu. Úložiště vybírá běh, ne hostitel. */
export async function nacistPodkladyOdkazu(): Promise<PodkladyOdkazu> {
  const [spoluprace, mista] = await Promise.all([
    nacistSpolupraci(vytvoritBlobSpolupraceProSpravu()),
    nacistDokumentMistProVerejneCteni(),
  ]);
  return podkladyZCteni(
    spoluprace.stav,
    spoluprace.stav === "platny" ? spoluprace.dokument : null,
    mista.stav,
    mista.stav === "platny" ? mista.dokument.mista.map((misto) => ({ id: misto.id, nazev: misto.nazev })) : [],
  );
}

export async function nacistSpolupraciProSpravu(): Promise<
  CteniSpoluprace | OdmitnutyPristupAdmin | MimoTest
> {
  return vPovolenemBehu(() => nacistSpolupraci(vytvoritBlobSpolupraceProSpravu()));
}

export async function ulozitPripravenyKontaktProSpravu(
  mistoId: string,
  pripraveny: KontaktHodnoty,
  snapshot: KontaktHodnoty | null,
  nacteno: boolean,
): Promise<"preskoceno" | "ulozeno" | "selhalo" | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(() =>
    ulozitKontaktPokudJeTreba(
      vytvoritBlobUlozisteNaKoleProSpravu(),
      vytvoritBlobSpolupraceProSpravu(),
      mistoId,
      pripraveny,
      snapshot,
      nacteno,
      nahodnyKlic,
    ),
  );
}

export async function ulozitKontaktProSpravu(
  mistoId: string,
  kontakt: {
    telefon: string | null;
    poznamka: string | null;
    overeniKontaktu: string | null;
  },
): Promise<VysledekSpoluprace | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(() =>
    ulozitKontaktMista(vytvoritBlobUlozisteNaKoleProSpravu(), vytvoritBlobSpolupraceProSpravu(), mistoId, kontakt, {
      generace: nahodnyKlic,
    }),
  );
}

export async function vytvoritIdentifikatorProSpravu(
  mistoId: string,
): Promise<VysledekNovehoIdentifikatoru | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(() =>
    vytvoritIdentifikatorMista(vytvoritBlobUlozisteNaKoleProSpravu(), vytvoritBlobSpolupraceProSpravu(), mistoId, {
      generace: nahodnyKlic,
      identifikator: nahodnyKlic,
      ted,
    }),
  );
}

export async function zneplatnitIdentifikatorProSpravu(
  identifikator: string,
): Promise<VysledekSpoluprace | OdmitnutyPristupAdmin | MimoTest> {
  return vPovolenemBehu(() =>
    zneplatnitUlozenyIdentifikator(vytvoritBlobSpolupraceProSpravu(), identifikator, ted),
  );
}
