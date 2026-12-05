/**
 * Operace nad dokumentem spolupráce.
 * Žádný příkaz nesmí smazat záznam ani vrátit zneplatněný odkaz mezi platné.
 * Starší příkaz nesmí vrátit dřívější generaci života.
 * Nový život a výmaz po odstranění vyprázdní kontakt, odkazy nechají.
 */

import { jeNahodnyKlic } from "./nahoda";
import {
  prazdnaSpoluprace,
  SPOLUPRACE_MEZE,
  type SpolupraceDokument,
  type SpolupraceOdkaz,
  type SpolupraceZaznam,
} from "./typy";
import { jeCasSpoluprace, jeDatumOvereni, jeIdMista, validovatSpolupraci } from "./validace";

export const SPOLUPRACE_HLASKY = {
  neplatne: "Údaje spolupráce nejsou platné. Nic nebylo uloženo.",
  konflikt: "Změnu spolupráce mezitím upravil jiný zápis. Nic nebylo přepsáno.",
  vycerpano: "Souběžné zápisy spolupráce se nepodařilo sloučit. Nic nebylo přepsáno.",
  nedostupne: "Úložiště spolupráce je nedostupné. Nic nebylo uloženo.",
  nepotvrzeno: "Výsledek zápisu spolupráce se nepodařilo potvrdit. Místo zůstalo beze změny.",
  neplatnyDokument: "Dokument spolupráce je neplatný. Nebyl přepsán.",
  mistoNezalozeno: "Spolupráci se nepodařilo uložit. Místo nebylo založeno.",
  mistoNeodstraneno: "Spolupráci se nepodařilo zneplatnit. Místo nebylo odstraněno.",
  odkazNezapnut: "Neplatný odkaz nelze znovu zapnout. Nic nebylo uloženo.",
  odkazNenalezen: "Odkaz nebyl nalezen. Nic nebylo uloženo.",
  mistoChybi: "Místo neexistuje. Údaj spolupráce nebyl uložen.",
  odkazuJeMoc: "Další odkaz už nelze uložit. Nic nebylo změněno.",
} as const;

export type PrikazSpoluprace =
  | {
      typ: "novyZivot";
      mistoId: string;
      generace: string;
      predchozi: string | null;
      cas: string;
    }
  | {
      typ: "ulozitKontakt";
      mistoId: string;
      generace: string;
      telefon: string | null;
      poznamka: string | null;
      overeniKontaktu: string | null;
      cas: string;
    }
  | {
      typ: "vytvoritOdkaz";
      mistoId: string;
      generace: string;
      identifikator: string;
      cas: string;
    }
  | { typ: "zneplatnitIdentifikator"; identifikator: string; cas: string }
  | { typ: "zneplatnitZivot"; mistoId: string; generace: string; cas: string }
  | { typ: "vymazatKontakty"; mistoId: string; generace: string; cas: string };

export type RozhodnutiSpoluprace =
  | { typ: "hotovo"; dokument: SpolupraceDokument }
  | { typ: "zapsat"; dokument: SpolupraceDokument }
  | { typ: "neplatne"; hlaska: string };

