"use server";

import { revalidatePath } from "next/cache";
import { dnesVPraze } from "@/lib/brana/cas";
import { ulozitUpravuMista } from "@/lib/na-kole/admin/mista-sit";
import { NA_KOLE_VERZE_DOKUMENTU, validovatNaKoleDokument, type NaKoleMisto } from "@/lib/na-kole/model";
import {
  pripravitOdklad,
  pripravitOvereni,
  type VysledekRychleKontroly,
} from "@/lib/na-kole/pozornost/ukony";
import { NA_KOLE_HLASKA_HISTORIE_ULOZENI } from "@/lib/na-kole/historie/archiv";

function jeUlozeneMisto(hodnota: unknown): hodnota is NaKoleMisto {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [hodnota],
  });
  return vysledek.ok && vysledek.dokument.mista.length === 1;
}

function teloBezKontroly(misto: NaKoleMisto): string {
  const { kontrola: _kontrola, ...zbytek } = misto;
  return JSON.stringify(zbytek);
}

async function zapsatKontrolu(
  puvodni: NaKoleMisto,
  nove: NaKoleMisto,
): Promise<VysledekRychleKontroly> {
  if (!jeUlozeneMisto(puvodni) || !jeUlozeneMisto(nove)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo uloženo." };
  }
  if (puvodni.id !== nove.id || teloBezKontroly(puvodni) !== teloBezKontroly(nove)) {
    return { stav: "neulozeno", hlaska: "Změna se netýkala jen kontroly. Nic nebylo uloženo." };
  }
  const vysledek = await ulozitUpravuMista(puvodni, nove);
  if (vysledek.stav === "ulozeno") {
    revalidatePath("/na-kole/admin/sprava/pozornost");
    return {
      stav: "ulozeno",
      id: puvodni.id,
      upozorneni: vysledek.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null,
    };
  }
  return {
    stav: "neulozeno",
    hlaska: vysledek.hlaska ?? "Údaje se nepodařilo uložit. Nic nebylo přepsáno.",
  };
}

export async function overitKontroluBezeZmenyAkce(
  puvodni: NaKoleMisto,
  datum: string | null,
): Promise<VysledekRychleKontroly> {
  if (!jeUlozeneMisto(puvodni)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo uloženo." };
  }
  const priprava = pripravitOvereni(puvodni, dnesVPraze(), datum);
  if (priprava.stav === "chce-datum") {
    return { stav: "neulozeno", hlaska: "Zadejte datum další kontroly." };
  }
  if (priprava.stav === "neplatne") return { stav: "neulozeno", hlaska: priprava.hlaska };
  return zapsatKontrolu(puvodni, priprava.misto);
}

export async function odlozitKontroluAkce(
  puvodni: NaKoleMisto,
  datum: string,
): Promise<VysledekRychleKontroly> {
  if (!jeUlozeneMisto(puvodni)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo uloženo." };
  }
  const priprava = pripravitOdklad(puvodni, dnesVPraze(), datum);
  if (priprava.stav !== "hotovo") {
    return {
      stav: "neulozeno",
      hlaska: priprava.stav === "neplatne" ? priprava.hlaska : "Zadejte datum další kontroly.",
    };
  }
  return zapsatKontrolu(puvodni, priprava.misto);
}
