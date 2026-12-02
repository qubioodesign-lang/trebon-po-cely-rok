import { NA_KOLE_VERZE_DOKUMENTU, type NaKoleDokument } from "@/lib/na-kole/model";
import { ID_BEZPECNOSTNI_ZALOHY_UKLIDU } from "./obalka";
import { popisZivehoDokumentu } from "./prehled";
import { dokumentyPraktickeZkouskyZalohy } from "./zkouska";
import type {
  NacteniZivehoDokumentu,
  VysledekSeznamuZaloh,
  VysledekSmazaniZalohy,
  VysledekStazeniZalohy,
} from "./operace";

/**
 * Odstraní jen jednu určenou bezpečnostní zálohu praktické zkoušky.
 * Před smazáním znovu ověří identifikátor a obsah.
 * Živý dokument nezapisuje a další zálohu nevytvoří.
 */

export { ID_BEZPECNOSTNI_ZALOHY_UKLIDU } from "./obalka";

type SBranou<T> =
  | T
  | { stav: "neprihlaseno"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string };

export type VysledekAbsenceZalohy =
  | { stav: "chybi"; hlaska: string }
  | { stav: "existuje"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string }
  | { stav: "neplatneId"; hlaska: string };

export type UklidZalohyIo = {
  nacist: () => Promise<SBranou<NacteniZivehoDokumentu>>;
  seznam: () => Promise<SBranou<VysledekSeznamuZaloh>>;
  stahnout: (id: string) => Promise<SBranou<VysledekStazeniZalohy>>;
  smazat: (id: string) => Promise<SBranou<VysledekSmazaniZalohy>>;
  overitAbsenci: (id: string) => Promise<SBranou<VysledekAbsenceZalohy>>;
};

export type KrokUkliduZalohy = {
  nazev: string;
  stav: "prosel" | "selhaniPredZapisem" | "nepotvrzeno" | "neshoda" | "zastaveno";
  poznamka: string;
};

export type VysledekUkliduZalohy = {
  vysledek: "prosel" | "zastaveno" | "selhaniPredZapisem" | "nepotvrzeno" | "neshoda";
  zaver: string;
  skutecnyStav: string;
  kroky: readonly KrokUkliduZalohy[];
};

type Ukonceni = Exclude<VysledekUkliduZalohy["vysledek"], "prosel">;