export function stejnaSpoluprace(a: SpolupraceDokument, b: SpolupraceDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function najit(dokument: SpolupraceDokument, mistoId: string): SpolupraceZaznam | null {
  return dokument.zaznamy.find((zaznam) => zaznam.mistoId === mistoId) ?? null;
}

function nahradit(
  dokument: SpolupraceDokument,
  zaznam: SpolupraceZaznam,
): SpolupraceDokument | null {
  const vysledek = validovatSpolupraci({
    verze: dokument.verze,
    zaznamy: dokument.zaznamy.map((polozka) => (polozka.mistoId === zaznam.mistoId ? zaznam : polozka)),
  });
  return vysledek.ok ? vysledek.dokument : null;
}

function pridat(
  dokument: SpolupraceDokument | null,
  zaznam: SpolupraceZaznam,
): SpolupraceDokument | null {
  const zaklad = dokument ?? prazdnaSpoluprace();
  const vysledek = validovatSpolupraci({
    verze: zaklad.verze,
    zaznamy: [...zaklad.zaznamy, zaznam],
  });
  return vysledek.ok ? vysledek.dokument : null;
}

function prazdnyZaznam(mistoId: string, generace: string): SpolupraceZaznam {
  return {
    mistoId,
    generace,
    telefon: null,
    poznamka: null,
    overeniKontaktu: null,
    odkazy: [],
  };
}

function oznacitNeplatne(
  odkazy: readonly SpolupraceOdkaz[],
  vyber: (odkaz: SpolupraceOdkaz) => boolean,
  cas: string,
): { odkazy: SpolupraceOdkaz[]; zmena: boolean } {
  let zmena = false;
  const nove = odkazy.map((odkaz) => {
    if (!vyber(odkaz) || odkaz.stav !== "platny") return { ...odkaz };
    zmena = true;
    return { ...odkaz, stav: "neplatny" as const, zruseno: cas };
  });
  return { odkazy: nove, zmena };
}

function platnyVstupZivota(prikaz: Extract<PrikazSpoluprace, { typ: "novyZivot" }>): boolean {
  return (
    jeIdMista(prikaz.mistoId) &&
    jeNahodnyKlic(prikaz.generace) &&
    (prikaz.predchozi === null || jeNahodnyKlic(prikaz.predchozi)) &&
    prikaz.predchozi !== prikaz.generace &&
    jeCasSpoluprace(prikaz.cas)
  );
}

function rozhodnoutNovyZivot(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "novyZivot" }>,
): RozhodnutiSpoluprace {
  if (!platnyVstupZivota(prikaz)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  const dokument = zaklad ?? prazdnaSpoluprace();
  const zaznam = zaklad ? najit(zaklad, prikaz.mistoId) : null;
  if (!zaznam) {
    if (prikaz.predchozi !== null) return { typ: "hotovo", dokument };
    const pridany = pridat(zaklad, prazdnyZaznam(prikaz.mistoId, prikaz.generace));
    if (!pridany) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
    return { typ: "zapsat", dokument: pridany };
  }
  if (zaznam.generace === prikaz.generace) return { typ: "hotovo", dokument: zaklad ?? dokument };
  if (zaznam.generace !== prikaz.predchozi) return { typ: "hotovo", dokument: zaklad ?? dokument };
  const odkazy = oznacitNeplatne(zaznam.odkazy, () => true, prikaz.cas);
  const dalsi = nahradit(zaklad ?? dokument, {
    ...zaznam,
    generace: prikaz.generace,
    telefon: null,
    poznamka: null,
    overeniKontaktu: null,
    kontaktyUlozeny: prikaz.cas,
    odkazy: odkazy.odkazy,
  });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

function rozhodnoutKontakt(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "ulozitKontakt" }>,
): RozhodnutiSpoluprace {
  if (!jeIdMista(prikaz.mistoId) || !jeNahodnyKlic(prikaz.generace)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (prikaz.telefon !== null && (prikaz.telefon.length > SPOLUPRACE_MEZE.telefon || prikaz.telefon.trim() === "")) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (
    prikaz.poznamka !== null &&
    (prikaz.poznamka.length > SPOLUPRACE_MEZE.poznamka || prikaz.poznamka.trim() === "")
  ) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (prikaz.overeniKontaktu !== null && !jeDatumOvereni(prikaz.overeniKontaktu)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  const zaznam = zaklad ? najit(zaklad, prikaz.mistoId) : null;
  if (!zaznam) {
    if (!jeCasSpoluprace(prikaz.cas)) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
    const pridany = pridat(zaklad, {
      ...prazdnyZaznam(prikaz.mistoId, prikaz.generace),
      telefon: prikaz.telefon,
      poznamka: prikaz.poznamka,
      overeniKontaktu: prikaz.overeniKontaktu,
      kontaktyUlozeny: prikaz.cas,
    });
    if (!pridany) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
    return { typ: "zapsat", dokument: pridany };
  }
  if (zaznam.generace !== prikaz.generace) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.konflikt };
  }
  if (
    zaznam.telefon === prikaz.telefon &&
    zaznam.poznamka === prikaz.poznamka &&
    zaznam.overeniKontaktu === prikaz.overeniKontaktu
  ) {
    return { typ: "hotovo", dokument: zaklad ?? prazdnaSpoluprace() };
  }
  if (!jeCasSpoluprace(prikaz.cas)) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  const dalsi = nahradit(zaklad ?? prazdnaSpoluprace(), {
    ...zaznam,
    telefon: prikaz.telefon,
    poznamka: prikaz.poznamka,
    overeniKontaktu: prikaz.overeniKontaktu,
    kontaktyUlozeny: prikaz.cas,
  });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

function rozhodnoutVytvoreni(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "vytvoritOdkaz" }>,
): RozhodnutiSpoluprace {
  if (
    !jeIdMista(prikaz.mistoId) ||
    !jeNahodnyKlic(prikaz.generace) ||
    !jeNahodnyKlic(prikaz.identifikator) ||
    !jeCasSpoluprace(prikaz.cas)
  ) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  const zaznam = zaklad ? najit(zaklad, prikaz.mistoId) : null;
  if (!zaznam || zaznam.generace !== prikaz.generace) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  const jinde = (zaklad?.zaznamy ?? []).some((polozka) =>
    polozka.odkazy.some((odkaz) => odkaz.identifikator === prikaz.identifikator),
  );
  const vlastni = zaznam.odkazy.find((odkaz) => odkaz.identifikator === prikaz.identifikator);
  if (vlastni) {
    if (vlastni.stav === "platny" && vlastni.generace === prikaz.generace) {
      return { typ: "hotovo", dokument: zaklad ?? prazdnaSpoluprace() };
    }
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.odkazNezapnut };
  }
  if (jinde) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  if (zaznam.odkazy.length >= SPOLUPRACE_MEZE.odkazu) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.odkazuJeMoc };
  }
  const stare = oznacitNeplatne(zaznam.odkazy, () => true, prikaz.cas);
  const dalsi = nahradit(zaklad ?? prazdnaSpoluprace(), {
    ...zaznam,
    odkazy: [
      ...stare.odkazy,
      {
        identifikator: prikaz.identifikator,
        generace: prikaz.generace,
        stav: "platny",
        vytvoreno: prikaz.cas,
        zruseno: null,
      },
    ],
  });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

