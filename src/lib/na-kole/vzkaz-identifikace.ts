import { createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { branaVerejnaCesta } from "@/lib/brana/cesty";
import { jeNahodnyKlic } from "@/lib/na-kole/spoluprace/nahoda";

/** Jedna paměť zastávky. Prohlížeč ji pošle jen formuláři a jeho odeslání. */
export const NAZEV_COOKIE_ZASTAVKY = "nk-zastavka";

/** Jen veřejný formulář, jeho testovací cesta a odeslání. Ne celá BRÁNA. */
export const CESTY_COOKIE_ZASTAVKY = ["/vzkaz", "/brana/vzkaz", "/api/brana/vzkaz"] as const;

/** Paměť telefonu. Platnost odkazu se jí neřídí. */
export const ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND = 60 * 60 * 24 * 365;

const UCEL = "nk-zastavka";
const UCEL_ZOBRAZENI = "nk-zobrazeni";
const MAX_DELKA_TOKENU = 512;
const MAX_NAZEV_ZASTAVKY = 160;
const VZOR_ID_MISTA = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

export type ZobrazeniZastavky = {
  mistoId: string;
  generace: string;
  nazev: string;
};

export type StavCookieZastavky =
  | { stav: "zadna" }
  | { stav: "neplatna" }
  | { stav: "nedostupne" }
  | { stav: "platna"; nazev: string; mistoId: string; generace: string };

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
 * Uloží se jen zobrazená zastávka stejné generace.
 * Neshoda ani odpadlá identifikace se neuloží jako anonymní vzkaz.
 * Neověřená paměť se také neodešle jako anonymní.
 */
export function rozhodnoutOdeslani(vstup: {
  ocekavaIdentifikaci: boolean;
  cookie: StavCookieZastavky;
  zobrazeni?: ZobrazeniZastavky | null;
}): { stav: "anonymni" | "odmitnout" | "ulozit"; smazat: boolean; hlaseni: boolean } {
  const zobrazeni = vstup.zobrazeni ?? null;
  if (vstup.cookie.stav === "platna") {
    if (
      vstup.ocekavaIdentifikaci &&
      zobrazeni &&
      zobrazeni.mistoId === vstup.cookie.mistoId &&
      zobrazeni.generace === vstup.cookie.generace &&
      zobrazeni.nazev === vstup.cookie.nazev
    ) {
      return { stav: "ulozit", smazat: false, hlaseni: false };
    }
    return { stav: "odmitnout", smazat: false, hlaseni: true };
  }
  if (vstup.ocekavaIdentifikaci) {
    return { stav: "odmitnout", smazat: vstup.cookie.stav === "neplatna", hlaseni: true };
  }
  if (vstup.cookie.stav === "nedostupne") return { stav: "odmitnout", smazat: false, hlaseni: false };
  if (vstup.cookie.stav === "neplatna") return { stav: "anonymni", smazat: true, hlaseni: false };
  return { stav: "anonymni", smazat: false, hlaseni: false };
}

/** Krátké potvrzení zobrazené zastávky. Nenese identifikátor odkazu. */
export function potvrzeniZobrazeni(
  mistoId: string,
  generace: string,
  nazev: string,
  tajemstvi: Uint8Array,
): string | null {
  if (!VZOR_ID_MISTA.test(mistoId) || !jeNahodnyKlic(generace)) return null;
  if (nazev.length === 0 || nazev.length > MAX_NAZEV_ZASTAVKY || nazev.trim() !== nazev) return null;
  return createHmac("sha256", tajemstvi)
    .update(UCEL_ZOBRAZENI)
    .update("\0")
    .update(mistoId)
    .update("\0")
    .update(generace)
    .update("\0")
    .update(nazev)
    .digest("base64url");
}

export function overitZobrazeni(
  cookie: StavCookieZastavky,
  nazev: string | null,
  potvrzeni: string | null,
  tajemstvi: Uint8Array,
): ZobrazeniZastavky | null {
  if (cookie.stav !== "platna" || nazev === null || potvrzeni === null) return null;
  if (nazev !== cookie.nazev) return null;
  const ocekavane = potvrzeniZobrazeni(cookie.mistoId, cookie.generace, cookie.nazev, tajemstvi);
  if (!ocekavane || !potvrzeniSedi(potvrzeni, ocekavane)) return null;
  return { mistoId: cookie.mistoId, generace: cookie.generace, nazev: cookie.nazev };
}

function potvrzeniSedi(prijate: string, ocekavane: string): boolean {
  const a = Buffer.from(prijate);
  const b = Buffer.from(ocekavane);
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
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
  const zdroj = new URL(puvod);
  const cesta = branaVerejnaCesta("vzkaz", zdroj.hostname);
  const cil = new URL(cesta, zdroj.origin);
  cil.search = "";
  cil.hash = "";
  const slozena = cil.toString();
  const location =
    identifikator.length > 0 && slozena.includes(identifikator) ? `${cil.origin}${cesta}` : slozena;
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