function stejnyDokument(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function jeBezpecnostniObsah(dokument: NaKoleDokument): boolean {
  const ocekavane = dokumentyPraktickeZkouskyZalohy();
  return ocekavane !== null && stejnyDokument(dokument, ocekavane.predObnovou);
}

function textHlasky(hodnota: object, nahradni: string): string {
  if (!("hlaska" in hodnota) || typeof hodnota.hlaska !== "string" || hodnota.hlaska.trim() === "") {
    return nahradni;
  }
  return hodnota.hlaska;
}

export async function spustitUklidBezpecnostniZalohy(
  io: UklidZalohyIo,
): Promise<VysledekUkliduZalohy> {
  const kroky: KrokUkliduZalohy[] = [];
  const id = ID_BEZPECNOSTNI_ZALOHY_UKLIDU;

  const skoncit = async (
    ukonceni: Ukonceni,
    nazev: string,
    poznamka: string,
    zaver: string,
  ): Promise<VysledekUkliduZalohy> => {
    let skutecnyStav = "Skutečný stav se nepodařilo načíst. Další mazání neproběhlo.";
    try {
      const cteni = await io.nacist();
      if (cteni.stav === "neprihlaseno" || (cteni.stav === "nedostupne" && "hlaska" in cteni)) {
        skutecnyStav = textHlasky(cteni, skutecnyStav);
      } else {
        skutecnyStav = popisZivehoDokumentu(cteni);
      }
    } catch {
      skutecnyStav = "Skutečný stav se nepodařilo načíst. Další mazání neproběhlo.";
    }
    return {
      vysledek: ukonceni,
      zaver,
      skutecnyStav,
      kroky: [...kroky, { nazev, stav: ukonceni, poznamka }],
    };
  };

  const ocekavane = dokumentyPraktickeZkouskyZalohy();
  if (!ocekavane) {
    return skoncit(
      "selhaniPredZapisem",
      "Příprava ověření",
      "Očekávaný obsah zkoušky není k dispozici.",
      "Nic nebylo smazáno.",
    );
  }

  let cteni: Awaited<ReturnType<UklidZalohyIo["nacist"]>>;
  try {
    cteni = await io.nacist();
  } catch {
    return skoncit("selhaniPredZapisem", "Živý dokument", "Dokument se nepodařilo načíst.", "Nic nebylo smazáno.");
  }
  if (cteni.stav === "neprihlaseno" || cteni.stav === "nedostupne") {
    return skoncit(
      "zastaveno",
      "Živý dokument",
      textHlasky(cteni, "Dokument se nepodařilo načíst."),
      "Nic nebylo smazáno.",
    );
  }
  if (cteni.stav !== "platny" || cteni.dokument.verze !== NA_KOLE_VERZE_DOKUMENTU || cteni.dokument.mista.length !== 0) {
    return skoncit(
      "zastaveno",
      "Živý dokument",
      "Dokument není platný a prázdný. Úklid se nespustil.",
      "Nic nebylo smazáno.",
    );
  }
  const etag = cteni.etag;
  kroky.push({ nazev: "Živý dokument", stav: "prosel", poznamka: "Verze 1, míst: 0." });

  let seznam: Awaited<ReturnType<UklidZalohyIo["seznam"]>>;
  try {
    seznam = await io.seznam();
  } catch {
    return skoncit("selhaniPredZapisem", "Jediná záloha", "Seznam záloh se nepodařilo načíst.", "Nic nebylo smazáno.");
  }
  if (seznam.stav !== "nacteno") {
    return skoncit("zastaveno", "Jediná záloha", textHlasky(seznam, "Seznam záloh se nepodařilo načíst."), "Nic nebylo smazáno.");
  }
  if (seznam.polozky.length !== 1 || seznam.polozky[0]?.id !== id) {
    return skoncit(
      "zastaveno",
      "Jediná záloha",
      "V úložišti není právě tato jediná záloha. Jiný soubor se nesmazal.",
      "Nic nebylo smazáno.",
    );
  }
  kroky.push({ nazev: "Jediná záloha", stav: "prosel", poznamka: id });

  let soubor: Awaited<ReturnType<UklidZalohyIo["stahnout"]>>;
  try {
    soubor = await io.stahnout(id);
  } catch {
    return skoncit("selhaniPredZapisem", "Testovací obsah", "Zálohu se nepodařilo načíst.", "Nic nebylo smazáno.");
  }
  if (soubor.stav !== "soubor" || !jeBezpecnostniObsah(soubor.zaloha.dokument)) {
    return skoncit(
      "zastaveno",
      "Testovací obsah",
      "Obsah není stav před obnovou z praktické zkoušky. Záloha zůstala.",
      "Nic nebylo smazáno.",
    );
  }
  kroky.push({
    nazev: "Testovací obsah",
    stav: "prosel",
    poznamka: "Je v ní jen změněný rybník, hájenka v ní není.",
  });

  let predSmazanim: Awaited<ReturnType<UklidZalohyIo["nacist"]>>;
  try {
    predSmazanim = await io.nacist();
  } catch {
    return skoncit(
      "selhaniPredZapisem",
      "Živý dokument",
      "Dokument se před smazáním nepodařilo znovu načíst.",
      "Nic nebylo smazáno.",
    );
  }
  if (predSmazanim.stav === "neprihlaseno" || predSmazanim.stav === "nedostupne") {
    return skoncit(
      "selhaniPredZapisem",
      "Živý dokument",
      textHlasky(predSmazanim, "Dokument se před smazáním nepodařilo znovu načíst."),
      "Nic nebylo smazáno.",
    );
  }
  if (
    predSmazanim.stav !== "platny" ||
    predSmazanim.etag !== etag ||
    predSmazanim.dokument.mista.length !== 0
  ) {
    return skoncit(
      "zastaveno",
      "Živý dokument",
      "Dokument se před smazáním změnil. Záloha zůstala.",
      "Nic nebylo smazáno.",
    );
  }

  let smazani: Awaited<ReturnType<UklidZalohyIo["smazat"]>>;
  try {
    smazani = await io.smazat(id);
  } catch {
    return skoncit(
      "nepotvrzeno",
      "Smazání zálohy",
      "Smazání se nepodařilo dokončit.",
      "Výsledek smazání není potvrzený. Další zálohy jsem nemazal.",
    );
  }
  if (smazani.stav === "nepotvrzeno" || smazani.stav === "nedostupne" || smazani.stav === "neprihlaseno") {
    return skoncit(
      "nepotvrzeno",
      "Smazání zálohy",
      textHlasky(smazani, "Smazání zálohy se nepodařilo potvrdit."),
      "Výsledek smazání není potvrzený. Další zálohy jsem nemazal.",
    );
  }
  if (smazani.stav !== "smazano") {
    return skoncit(
      "selhaniPredZapisem",
      "Smazání zálohy",
      textHlasky(smazani, "Zálohu se nepodařilo smazat."),
      "Záloha se nesmazala. Další soubory jsem nemazal.",
    );
  }
  kroky.push({ nazev: "Smazání zálohy", stav: "prosel", poznamka: smazani.hlaska });

  let absence: Awaited<ReturnType<UklidZalohyIo["overitAbsenci"]>>;
  try {
    absence = await io.overitAbsenci(id);
  } catch {
    return skoncit(
      "nepotvrzeno",
      "Soubor po smazání",
      "Opakované čtení se nepodařilo.",
      "Smazání mechanismus potvrdil, ale opakované čtení ne. Další zálohy jsem nemazal.",
    );
  }
  if (absence.stav !== "chybi") {
    return skoncit(
      absence.stav === "existuje" ? "neshoda" : "nepotvrzeno",
      "Soubor po smazání",
      textHlasky(absence, "Absenci souboru se nepodařilo ověřit."),
      "Další zálohy jsem nemazal.",
    );
  }
  kroky.push({ nazev: "Soubor po smazání", stav: "prosel", poznamka: "Záloha v úložišti není." });

  let potom: Awaited<ReturnType<UklidZalohyIo["seznam"]>>;
  try {
    potom = await io.seznam();
  } catch {
    return skoncit(
      "nepotvrzeno",
      "Prázdný seznam",
      "Seznam se po smazání nepodařilo načíst.",
      "Další zálohy jsem nemazal.",
    );
  }
  if (potom.stav !== "nacteno") {
    return skoncit(
      "nepotvrzeno",
      "Prázdný seznam",
      textHlasky(potom, "Seznam se po smazání nepodařilo načíst."),
      "Další zálohy jsem nemazal.",
    );
  }
  if (potom.polozky.length !== 0) {
    return skoncit(
      "neshoda",
      "Prázdný seznam",
      "V seznamu zůstala další záloha. Tu jsem nesmazal.",
      "Další zálohy jsem nemazal.",
    );
  }
  kroky.push({ nazev: "Prázdný seznam", stav: "prosel", poznamka: "Seznam záloh je prázdný." });

  let zaverDokument: Awaited<ReturnType<UklidZalohyIo["nacist"]>>;
  try {
    zaverDokument = await io.nacist();
  } catch {
    return skoncit(
      "nepotvrzeno",
      "Živý dokument po úklidu",
      "Dokument se po smazání nepodařilo načíst.",
      "Další zálohy jsem nemazal.",
    );
  }
  if (zaverDokument.stav === "neprihlaseno" || zaverDokument.stav === "nedostupne") {
    return skoncit(
      "nepotvrzeno",
      "Živý dokument po úklidu",
      textHlasky(zaverDokument, "Dokument se po smazání nepodařilo načíst."),
      "Další zálohy jsem nemazal.",
    );
  }
  if (
    zaverDokument.stav !== "platny" ||
    zaverDokument.etag !== etag ||
    zaverDokument.dokument.verze !== NA_KOLE_VERZE_DOKUMENTU ||
    zaverDokument.dokument.mista.length !== 0
  ) {
    return skoncit(
      "neshoda",
      "Živý dokument po úklidu",
      "Dokument po úklidu nesedí s prázdným stavem před smazáním.",
      "Živý dokument jsem nezapisoval. Další zálohy jsem nemazal.",
    );
  }
  kroky.push({
    nazev: "Živý dokument po úklidu",
    stav: "prosel",
    poznamka: "Zůstává platný. Verze 1, míst: 0.",
  });

  return {
    vysledek: "prosel",
    zaver: `Záloha ${id} v úložišti není. Seznam záloh je prázdný. Živý dokument je platný, míst: 0.`,
    skutecnyStav: popisZivehoDokumentu(zaverDokument),
    kroky,
  };
}