function rozhodnoutZneplatneniOdkazu(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "zneplatnitIdentifikator" }>,
): RozhodnutiSpoluprace {
  if (!jeNahodnyKlic(prikaz.identifikator) || !jeCasSpoluprace(prikaz.cas)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (!zaklad) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.odkazNenalezen };
  const zaznam = zaklad.zaznamy.find((polozka) =>
    polozka.odkazy.some((odkaz) => odkaz.identifikator === prikaz.identifikator),
  );
  if (!zaznam) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.odkazNenalezen };
  const odkaz = zaznam.odkazy.find((polozka) => polozka.identifikator === prikaz.identifikator);
  if (!odkaz) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.odkazNenalezen };
  if (odkaz.stav === "neplatny") return { typ: "hotovo", dokument: zaklad };
  const odkazy = oznacitNeplatne(
    zaznam.odkazy,
    (polozka) => polozka.identifikator === prikaz.identifikator,
    prikaz.cas,
  );
  const dalsi = nahradit(zaklad, { ...zaznam, odkazy: odkazy.odkazy });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

function rozhodnoutVymazaniKontaktu(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "vymazatKontakty" }>,
): RozhodnutiSpoluprace {
  if (!jeIdMista(prikaz.mistoId) || !jeNahodnyKlic(prikaz.generace)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (!zaklad) return { typ: "hotovo", dokument: prazdnaSpoluprace() };
  const zaznam = najit(zaklad, prikaz.mistoId);
  if (!zaznam || zaznam.generace !== prikaz.generace) return { typ: "hotovo", dokument: zaklad };
  if (zaznam.telefon === null && zaznam.poznamka === null && zaznam.overeniKontaktu === null) {
    return { typ: "hotovo", dokument: zaklad };
  }
  if (!jeCasSpoluprace(prikaz.cas)) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  const dalsi = nahradit(zaklad, {
    ...zaznam,
    telefon: null,
    poznamka: null,
    overeniKontaktu: null,
    kontaktyUlozeny: prikaz.cas,
  });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

function rozhodnoutZneplatneniZivota(
  zaklad: SpolupraceDokument | null,
  prikaz: Extract<PrikazSpoluprace, { typ: "zneplatnitZivot" }>,
): RozhodnutiSpoluprace {
  if (!jeIdMista(prikaz.mistoId) || !jeNahodnyKlic(prikaz.generace) || !jeCasSpoluprace(prikaz.cas)) {
    return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  }
  if (!zaklad) return { typ: "hotovo", dokument: prazdnaSpoluprace() };
  const zaznam = najit(zaklad, prikaz.mistoId);
  if (!zaznam) return { typ: "hotovo", dokument: zaklad };
  const odkazy = oznacitNeplatne(
    zaznam.odkazy,
    (odkaz) => odkaz.generace === prikaz.generace,
    prikaz.cas,
  );
  if (!odkazy.zmena) return { typ: "hotovo", dokument: zaklad };
  const dalsi = nahradit(zaklad, { ...zaznam, odkazy: odkazy.odkazy });
  if (!dalsi) return { typ: "neplatne", hlaska: SPOLUPRACE_HLASKY.neplatne };
  return { typ: "zapsat", dokument: dalsi };
}

/**
 * Vyhodnotí příkaz nad právě načteným dokumentem.
 * `null` znamená prokazatelně chybějící dokument, ne chybu čtení.
 */
export function rozhodnoutSpolupraci(
  zaklad: SpolupraceDokument | null,
  prikaz: PrikazSpoluprace,
): RozhodnutiSpoluprace {
  if (prikaz.typ === "novyZivot") return rozhodnoutNovyZivot(zaklad, prikaz);
  if (prikaz.typ === "ulozitKontakt") return rozhodnoutKontakt(zaklad, prikaz);
  if (prikaz.typ === "vytvoritOdkaz") return rozhodnoutVytvoreni(zaklad, prikaz);
  if (prikaz.typ === "zneplatnitIdentifikator") return rozhodnoutZneplatneniOdkazu(zaklad, prikaz);
  if (prikaz.typ === "zneplatnitZivot") return rozhodnoutZneplatneniZivota(zaklad, prikaz);
  return rozhodnoutVymazaniKontaktu(zaklad, prikaz);
}
