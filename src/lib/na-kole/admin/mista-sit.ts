import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import { zaznamenatNaKoleHistoriiProSpravu } from "@/lib/na-kole/historie/blob";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { jeNaKoleTestovaciBeh, prostrediNaKole } from "@/lib/na-kole/pojistka-blob";
import { nahodnyKlic } from "@/lib/na-kole/spoluprace/nahoda";
import { vytvoritBlobSpolupraceProSpravu } from "@/lib/na-kole/spoluprace/blob";
import {
  odstranitMistoAZneplatnitOdkazy,
  zalozitMistoSNovymZivotem,
} from "@/lib/na-kole/spoluprace/zivot-mista";
import {
  nacistDokumentMistProSpravu,
  ulozitNaKolePrikazProSpravu,
  vytvoritBlobUlozisteNaKoleProSpravu,
} from "@/lib/na-kole/uloziste/blob";
import { prikazNahraditMisto, prikazZmenitVyber } from "@/lib/na-kole/uloziste/prikazy";
import type { NaKoleAkceVyberu } from "@/lib/na-kole/vyber";
import type {
  NacteniNaKoleDokumentu,
  VysledekNaKoleZapisu,
} from "@/lib/na-kole/uloziste/vysledky";
import { jenProSpravce, type OdmitnutyPristupAdmin } from "./pristup";

const MIMO_TEST = "Místa NA KOLE jdou ukládat jen v testovacím náhledu. Nic nebylo uloženo.";

export type VysledekCteniMist = NacteniNaKoleDokumentu | OdmitnutyPristupAdmin | {
  stav: "nedostupne";
  hlaska: string;
};

async function vPovolenemBehu<T>(operace: () => Promise<T>): Promise<T | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return jenProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh() && prostrediNaKole() !== "produkce") {
      return { stav: "nedostupne", hlaska: MIMO_TEST };
    }
    return operace();
  });
}

export async function nacistMistaProSpravu(): Promise<VysledekCteniMist> {
  return vPovolenemBehu(() => nacistDokumentMistProSpravu());
}

export async function ulozitNoveMisto(
  misto: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vPovolenemBehu(() =>
    zalozitMistoSNovymZivotem(
      vytvoritBlobUlozisteNaKoleProSpravu(),
      vytvoritBlobSpolupraceProSpravu(),
      misto,
      {
        generace: nahodnyKlic,
        ted: () => new Date().toISOString(),
        historie: { zaznamenat: zaznamenatNaKoleHistoriiProSpravu },
      },
    ),
  );
}

export async function ulozitUpravuMista(
  puvodni: NaKoleMisto,
  nove: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vPovolenemBehu(() => ulozitNaKolePrikazProSpravu(prikazNahraditMisto(puvodni.id, puvodni, nove)));
}

export async function ulozitZmenuVyberu(
  id: string,
  akce: NaKoleAkceVyberu,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vPovolenemBehu(() => ulozitNaKolePrikazProSpravu(prikazZmenitVyber(id, akce)));
}

export async function odstranitMisto(
  puvodni: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vPovolenemBehu(() =>
    odstranitMistoAZneplatnitOdkazy(
      vytvoritBlobUlozisteNaKoleProSpravu(),
      vytvoritBlobSpolupraceProSpravu(),
      puvodni,
      {
        ted: () => new Date().toISOString(),
        historie: { zaznamenat: zaznamenatNaKoleHistoriiProSpravu },
      },
    ),
  );
}

export {
  nacistSpolupraciProSpravu,
  ulozitKontaktProSpravu,
  vytvoritIdentifikatorProSpravu,
  zneplatnitIdentifikatorProSpravu,
} from "@/lib/na-kole/spoluprace/sit";
