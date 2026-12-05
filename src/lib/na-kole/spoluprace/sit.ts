import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jenProSpravce, type OdmitnutyPristupAdmin } from "@/lib/na-kole/admin/pristup";
import { nacistUlozenyNaKoleDokument, vytvoritBlobUlozisteNaKole } from "@/lib/na-kole/uloziste/blob";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import type { KontaktHodnoty } from "@/lib/na-kole/admin/spoluprace-formular";
import { ulozitKontaktPokudJeTreba } from "@/lib/na-kole/admin/spoluprace-zapis";
import { nahodnyKlic } from "./nahoda";
import { podkladyZCteni, type PodkladyOdkazu } from "./rozliseni";
import { nacistSpolupraci, type CteniSpoluprace, type VysledekSpoluprace } from "./smycka";
import { vytvoritBlobSpoluprace } from "./blob";
import {
  ulozitKontaktMista,
  vytvoritIdentifikatorMista,
  zneplatnitUlozenyIdentifikator,
  type VysledekNovehoIdentifikatoru,
} from "./zivot-mista";

const MIMO_TEST = "Spolupráce NA KOLE je dostupná jen v testovacím náhledu. Nic nebylo uloženo.";

type MimoTest = { stav: "nedostupne"; hlaska: string };

async function vTestu<T>(operace: () => Promise<T>): Promise<T | OdmitnutyPristupAdmin | MimoTest> {
  return jenProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh()) return { stav: "nedostupne", hlaska: MIMO_TEST };
    return operace();
  });
}

function ted(): string {
  return new Date().toISOString();
}

/** Čtení pro ověření odkazu. Bez přihlášení, bez zápisu, mimo test nic nevolá. */
export async function nacistPodkladyOdkazu(): Promise<PodkladyOdkazu> {
  const [spoluprace, mista] = await Promise.all([
    nacistSpolupraci(vytvoritBlobSpoluprace()),
    nacistUlozenyNaKoleDokument(),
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
  return vTestu(() => nacistSpolupraci(vytvoritBlobSpoluprace()));
}

export async function ulozitPripravenyKontaktProSpravu(
  mistoId: string,
  pripraveny: KontaktHodnoty,
  snapshot: KontaktHodnoty | null,
  nacteno: boolean,
): Promise<"preskoceno" | "ulozeno" | "selhalo" | OdmitnutyPristupAdmin | MimoTest> {
  return vTestu(() =>
    ulozitKontaktPokudJeTreba(
      vytvoritBlobUlozisteNaKole(),
      vytvoritBlobSpoluprace(),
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
  return vTestu(() =>
    ulozitKontaktMista(vytvoritBlobUlozisteNaKole(), vytvoritBlobSpoluprace(), mistoId, kontakt, {
      generace: nahodnyKlic,
    }),
  );
}

export async function vytvoritIdentifikatorProSpravu(
  mistoId: string,
): Promise<VysledekNovehoIdentifikatoru | OdmitnutyPristupAdmin | MimoTest> {
  return vTestu(() =>
    vytvoritIdentifikatorMista(vytvoritBlobUlozisteNaKole(), vytvoritBlobSpoluprace(), mistoId, {
      generace: nahodnyKlic,
      identifikator: nahodnyKlic,
      ted,
    }),
  );
}

export async function zneplatnitIdentifikatorProSpravu(
  identifikator: string,
): Promise<VysledekSpoluprace | OdmitnutyPristupAdmin | MimoTest> {
  return vTestu(() => zneplatnitUlozenyIdentifikator(vytvoritBlobSpoluprace(), identifikator, ted));
}
