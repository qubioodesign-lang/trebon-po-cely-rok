import "server-only";

import { cookies } from "next/headers";
import { jeTestovaciPuvod } from "@/lib/na-kole/admin/spoluprace-formular";
import { jeNahodnyKlic } from "@/lib/na-kole/spoluprace/nahoda";
import { nazevPlatnehoOdkazu } from "@/lib/na-kole/spoluprace/rozliseni";
import { nacistPodkladyOdkazu } from "@/lib/na-kole/spoluprace/sit";
import {
  NAZEV_COOKIE_ZASTAVKY,
  hlavickyPametiZastavky,
  hlavickyZapomenutiZastavky,
  podepsatIdentifikator,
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
  const nazev = nazevPlatnehoOdkazu(podklady.dokument, identifikator, podklady.mista);
  if (nazev.stav !== "platny") return { stav: "neplatna" };
  return { stav: "platna", nazev: nazev.nazev };
}

export async function nazevZastavkyProVzkaz(): Promise<string | null> {
  const ulozene = await cookies();
  const stav = await stavCookie(ulozene.get(NAZEV_COOKIE_ZASTAVKY)?.value);
  return rozhodnoutZobrazeni(stav).nazev;
}

export async function pripravitOtevreniOdkazu(
  identifikator: string,
  puvod: string,
  secure: boolean,
): Promise<PresmerovaniVzkazu> {
  const smazat = () =>
    sestavitPresmerovaniVzkazu(puvod, identifikator, hlavickyZapomenutiZastavky(secure));
  if (!jeNahodnyKlic(identifikator) || !jeTestovaciPuvod(puvod)) return smazat();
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
): Promise<{ stav: "anonymni" | "odmitnout"; hlaseni: boolean; cookies: readonly string[] }> {
  const rozhodnuti = rozhodnoutOdeslani({
    ocekavaIdentifikaci,
    cookie: await stavCookie(token),
  });
  return {
    stav: rozhodnuti.stav,
    hlaseni: rozhodnuti.hlaseni,
    cookies: rozhodnuti.smazat ? hlavickyZapomenutiZastavky(secure) : [],
  };
}
