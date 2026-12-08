import "server-only";

import { cookies } from "next/headers";
import { jePuvodOvereniOdkazu } from "@/lib/na-kole/admin/spoluprace-formular";
import { jeNahodnyKlic } from "@/lib/na-kole/spoluprace/nahoda";
import { nazevPlatnehoOdkazu, udajePlatnehoOdkazu } from "@/lib/na-kole/spoluprace/rozliseni";
import { nacistPodkladyOdkazu } from "@/lib/na-kole/spoluprace/sit";
import {
  NAZEV_COOKIE_ZASTAVKY,
  hlavickyPametiZastavky,
  hlavickyZapomenutiZastavky,
  overitZobrazeni,
  podepsatIdentifikator,
  potvrzeniZobrazeni,
  precistPodepsanyIdentifikator,
  rozhodnoutOdeslani,
  rozhodnoutOtevreni,
  rozhodnoutZobrazeni,
  sestavitPresmerovaniVzkazu,
  type PresmerovaniVzkazu,
  type StavCookieZastavky,
} from "@/lib/na-kole/vzkaz-identifikace";

function tajemstvi(): Uint8Array {
  const hodnota = (process.env.SESSION_TAJEMSTVI ?? "vychozi-tajemstvi-pro-vyvoj-min-32-zn").trim();
  return new TextEncoder().encode(hodnota);
}

async function stavCookie(token: string | undefined): Promise<StavCookieZastavky> {
  if (!token) return { stav: "zadna" };
  const identifikator = await precistPodepsanyIdentifikator(token, tajemstvi());
  if (!identifikator) return { stav: "neplatna" };
  const podklady = await nacistPodkladyOdkazu();
  if (podklady.stav !== "pripraveno") return { stav: "nedostupne" };
  const udaje = udajePlatnehoOdkazu(podklady.dokument, identifikator, podklady.mista);
  if (udaje.stav !== "platny") return { stav: "neplatna" };
  return { stav: "platna", nazev: udaje.nazev, mistoId: udaje.mistoId, generace: udaje.generace };
}

export async function nazevZastavkyProVzkaz(): Promise<{ nazev: string | null; potvrzeni: string | null }> {
  const ulozene = await cookies();
  const stav = await stavCookie(ulozene.get(NAZEV_COOKIE_ZASTAVKY)?.value);
  const nazev = rozhodnoutZobrazeni(stav).nazev;
  if (!nazev || stav.stav !== "platna") return { nazev: null, potvrzeni: null };
  return { nazev, potvrzeni: potvrzeniZobrazeni(stav.mistoId, stav.generace, stav.nazev, tajemstvi()) };
}

export async function pripravitOtevreniOdkazu(
  identifikator: string,
  puvod: string,
  secure: boolean,
): Promise<PresmerovaniVzkazu> {
  const smazat = () =>
    sestavitPresmerovaniVzkazu(puvod, identifikator, hlavickyZapomenutiZastavky(secure));
  if (!jeNahodnyKlic(identifikator) || !jePuvodOvereniOdkazu(puvod)) return smazat();
  const podklady = await nacistPodkladyOdkazu();
  if (podklady.stav !== "pripraveno") return smazat();
  const nazev = nazevPlatnehoOdkazu(podklady.dokument, identifikator, podklady.mista);
  if (rozhodnoutOtevreni(nazev.stav) !== "nastavit") return smazat();
  const token = await podepsatIdentifikator(identifikator, tajemstvi());
  return sestavitPresmerovaniVzkazu(puvod, identifikator, hlavickyPametiZastavky(token, secure));
}

export async function pripravitOdeslaniVzkazu(
  token: string | undefined,
  ocekavaIdentifikaci: boolean,
  secure: boolean,
  nazev: string | null,
  potvrzeni: string | null,
): Promise<
  | { stav: "anonymni" | "odmitnout"; hlaseni: boolean; cookies: readonly string[] }
  | {
      stav: "ulozit";
      hlaseni: boolean;
      cookies: readonly string[];
      mistoId: string;
      generace: string;
      nazev: string;
    }
> {
  const cookie = await stavCookie(token);
  const zobrazeni = overitZobrazeni(cookie, nazev, potvrzeni, tajemstvi());
  const rozhodnuti = rozhodnoutOdeslani({ ocekavaIdentifikaci, cookie, zobrazeni });
  const cookies = rozhodnuti.smazat ? hlavickyZapomenutiZastavky(secure) : [];
  if (rozhodnuti.stav === "ulozit" && zobrazeni) {
    return {
      stav: "ulozit",
      hlaseni: rozhodnuti.hlaseni,
      cookies,
      mistoId: zobrazeni.mistoId,
      generace: zobrazeni.generace,
      nazev: zobrazeni.nazev,
    };
  }
  return {
    stav: rozhodnuti.stav === "ulozit" ? "odmitnout" : rozhodnuti.stav,
    hlaseni: rozhodnuti.stav === "ulozit" ? true : rozhodnuti.hlaseni,
    cookies,
  };
}
