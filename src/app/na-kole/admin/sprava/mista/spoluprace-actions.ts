"use server";

import { headers } from "next/headers";
import {
  sestavitNoveMisto,
  sestavitUpravuMista,
  type CastFormulareMista,
  type NavrhMistaFormulare,
} from "@/lib/na-kole/admin/mista";
import { ulozitNoveMisto, ulozitUpravuMista } from "@/lib/na-kole/admin/mista-sit";
import {
  adresaProvozovatele,
  HLASKA_KONTAKT_NEULOZEN,
  platnyIdentifikatorZaznamu,
  pripravitKontakt,
  puvodZHlavicek,
} from "@/lib/na-kole/admin/spoluprace-formular";
import { qrSpoluprace } from "@/lib/na-kole/admin/spoluprace-qr";
import { NA_KOLE_HLASKA_HISTORIE_ULOZENI } from "@/lib/na-kole/historie/archiv";
import { jeNaKoleProdukcniBeh } from "@/lib/na-kole/pojistka-blob";
import { NA_KOLE_VERZE_DOKUMENTU, validovatNaKoleDokument, type NaKoleMisto } from "@/lib/na-kole/model";
import {
  nacistSpolupraciProSpravu,
  ulozitPripravenyKontaktProSpravu,
  vytvoritIdentifikatorProSpravu,
  zneplatnitIdentifikatorProSpravu,
} from "@/lib/na-kole/spoluprace/sit";

export type VysledekUlozeniSeSpolupraci =
  | { stav: "ulozeno"; id: string; hlaska: string; upozorneni: string | null }
  | { stav: "odmitnuto"; hlaska: string }
  | {
      stav: "neulozeno";
      hlaska: string;
      cast?: CastFormulareMista;
      sezony?: readonly string[];
      vyjimky?: readonly string[];
      misto?: NaKoleMisto;
      upozorneni?: string | null;
    };

export type VstupSpolupraceFormulare = {
  nacteno: boolean;
  telefon: string;
  poznamka: string;
  overeniKontaktu: string;
  ulozenyTelefon: string;
  ulozenaPoznamka: string;
  ulozeneOvereni: string;
};

const HLASKA_ODMITNUTO = "Přihlášení správce je nutné. Nic nebylo uloženo.";
const HLASKA_ODKAZ = "Odkaz se nepodařilo připravit. Zkuste to znovu.";

function jeUlozeneMisto(hodnota: unknown): hodnota is NaKoleMisto {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [hodnota],
  });
  return vysledek.ok && vysledek.dokument.mista.length === 1;
}

function prevestMisto(
  vysledek: { stav: string; hlaska?: string; historie?: string },
  id: string,
): VysledekUlozeniSeSpolupraci {
  if (vysledek.stav === "odmitnuto") {
    return { stav: "odmitnuto", hlaska: vysledek.hlaska ?? HLASKA_ODMITNUTO };
  }
  if (vysledek.stav === "ulozeno") {
    return {
      stav: "ulozeno",
      id,
      hlaska: "Uloženo.",
      upozorneni: vysledek.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null,
    };
  }
  return {
    stav: "neulozeno",
    hlaska: vysledek.hlaska ?? "Údaje se nepodařilo uložit. Rozpracované údaje zůstávají.",
  };
}

async function puvodPozadavku(): Promise<string | null> {
  const h = await headers();
  return puvodZHlavicek(
    h.get("x-forwarded-host") ?? h.get("host"),
    h.get("x-forwarded-proto"),
    jeNaKoleProdukcniBeh(),
  );
}

export async function ulozitMistoSeSpolupraciAkce(
  puvodni: NaKoleMisto | null,
  navrh: NavrhMistaFormulare,
  spoluprace: VstupSpolupraceFormulare,
): Promise<VysledekUlozeniSeSpolupraci> {
  const kontakt = pripravitKontakt(spoluprace);
  if (!kontakt.ok) return { stav: "neulozeno", hlaska: kontakt.hlaska, cast: "spoluprace" };

  if (puvodni && !jeUlozeneMisto(puvodni)) {
    return { stav: "neulozeno", hlaska: "Původní místo není platné. Nic nebylo uloženo." };
  }
  const sestavene = puvodni ? sestavitUpravuMista(puvodni, navrh) : sestavitNoveMisto(navrh);
  if (!sestavene.ok) {
    return {
      stav: "neulozeno",
      hlaska: sestavene.hlaska,
      cast: sestavene.cast,
      ...(sestavene.sezony ? { sezony: sestavene.sezony } : {}),
      ...(sestavene.vyjimky ? { vyjimky: sestavene.vyjimky } : {}),
    };
  }

  const zapsano = puvodni
    ? await ulozitUpravuMista(puvodni, sestavene.misto)
    : await ulozitNoveMisto(sestavene.misto);
  if (zapsano.stav !== "ulozeno") return prevestMisto(zapsano, sestavene.misto.id);

  const ulozeny = pripravitKontakt({
    telefon: spoluprace.ulozenyTelefon,
    poznamka: spoluprace.ulozenaPoznamka,
    overeniKontaktu: spoluprace.ulozeneOvereni,
  });
  const kontaktZapis = await ulozitPripravenyKontaktProSpravu(
    sestavene.misto.id,
    kontakt.hodnoty,
    ulozeny.ok ? ulozeny.hodnoty : null,
    spoluprace.nacteno && ulozeny.ok,
  );
  if (kontaktZapis === "preskoceno" || kontaktZapis === "ulozeno") {
    return prevestMisto(zapsano, sestavene.misto.id);
  }
  return {
    stav: "neulozeno",
    hlaska: typeof kontaktZapis === "object" && kontaktZapis.stav === "odmitnuto" ? kontaktZapis.hlaska : HLASKA_KONTAKT_NEULOZEN,
    cast: "spoluprace",
    misto: sestavene.misto,
    upozorneni: zapsano.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null,
  };
}

