/** Cesta NA KOLE – DNES. Bez období a bez vzhledu právě otevřené stránky. */
export const CESTA_SDILENI_NA_KOLE = "/na-kole?z=sdileni";

/** Adresa DNES na daném původu. Produkční host se sem nezapisuje. */
export function adresaSdileniNaKole(puvod: string): string {
  const zaklad = puvod.endsWith("/") ? puvod.slice(0, -1) : puvod;
  return `${zaklad}${CESTA_SDILENI_NA_KOLE}`;
}

/** Sdílení NA KOLE – Web Share API s fallbackem na schránku. Vždy DNES. */
export async function sdiletNaKole(): Promise<"sdileno" | "zkopirovano"> {
  const puvod = typeof window === "undefined" ? "" : window.location.origin;
  const url = adresaSdileniNaKole(puvod);
  const title = "BRÁNA do Třeboně";

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ title, url });
      return "sdileno";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
    }
  }

  await navigator.clipboard.writeText(url);
  return "zkopirovano";
}
