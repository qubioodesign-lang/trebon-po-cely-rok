"use server";

import {
  sestavitNoveMisto,
  sestavitUpravuMista,
  type CastFormulareMista,
  type NavrhMistaFormulare,
} from "@/lib/na-kole/admin/mista";
import {
  odstranitMisto,
  ulozitNoveMisto,
  ulozitUpravuMista,
} from "@/lib/na-kole/admin/mista-sit";
import {
  NA_KOLE_HLASKA_HISTORIE_ODSTRANENI,
  NA_KOLE_HLASKA_HISTORIE_ULOZENI,
} from "@/lib/na-kole/historie/archiv";
import { NA_KOLE_VERZE_DOKUMENTU, validovatNaKoleDokument, type NaKoleMisto } from "@/lib/na-kole/model";

export type VysledekAkceMista =
  | { stav: "ulozeno"; id: string; hlaska: string; upozorneni: string | null }
  | { stav: "odmitnuto"; hlaska: string }
  | {
      stav: "neulozeno";
      hlaska: string;
      cast?: CastFormulareMista;
      sezony?: readonly string[];
      vyjimky?: readonly string[];
    };

function prevest(
  vysledek: { stav: string; hlaska?: string; historie?: string },
  id: string,
  uspech: string,
  vetaHistorie: string,
): VysledekAkceMista {
  if (vysledek.stav === "odmitnuto") {
    return { stav: "odmitnuto", hlaska: vysledek.hlaska ?? "Přihlášení správce je nutné. Nic nebylo uloženo." };
  }
  if (vysledek.stav === "ulozeno") {
    return {
      stav: "ulozeno",
      id,
      hlaska: uspech,
      upozorneni: vysledek.historie === "selhala" ? vetaHistorie : null,
    };
  }
  return {
    stav: "neulozeno",
    hlaska: vysledek.hlaska ?? "Údaje se nepodařilo uložit. Rozpracované údaje zůstávají.",
  };
}

function neulozeno(chyba: {
  hlaska: string;
  cast: CastFormulareMista;
  sezony?: readonly string[];
  vyjimky?: readonly string[];
}): VysledekAkceMista {
  return {
    stav: "neulozeno",
    hlaska: chyba.hlaska,
    cast: chyba.cast,
    ...(chyba.sezony ? { sezony: chyba.sezony } : {}),
    ...(chyba.vyjimky ? { vyjimky: chyba.vyjimky } : {}),
  };
}

function jeUlozeneMisto(hodnota: unknown): hodnota is NaKoleMisto {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [hodnota],
  });
  return vysledek.ok && vysledek.dokument.mista.length === 1;
}

export async function ulozitNoveMistoAkce(
  navrh: NavrhMistaFormulare,
): Promise<VysledekAkceMista> {
  const sestavene = sestavitNoveMisto(navrh);
  if (!sestavene.ok) return neulozeno(sestavene);
  const vysledek = await ulozitNoveMisto(sestavene.misto);
  return prevest(vysledek, sestavene.misto.id, "Uloženo.", NA_KOLE_HLASKA_HISTORIE_ULOZENI);
}

export async function ulozitMistoAkce(
  puvodni: NaKoleMisto,
  navrh: NavrhMistaFormulare,
): Promise<VysledekAkceMista> {
  if (!jeUlozeneMisto(puvodni)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo uloženo." };
  }
  const sestavene = sestavitUpravuMista(puvodni, navrh);
  if (!sestavene.ok) return neulozeno(sestavene);
  const vysledek = await ulozitUpravuMista(puvodni, sestavene.misto);
  return prevest(vysledek, puvodni.id, "Uloženo.", NA_KOLE_HLASKA_HISTORIE_ULOZENI);
}

export async function odstranitMistoAkce(puvodni: NaKoleMisto): Promise<VysledekAkceMista> {
  if (!jeUlozeneMisto(puvodni)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo odstraněno." };
  }
  const vysledek = await odstranitMisto(puvodni);
  return prevest(vysledek, puvodni.id, "Místo je odstraněné.", NA_KOLE_HLASKA_HISTORIE_ODSTRANENI);
}
