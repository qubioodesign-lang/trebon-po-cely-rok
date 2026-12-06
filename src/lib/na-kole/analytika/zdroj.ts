import { rozpoznatZdrojZAdresy } from "@/lib/brana/analytika/navsteva-klient";

export type ZdrojNavstevyNaKole =
  | { zdroj: "qr"; qrDesktop?: true }
  | { zdroj: "sdileni" }
  | { zdroj: "trebondnes" };

/**
 * Stejné pořadí a stejné značky jako kulturní BRÁNA.
 * Desktopový QR, ostatní QR, sdílený odkaz, trebondnes.cz.
 * WhatsApp a neznámá značka zdrojem nejsou.
 */
export function rozpoznatZdrojNavstevyNaKole(hledani: string | null | undefined): ZdrojNavstevyNaKole | null {
  const nalezeny = rozpoznatZdrojZAdresy(hledani);
  if (!nalezeny) return null;
  if (nalezeny.zdroj === "qr") {
    return nalezeny.qrDesktop ? { zdroj: "qr", qrDesktop: true } : { zdroj: "qr" };
  }
  return { zdroj: nalezeny.zdroj };
}
