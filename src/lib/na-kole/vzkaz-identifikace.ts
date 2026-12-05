import { SignJWT, jwtVerify } from "jose";
import { jeNahodnyKlic } from "@/lib/na-kole/spoluprace/nahoda";

/** Jedna paměť zastávky. Prohlížeč ji pošle jen formuláři a jeho odeslání. */
export const NAZEV_COOKIE_ZASTAVKY = "nk-zastavka";

export const CESTY_COOKIE_ZASTAVKY = ["/brana/vzkaz", "/api/brana/vzkaz"] as const;

/** Paměť telefonu. Platnost odkazu se jí neřídí. */
export const ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND = 60 * 60 * 24 * 365;

const UCEL = "nk-zastavka";
const MAX_DELKA_TOKENU = 512;

export type StavCookieZastavky =
  | { stav: "zadna" }
  | { stav: "neplatna" }
  | { stav: "nedostupne" }
  | { stav: "platna"; nazev: string };

export type PresmerovaniVzkazu = {
  location: string;
  headers: { "Cache-Control": string; "Referrer-Policy": string };
  cookies: readonly string[];
};

export function rozhodnoutZobrazeni(stav: StavCookieZastavky): { nazev: string | null; smazat: boolean } {
  if (stav.stav === "platna") return { nazev: stav.nazev, smazat: false };
  if (stav.stav === "neplatna") return { nazev: null, smazat: true };
  return { nazev: null, smazat: false };
}

export function rozhodnoutOtevreni(vysledek: "platny" | "neplatny" | "nedostupne"): "nastavit" | "smazat" {
  return vysledek === "platny" ? "nastavit" : "smazat";
}

/**
 * Platná identifikace se do veřejné schránky neukládá.
 * Formulář otevřený s názvem se při jejím odpadnutí neodešle jako anonymní.
 * Neověřená paměť se také neodešle jako anonymní.
 */
export function rozhodnoutOdeslani(vstup: {
  ocekavaIdentifikaci: boolean;
  cookie: StavCookieZastavky;
}): { stav: "anonymni" | "odmitnout"; smazat: boolean; hlaseni: boolean } {
  if (vstup.cookie.stav === "platna") return { stav: "odmitnout", smazat: false, hlaseni: true };
  if (vstup.ocekavaIdentifikaci) {
    return { stav: "odmitnout", smazat: vstup.cookie.stav === "neplatna", hlaseni: true };
  }
  if (vstup.cookie.stav === "nedostupne") return { stav: "odmitnout", smazat: false, hlaseni: false };
  if (vstup.cookie.stav === "neplatna") return { stav: "anonymni", smazat: true, hlaseni: false };
  return { stav: "anonymni", smazat: false, hlaseni: false };
}

export async function podepsatIdentifikator(identifikator: string, tajemstvi: Uint8Array): Promise<string> {
  return new SignJWT({ ucel: UCEL, identifikator })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND}s`)
    .sign(tajemstvi);
}

export async function precistPodepsanyIdentifikator(
  token: string,
  tajemstvi: Uint8Array,
): Promise<string | null> {
  if (token.length === 0 || token.length > MAX_DELKA_TOKENU) return null;
  try {
    const { payload } = await jwtVerify(token, tajemstvi);
    if (payload.ucel !== UCEL || typeof payload.identifikator !== "string") return null;
    return jeNahodnyKlic(payload.identifikator) ? payload.identifikator : null;
  } catch {
    return null;
  }
}

export function hlavickyPametiZastavky(token: string, secure: boolean): string[] {
  return CESTY_COOKIE_ZASTAVKY.map((cesta) =>
    sestavitCookie(token, cesta, ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND, secure),
  );
}

export function hlavickyZapomenutiZastavky(secure: boolean): string[] {
  return CESTY_COOKIE_ZASTAVKY.map((cesta) => sestavitCookie("", cesta, 0, secure));
}

export function sestavitPresmerovaniVzkazu(
  puvod: string,
  identifikator: string,
  cookies: readonly string[],
): PresmerovaniVzkazu {
  const cil = new URL("/brana/vzkaz", puvod);
  cil.search = "";
  cil.hash = "";
  const slozena = cil.toString();
  const location =
    identifikator.length > 0 && slozena.includes(identifikator) ? `${cil.origin}/brana/vzkaz` : slozena;
  return {
    location,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
    cookies,
  };
}

function sestavitCookie(hodnota: string, cesta: string, maxAge: number, secure: boolean): string {
  const casti = [
    `${NAZEV_COOKIE_ZASTAVKY}=${hodnota}`,
    `Path=${cesta}`,
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) casti.push("Secure");
  return casti.join("; ");
}
