import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jenProSpravce, type OdmitnutyPristupAdmin } from "@/lib/na-kole/admin/pristup";
import { vytvoritBlobUlozisteNaKole } from "@/lib/na-kole/uloziste/blob";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import type { KontaktHodnoty } from "@/lib/na-kole/admin/spoluprace-formular";
import { ulozitKontaktPokudJeTreba } from "@/lib/na-kole/admin/spoluprace-zapis";
import { nahodnyKlic } from "./nahoda";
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
