export { BlokPopisuCistDalGalerie } from "./BlokPopisuCistDalGalerie";

/** Veřejná nabídka Číst dál v galerii. Chybějící příznak znamená vypnuto. */
export function maZobrazitCistDalGalerie(polozka: {
  typ: string;
  cistDalAktivni?: boolean;
}): boolean {
  return polozka.typ === "prolnuti" && polozka.cistDalAktivni === true;
}

export function sestavitUrlCteniMeziBazinou(polozkaId: string): string {
  return `/mezi-bazinou-a-kavarnou?polozka=${encodeURIComponent(polozkaId)}`;
}
