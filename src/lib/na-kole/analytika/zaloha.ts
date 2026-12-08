import type { BranaAnalytikaDokument } from "@/lib/brana/analytika/model";
import { UKAZATELE_KULTURNI } from "@/lib/brana/analytika/ukazatele";
import type { PolozkaRozsahu } from "./cteni";
import {
  ANALYTIKA_CAST,
  ANALYTIKA_PASMO,
  ANALYTIKA_VERZE_ZALOHY,
  DEFINICE_NAVSTEVY,
  NAVSTEVA_MIN_ODCHOD_MS,
  ODVOZENE_SPOLECNE,
  ODVOZENE_UKAZATELE,
  POZNAMKA_DOKLADU,
  POZNAMKA_POROVNANI,
  POZNAMKA_VYLOUCENI,
  PRAVIDLA_PRIRAZENI,
  SKLUZ_PRIRAZENI_MS,
  SPOLECNE_MERENI_OD,
  UKAZATELE_ANALYTIKY,
  UKAZATELE_SPOLECNE,
  VZTAH_K_BUDOUCIMU_CELKU,
  type MesicAnalytiky,
  type OdvozenyUkazatel,
  type UkazatelAnalytiky,
  type ZalohaAnalytiky,
} from "./typy";

export type VysledekZalohy =
  | { ok: true; zaloha: ZalohaAnalytiky }
  | { ok: false; duvod: "neuplna" | "neplatny-okamzik"; mesice: string[] };

function kopieUkazatelu(): UkazatelAnalytiky[] {
  return UKAZATELE_ANALYTIKY.map((polozka) => ({ ...polozka }));
}

function kopieOdvozenych(): OdvozenyUkazatel[] {
  return ODVOZENE_UKAZATELE.map((polozka) => ({ ...polozka }));
}

function kopieSpolecnych(): UkazatelAnalytiky[] {
  return UKAZATELE_SPOLECNE.map((polozka) => ({ ...polozka }));
}

function kopieOdvozenychSpolecnych(): OdvozenyUkazatel[] {
  return ODVOZENE_SPOLECNE.map((polozka) => ({ ...polozka }));
}

function kopieKulturnich(): UkazatelAnalytiky[] {
  return UKAZATELE_KULTURNI.map((polozka) => ({ ...polozka }));
}

/**
 * Sestaví samostatně zpracovatelný JSON celé předané historie.
 * Poškozený nebo nedostupný měsíc brání označit zálohu za kompletní.
 * Samotné sestavení nic nezapisuje.
 */
export function sestavitZalohuZCteni(
  polozky: readonly PolozkaRozsahu[],
  ted: Date,
): VysledekZalohy {
  if (!(ted instanceof Date) || Number.isNaN(ted.getTime())) {
    return { ok: false, duvod: "neplatny-okamzik", mesice: [] };
  }

  const problemy: string[] = [];
  const chybejici: string[] = [];
  const mesice: MesicAnalytiky[] = [];
  let predchozi = "";
  for (const polozka of polozky) {
    if (predchozi !== "" && polozka.mesic <= predchozi) {
      return { ok: false, duvod: "neuplna", mesice: [polozka.mesic] };
    }
    predchozi = polozka.mesic;
    if (polozka.cteni.stav === "neplatny" || polozka.cteni.stav === "nedostupne") {
      problemy.push(polozka.mesic);
      continue;
    }
    if (polozka.cteni.stav === "neexistuje") {
      chybejici.push(polozka.mesic);
      continue;
    }
    mesice.push(polozka.cteni.dokument);
  }
  if (problemy.length > 0) return { ok: false, duvod: "neuplna", mesice: problemy };

  const prvni = polozky[0]?.mesic;
  const posledni = polozky[polozky.length - 1]?.mesic;
  const stavDat =
    polozky.length === 0 || mesice.length === 0
      ? "prazdna"
      : chybejici.length > 0
        ? "sMezerami"
        : "souvisla";

  return {
    ok: true,
    zaloha: {
      verzeFormatu: ANALYTIKA_VERZE_ZALOHY,
      cast: ANALYTIKA_CAST,
      casovePasmo: ANALYTIKA_PASMO,
      ucel: "kompletni-historie",
      vytvoreno: ted.toISOString(),
      minOdchodNavstevyMs: NAVSTEVA_MIN_ODCHOD_MS,
      skluzPrirazeniMs: SKLUZ_PRIRAZENI_MS,
      definiceNavstevy: DEFINICE_NAVSTEVY,
      pravidlaPrirazeni: [...PRAVIDLA_PRIRAZENI],
      vztahKBudoucimuCelku: VZTAH_K_BUDOUCIMU_CELKU,
      porovnavani: POZNAMKA_POROVNANI,
      vylouceniVlastnichZarizeni: POZNAMKA_VYLOUCENI,
      poznamkaDokladu: POZNAMKA_DOKLADU,
      stavDat,
      rozsah: prvni && posledni ? { od: prvni, do: posledni } : null,
      chybejiciMesice: chybejici,
      ukazatele: kopieUkazatelu(),
      odvozeneUkazatele: kopieOdvozenych(),
      ukazateleSpolecne: kopieSpolecnych(),
      odvozeneUkazateleSpolecne: kopieOdvozenychSpolecnych(),
      ukazateleKulturni: kopieKulturnich(),
      zahajeniSpolecne: SPOLECNE_MERENI_OD,
      kulturni: { stav: "nepripojena" },
      mesice,
    },
  };
}

/**
 * Připojí kulturní dokument tak, jak je uložený.
 * Chybějící dokument zůstane výslovně neexistující a soubor se neoznačí za úplnou historii.
 * Dny se nedoplňují a nic se nezapisuje.
 */
export function pripojitKulturniHistorii(
  zaloha: ZalohaAnalytiky,
  kulturni: { stav: "neexistuje" } | { stav: "dokument"; dokument: BranaAnalytikaDokument },
): ZalohaAnalytiky {
  return {
    ...zaloha,
    ucel: kulturni.stav === "dokument" ? "kompletni-historie" : "bez-kulturniho-dokumentu",
    ukazateleKulturni: kopieKulturnich(),
    kulturni,
  };
}

export function serializovatZalohu(zaloha: ZalohaAnalytiky): string {
  return JSON.stringify(zaloha, null, 2);
}
