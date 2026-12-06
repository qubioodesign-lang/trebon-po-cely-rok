import "server-only";

import { dnesVPraze, pridatDny } from "@/lib/brana/cas";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { vytvoritBlobAnalytiky } from "./blob";
import { cistRozsah } from "./cteni";
import {
  mesiceProGraf,
  sestavitPodkladyGrafuNaKole,
  type MesicProGraf,
  type VysledekPodkladu,
} from "./grafy";
import { textMesice } from "./prirazeni";
import type { CteniMesice } from "./zapis";

export type NactenePodklady =
  | { stav: "mimoTest" }
  | { stav: "nedostupne" }
  | ({ stav: "pripraveno" } & Extract<VysledekPodkladu, { ok: true }>)
  | ({ stav: "poskozeno" | "nedostupne" } & Extract<VysledekPodkladu, { ok: false }>);

function prevest(cteni: CteniMesice): MesicProGraf {
  if (cteni.stav === "platny") return { stav: "platny", dny: cteni.dokument.dny };
  if (cteni.stav === "neexistuje") return { stav: "chybi" };
  if (cteni.stav === "neplatny") return { stav: "poskozeny" };
  return { stav: "nedostupny" };
}

/** Přečte jen měsíce potřebné pro grafy. Nic nezakládá a nic nezapisuje. */
export async function nacistPodkladyGrafuNaKole(ted: Date = new Date()): Promise<NactenePodklady> {
  if (!jeNaKoleTestovaciBeh()) return { stav: "mimoTest" };
  const dnes = dnesVPraze(ted);
  const od = pridatDny(dnes, -364);
  const rozsah = await cistRozsah(vytvoritBlobAnalytiky(), textMesice(od.rok, od.mesic), textMesice(dnes.rok, dnes.mesic));
  if (!rozsah.ok) return { ok: false, stav: "nedostupne", duvod: "nedostupne", mesice: mesiceProGraf(dnes) };

  const mesice: Record<string, MesicProGraf> = {};
  for (const polozka of rozsah.polozky) mesice[polozka.mesic] = prevest(polozka.cteni);
  const vysledek = sestavitPodkladyGrafuNaKole(mesice, ted);
  if (!vysledek.ok) return { stav: vysledek.duvod, ...vysledek };
  return { stav: "pripraveno", ...vysledek };
}
