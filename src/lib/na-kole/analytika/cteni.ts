import { rozsahMesicu } from "./prirazeni";
import type { AnalytikaIo, CteniMesice } from "./zapis";

export type PolozkaRozsahu = {
  mesic: string;
  cteni: CteniMesice;
};

export type VysledekRozsahu =
  | { ok: true; polozky: PolozkaRozsahu[] }
  | { ok: false; duvod: "neplatny-rozsah" };

/**
 * Přečte každý měsíc v rozsahu zvlášť.
 * Chybějící měsíc nezakládá a do rozsahu se jen ohlásí.
 */
export async function cistRozsah(
  io: AnalytikaIo,
  od: string,
  doMesice: string,
): Promise<VysledekRozsahu> {
  const mesice = rozsahMesicu(od, doMesice);
  if (!mesice) return { ok: false, duvod: "neplatny-rozsah" };

  const polozky: PolozkaRozsahu[] = [];
  for (const mesic of mesice) {
    try {
      const cteni = await io.nacist(mesic);
      polozky.push({ mesic, cteni });
    } catch {
      polozky.push({ mesic, cteni: { stav: "nedostupne" } });
    }
  }
  return { ok: true, polozky };
}
