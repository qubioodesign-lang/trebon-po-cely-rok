import "server-only";

import { jeAdminPrihlasen } from "@/lib/autentizace";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import {
  nacistUlozenyNaKoleDokument,
  ulozitNaKolePrikaz,
} from "@/lib/na-kole/uloziste/blob";
import {
  prikazOdebratMisto,
  prikazNahraditMisto,
  prikazZalozitMisto,
  prikazZmenitVyber,
} from "@/lib/na-kole/uloziste/prikazy";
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

async function vTestu<T>(operace: () => Promise<T>): Promise<T | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return jenProSpravce(jeAdminPrihlasen, async () => {
    if (!jeNaKoleTestovaciBeh()) {
      return { stav: "nedostupne", hlaska: MIMO_TEST };
    }
    return operace();
  });
}

export async function nacistMistaProSpravu(): Promise<VysledekCteniMist> {
  return vTestu(() => nacistUlozenyNaKoleDokument());
}

export async function ulozitNoveMisto(
  misto: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vTestu(() => ulozitNaKolePrikaz(prikazZalozitMisto(misto)));
}

export async function ulozitUpravuMista(
  puvodni: NaKoleMisto,
  nove: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vTestu(() => ulozitNaKolePrikaz(prikazNahraditMisto(puvodni.id, puvodni, nove)));
}

export async function ulozitZmenuVyberu(
  id: string,
  akce: NaKoleAkceVyberu,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vTestu(() => ulozitNaKolePrikaz(prikazZmenitVyber(id, akce)));
}

export async function odstranitMisto(
  puvodni: NaKoleMisto,
): Promise<VysledekNaKoleZapisu | OdmitnutyPristupAdmin | { stav: "nedostupne"; hlaska: string }> {
  return vTestu(() => ulozitNaKolePrikaz(prikazOdebratMisto(puvodni.id, puvodni)));
}
