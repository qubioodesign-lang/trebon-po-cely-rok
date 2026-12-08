import "server-only";

import { dnesVPraze, pridatDny } from "@/lib/brana/cas";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { vytvoritBlobAnalytiky } from "./blob";
import { hraniceSpolecnehoMereni, jeSpolecneCteniPovolene } from "./zapnuti";
import { cistRozsah } from "./cteni";
import {
  mesiceProGraf,
  sestavitPodkladyGrafuNaKole,
  type MesicProGraf,
  type ObdobiGrafu,
  type VysledekPodkladu,
} from "./grafy";
import { sestavitPodkladySpolecne, type PrehledSpolecny } from "./grafy-spolecne";
import { textMesice } from "./prirazeni";
import type { PodkladSpolecnehoMesice } from "./validace";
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
  if (!jeSpolecneCteniPovolene()) return { stav: "mimoTest" };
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

export type NactenePodkladySpolecne =
  | { stav: "mimoTest" }
  | { stav: "nedostupne" }
  | {
      stav: "pripraveno";
      zkusebni: boolean;
      zahajeni: string | null;
      podklady: Record<ObdobiGrafu, PrehledSpolecny>;
    };

function prevestSpolecne(cteni: CteniMesice): PodkladSpolecnehoMesice {
  if (cteni.stav === "platny") return { stav: "platny", dny: cteni.dokument.spolecne?.dny ?? {} };
  if (cteni.stav === "neexistuje") return { stav: "neexistuje" };
  if (cteni.stav === "neplatny") return { stav: "neplatny" };
  return { stav: "nedostupne" };
}

/**
 * Společné řady v náhledu a v produkci. Jiný běh úložiště neotevře.
 * Nic se nezapisuje. Náhled má zkušební den, produkce prázdné zahájení.
 */
export async function nacistPodkladySpolecne(ted: Date = new Date()): Promise<NactenePodkladySpolecne> {
  if (!jeSpolecneCteniPovolene()) return { stav: "mimoTest" };
  const hranice = hraniceSpolecnehoMereni();
  const dnes = dnesVPraze(ted);
  const od = pridatDny(dnes, -364);
  const rozsah = await cistRozsah(vytvoritBlobAnalytiky(), textMesice(od.rok, od.mesic), textMesice(dnes.rok, dnes.mesic));
  if (!rozsah.ok) return { stav: "nedostupne" };

  const mesice: Record<string, PodkladSpolecnehoMesice> = {};
  for (const polozka of rozsah.polozky) mesice[polozka.mesic] = prevestSpolecne(polozka.cteni);
  return {
    stav: "pripraveno",
    zkusebni: jeNaKoleTestovaciBeh(),
    zahajeni: hranice,
    podklady: sestavitPodkladySpolecne(mesice, ted, hranice),
  };
}