async function aktualniIdentifikator(mistoId: string): Promise<
  | { stav: "platny"; identifikator: string }
  | { stav: "chybi" }
  | { stav: "nedostupne"; hlaska: string }
  | { stav: "odmitnuto"; hlaska: string }
> {
  const cteni = await nacistSpolupraciProSpravu();
  if (cteni.stav === "odmitnuto") return { stav: "odmitnuto", hlaska: cteni.hlaska };
  if (cteni.stav === "nedostupne" || cteni.stav === "neplatny") {
    return { stav: "nedostupne", hlaska: HLASKA_ODKAZ };
  }
  const zaznam =
    cteni.stav === "platny"
      ? (cteni.dokument.zaznamy.find((polozka) => polozka.mistoId === mistoId) ?? null)
      : null;
  const identifikator = platnyIdentifikatorZaznamu(zaznam);
  return identifikator ? { stav: "platny", identifikator } : { stav: "chybi" };
}

export async function vytvoritOdkazSpolupraceAkce(
  mistoId: string,
): Promise<
  { stav: "vytvoren"; url: string } | { stav: "odmitnuto"; hlaska: string } | { stav: "neulozeno"; hlaska: string }
> {
  const puvod = await puvodPozadavku();
  if (!puvod) return { stav: "neulozeno", hlaska: "Odkaz lze vytvořit jen na testovací adrese." };
  const vysledek = await vytvoritIdentifikatorProSpravu(mistoId);
  if (vysledek.stav === "odmitnuto") return { stav: "odmitnuto", hlaska: vysledek.hlaska };
  if (vysledek.stav !== "vytvoren") return { stav: "neulozeno", hlaska: vysledek.hlaska };
  const url = adresaProvozovatele(puvod, vysledek.identifikator);
  if (!url) return { stav: "neulozeno", hlaska: HLASKA_ODKAZ };
  return { stav: "vytvoren", url };
}

export async function zneplatnitOdkazSpolupraceAkce(
  mistoId: string,
): Promise<
  { stav: "zneplatneno" } | { stav: "odmitnuto"; hlaska: string } | { stav: "neulozeno"; hlaska: string }
> {
  const aktualni = await aktualniIdentifikator(mistoId);
  if (aktualni.stav === "odmitnuto") return aktualni;
  if (aktualni.stav === "nedostupne") return { stav: "neulozeno", hlaska: aktualni.hlaska };
  if (aktualni.stav === "chybi") return { stav: "neulozeno", hlaska: "Platný odkaz už není." };
  const vysledek = await zneplatnitIdentifikatorProSpravu(aktualni.identifikator);
  if (vysledek.stav === "odmitnuto") return { stav: "odmitnuto", hlaska: vysledek.hlaska };
  if (vysledek.stav !== "ulozeno") return { stav: "neulozeno", hlaska: vysledek.hlaska };
  return { stav: "zneplatneno" };
}

export async function zobrazitQrSpolupraceAkce(
  mistoId: string,
): Promise<
  { stav: "zobrazeno"; svg: string } | { stav: "odmitnuto"; hlaska: string } | { stav: "neulozeno"; hlaska: string }
> {
  const puvod = await puvodPozadavku();
  if (!puvod) return { stav: "neulozeno", hlaska: "QR lze zobrazit jen na testovací adrese." };
  const aktualni = await aktualniIdentifikator(mistoId);
  if (aktualni.stav === "odmitnuto") return aktualni;
  if (aktualni.stav === "nedostupne") return { stav: "neulozeno", hlaska: aktualni.hlaska };
  if (aktualni.stav === "chybi") return { stav: "neulozeno", hlaska: "Platný odkaz není. Nejdřív ho vytvořte." };
  const url = adresaProvozovatele(puvod, aktualni.identifikator);
  if (!url) return { stav: "neulozeno", hlaska: HLASKA_ODKAZ };
  const svg = await qrSpoluprace(url);
  if (!svg) return { stav: "neulozeno", hlaska: HLASKA_ODKAZ };
  return { stav: "zobrazeno", svg };
}

export async function zkopirovatOdkazSpolupraceAkce(
  mistoId: string,
): Promise<
  { stav: "pripraveno"; url: string } | { stav: "odmitnuto"; hlaska: string } | { stav: "neulozeno"; hlaska: string }
> {
  const puvod = await puvodPozadavku();
  if (!puvod) return { stav: "neulozeno", hlaska: "Odkaz lze kopírovat jen na testovací adrese." };
  const aktualni = await aktualniIdentifikator(mistoId);
  if (aktualni.stav === "odmitnuto") return aktualni;
  if (aktualni.stav === "nedostupne") return { stav: "neulozeno", hlaska: aktualni.hlaska };
  if (aktualni.stav === "chybi") return { stav: "neulozeno", hlaska: "Platný odkaz není. Nejdřív ho vytvořte." };
  const url = adresaProvozovatele(puvod, aktualni.identifikator);
  if (!url) return { stav: "neulozeno", hlaska: HLASKA_ODKAZ };
  return { stav: "pripraveno", url };
}
