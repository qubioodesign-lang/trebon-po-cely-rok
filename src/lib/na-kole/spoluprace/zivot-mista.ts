/**
 * Spojení dokumentu zastávek a dokumentu spolupráce.
 * Nový život se zapíše dřív, než vznikne zastávka se stejným ID, a začíná bez kontaktu.
 * Kontakty se mažou až po potvrzeném odstranění zastávky.
 * Když se život nepodaří potvrdit, zastávka se nezaloží a neodstraní.
 * Obnova ani úprava zastávky sem nepatří a generaci nemění.
 */

import type { NaKoleMisto } from "@/lib/na-kole/model";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "@/lib/na-kole/uloziste/klasifikace";
import {
  prikazOdebratMisto,
  prikazZalozitMisto,
  type NaKolePrikaz,
} from "@/lib/na-kole/uloziste/prikazy";
import {
  nacistNaKoleDokument,
  provestNaKolePrikaz,
  type NaKoleHistorieZapisu,
  type NaKoleUlozisteIo,
} from "@/lib/na-kole/uloziste/smycka";
import { NA_KOLE_HLASKY, type VysledekNaKoleZapisu } from "@/lib/na-kole/uloziste/vysledky";
import { overitIdentifikator } from "./overeni";
import { SPOLUPRACE_HLASKY } from "./prikazy";
import {
  nacistSpolupraci,
  provestPrikazSpoluprace,
  SPOLUPRACE_MAX_POKUSU_ZAPISU,
  type SpolupraceIo,
  type VysledekSpoluprace,
} from "./smycka";
import type { SpolupraceDokument } from "./typy";

const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

export type ZdrojeSpoluprace = {
  generace: () => string;
  identifikator: () => string;
  ted: () => string;
  historie?: NaKoleHistorieZapisu;
};

export type VysledekNovehoIdentifikatoru =
  | { stav: "vytvoren"; identifikator: string; mistoId: string }
  | Exclude<VysledekSpoluprace, { stav: "ulozeno" }>;

function zastavitZalozeni(
  vysledek: Exclude<VysledekSpoluprace, { stav: "ulozeno" }>,
): VysledekNaKoleZapisu {
  if (vysledek.stav === "neplatnyDokument") {
    return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
  }
  if (vysledek.stav === "nepotvrzeno") {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
  }
  if (vysledek.stav === "konflikt") {
    return { stav: "konflikt", duvod: "vycerpano", hlaska: NA_KOLE_HLASKY.vycerpano };
  }
  return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
}

function zastavitOdstraneni(
  vysledek: Exclude<VysledekSpoluprace, { stav: "ulozeno" }>,
): VysledekNaKoleZapisu {
  if (vysledek.stav === "neplatnyDokument") {
    return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
  }
  if (vysledek.stav === "nepotvrzeno") {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
  }
  if (vysledek.stav === "konflikt") {
    return { stav: "konflikt", duvod: "vycerpano", hlaska: NA_KOLE_HLASKY.vycerpano };
  }
  return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
}

function zaznamMista(dokument: SpolupraceDokument, mistoId: string) {
  return dokument.zaznamy.find((zaznam) => zaznam.mistoId === mistoId) ?? null;
}

async function existenceMista(
  mista: NaKoleUlozisteIo,
  mistoId: string,
): Promise<"ano" | "ne" | "nelze" | "neplatny"> {
  const cteni = await nacistNaKoleDokument(mista);
  if (cteni.stav === "nedostupne") return "nelze";
  if (cteni.stav === "neplatny") return "neplatny";
  if (cteni.stav === "neexistuje") return "ne";
  return cteni.dokument.mista.some((misto) => misto.id === mistoId) ? "ano" : "ne";
}

async function generaceJeUlozena(
  io: SpolupraceIo,
  mistoId: string,
  generace: string,
): Promise<"ano" | "ne" | "nelze"> {
  const cteni = await nacistSpolupraci(io);
  if (cteni.stav === "nedostupne" || cteni.stav === "neplatny") return "nelze";
  if (cteni.stav !== "platny") return "ne";
  const zaznam = zaznamMista(cteni.dokument, mistoId);
  return zaznam?.generace === generace ? "ano" : "ne";
}

async function kontaktyGeneraceJsouPrazdne(
  io: SpolupraceIo,
  mistoId: string,
  generace: string,
): Promise<"ano" | "ne" | "nelze"> {
  const cteni = await nacistSpolupraci(io);
  if (cteni.stav === "neexistuje") return "ano";
  if (cteni.stav !== "platny") return "nelze";
  const zaznam = zaznamMista(cteni.dokument, mistoId);
  if (!zaznam || zaznam.generace !== generace) return "ano";
  if (zaznam.telefon === null && zaznam.poznamka === null && zaznam.overeniKontaktu === null) {
    return "ano";
  }
  return "ne";
}

async function generaceNemaPlatnyOdkaz(
  io: SpolupraceIo,
  mistoId: string,
  generace: string,
): Promise<"ano" | "ne" | "nelze"> {
  const cteni = await nacistSpolupraci(io);
  if (cteni.stav === "neexistuje") return "ano";
  if (cteni.stav !== "platny") return "nelze";
  const zaznam = zaznamMista(cteni.dokument, mistoId);
  if (!zaznam) return "ano";
  const plati = zaznam.odkazy.some((odkaz) => odkaz.generace === generace && odkaz.stav === "platny");
  return plati ? "ne" : "ano";
}

function zapsatMisto(
  mista: NaKoleUlozisteIo,
  prikaz: NaKolePrikaz,
  historie: NaKoleHistorieZapisu | undefined,
): Promise<VysledekNaKoleZapisu> {
  return provestNaKolePrikaz(mista, prikaz, klasifikace, historie);
}

export async function zalozitMistoSNovymZivotem(
  mista: NaKoleUlozisteIo,
  spoluprace: SpolupraceIo,
  misto: NaKoleMisto,
  zdroje: Pick<ZdrojeSpoluprace, "generace" | "ted" | "historie">,
): Promise<VysledekNaKoleZapisu> {
  const existence = await existenceMista(mista, misto.id);
  if (existence === "nelze") return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
  if (existence === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
  }
  if (existence === "ano") {
    return zapsatMisto(mista, prikazZalozitMisto(misto), zdroje.historie);
  }

  const cteni = await nacistSpolupraci(spoluprace);
  if (cteni.stav === "nedostupne" || cteni.stav === "neplatny") {
    return zastavitZalozeni(
      cteni.stav === "neplatny"
        ? { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument }
        : { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne },
    );
  }
  const soucasny = cteni.stav === "platny" ? zaznamMista(cteni.dokument, misto.id) : null;
  const generace = zdroje.generace();
  const zivot = await provestPrikazSpoluprace(
    spoluprace,
    {
      typ: "novyZivot",
      mistoId: misto.id,
      generace,
      predchozi: soucasny?.generace ?? null,
      cas: zdroje.ted(),
    },
    klasifikace,
  );
  if (zivot.stav !== "ulozeno") return zastavitZalozeni(zivot);
  const potvrzeni = await generaceJeUlozena(spoluprace, misto.id, generace);
  if (potvrzeni !== "ano") {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
  }
  return zapsatMisto(mista, prikazZalozitMisto(misto), zdroje.historie);
}

export async function odstranitMistoAZneplatnitOdkazy(
  mista: NaKoleUlozisteIo,
  spoluprace: SpolupraceIo,
  puvodni: NaKoleMisto,
  zdroje: Pick<ZdrojeSpoluprace, "ted" | "historie">,
): Promise<VysledekNaKoleZapisu> {
  const existence = await existenceMista(mista, puvodni.id);
  if (existence === "nelze") return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
  if (existence === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: NA_KOLE_HLASKY.neplatnyDokument };
  }

  const cteni = await nacistSpolupraci(spoluprace);
  if (cteni.stav === "nedostupne" || cteni.stav === "neplatny") {
    return zastavitOdstraneni(
      cteni.stav === "neplatny"
        ? { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument }
        : { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne },
    );
  }
  const zaznam = cteni.stav === "platny" ? zaznamMista(cteni.dokument, puvodni.id) : null;
  if (zaznam) {
    const zruseni = await provestPrikazSpoluprace(
      spoluprace,
      {
        typ: "zneplatnitZivot",
        mistoId: puvodni.id,
        generace: zaznam.generace,
        cas: zdroje.ted(),
      },
      klasifikace,
    );
    if (zruseni.stav !== "ulozeno") return zastavitOdstraneni(zruseni);
    const potvrzeni = await generaceNemaPlatnyOdkaz(spoluprace, puvodni.id, zaznam.generace);
    if (potvrzeni !== "ano") {
      return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
    }
  }

  const smazani = await zapsatMisto(mista, prikazOdebratMisto(puvodni.id, puvodni), zdroje.historie);
  if (smazani.stav !== "ulozeno" || !zaznam) return smazani;

  const vymazani = await provestPrikazSpoluprace(
    spoluprace,
    { typ: "vymazatKontakty", mistoId: puvodni.id, generace: zaznam.generace, cas: zdroje.ted() },
    klasifikace,
  );
  if (vymazani.stav !== "ulozeno") {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
  }
  const prazdne = await kontaktyGeneraceJsouPrazdne(spoluprace, puvodni.id, zaznam.generace);
  if (prazdne !== "ano") {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_HLASKY.nepotvrzeno };
  }
  return smazani;
}

export async function ulozitKontaktMista(
  mista: NaKoleUlozisteIo,
  spoluprace: SpolupraceIo,
  mistoId: string,
  kontakt: {
    telefon: string | null;
    poznamka: string | null;
    overeniKontaktu: string | null;
  },
  zdroje: Pick<ZdrojeSpoluprace, "generace">,
): Promise<VysledekSpoluprace> {
  const existence = await existenceMista(mista, mistoId);
  if (existence === "nelze") return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
  if (existence === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
  }
  if (existence === "ne") return { stav: "neplatne", hlaska: SPOLUPRACE_HLASKY.mistoChybi };

  const cteni = await nacistSpolupraci(spoluprace);
  if (cteni.stav === "nedostupne") return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
  if (cteni.stav === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
  }
  const zaznam = cteni.stav === "platny" ? zaznamMista(cteni.dokument, mistoId) : null;
  const generace = zaznam?.generace ?? zdroje.generace();
  const vysledek = await provestPrikazSpoluprace(
    spoluprace,
    {
      typ: "ulozitKontakt",
      mistoId,
      generace,
      telefon: kontakt.telefon,
      poznamka: kontakt.poznamka,
      overeniKontaktu: kontakt.overeniKontaktu,
      cas: new Date().toISOString(),
    },
    klasifikace,
  );
  if (vysledek.stav !== "ulozeno") return vysledek;

  const poMiste = await existenceMista(mista, mistoId);
  if (poMiste === "ne") {
    const vymazani = await provestPrikazSpoluprace(
      spoluprace,
      { typ: "vymazatKontakty", mistoId, generace, cas: new Date().toISOString() },
      klasifikace,
    );
    if (vymazani.stav !== "ulozeno") {
      return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
    }
    return { stav: "neplatne", hlaska: SPOLUPRACE_HLASKY.mistoChybi };
  }
  if (poMiste !== "ano") return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };

  const poZapisu = await nacistSpolupraci(spoluprace);
  if (poZapisu.stav !== "platny") return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
  const aktualni = zaznamMista(poZapisu.dokument, mistoId);
  if (
    !aktualni ||
    aktualni.generace !== generace ||
    aktualni.telefon !== kontakt.telefon ||
    aktualni.poznamka !== kontakt.poznamka ||
    aktualni.overeniKontaktu !== kontakt.overeniKontaktu
  ) {
    return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
  }
  return vysledek;
}

export async function vytvoritIdentifikatorMista(
  mista: NaKoleUlozisteIo,
  spoluprace: SpolupraceIo,
  mistoId: string,
  zdroje: Pick<ZdrojeSpoluprace, "generace" | "identifikator" | "ted">,
): Promise<VysledekNovehoIdentifikatoru> {
  for (let pokus = 1; pokus <= SPOLUPRACE_MAX_POKUSU_ZAPISU; pokus += 1) {
    const existence = await existenceMista(mista, mistoId);
    if (existence === "nelze") return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
    if (existence === "neplatny") {
      return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
    }
    if (existence === "ne") return { stav: "neplatne", hlaska: SPOLUPRACE_HLASKY.mistoChybi };

    const cteni = await nacistSpolupraci(spoluprace);
    if (cteni.stav === "nedostupne") return { stav: "nedostupne", hlaska: SPOLUPRACE_HLASKY.nedostupne };
    if (cteni.stav === "neplatny") {
      return { stav: "neplatnyDokument", hlaska: SPOLUPRACE_HLASKY.neplatnyDokument };
    }
    let generace = cteni.stav === "platny" ? zaznamMista(cteni.dokument, mistoId)?.generace ?? null : null;
    if (!generace) {
      generace = zdroje.generace();
      const zivot = await provestPrikazSpoluprace(
        spoluprace,
        {
          typ: "novyZivot",
          mistoId,
          generace,
          predchozi: null,
          cas: zdroje.ted(),
        },
        klasifikace,
      );
      if (zivot.stav !== "ulozeno") return zivot;
      if ((await generaceJeUlozena(spoluprace, mistoId, generace)) !== "ano") {
        return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
      }
    }

    const identifikator = zdroje.identifikator();
    const vytvoreni = await provestPrikazSpoluprace(
      spoluprace,
      { typ: "vytvoritOdkaz", mistoId, generace, identifikator, cas: zdroje.ted() },
      klasifikace,
    );
    if (vytvoreni.stav !== "ulozeno") return vytvoreni;
    const po = await nacistSpolupraci(spoluprace);
    const misto = await existenceMista(mista, mistoId);
    if (po.stav === "platny" && misto === "ano") {
      const overeni = overitIdentifikator(po.dokument, identifikator, (id) => id === mistoId);
      if (overeni.stav === "platny") return { stav: "vytvoren", identifikator, mistoId };
    }
  }
  return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
}

export async function zneplatnitUlozenyIdentifikator(
  spoluprace: SpolupraceIo,
  identifikator: string,
  ted: () => string,
): Promise<VysledekSpoluprace> {
  const vysledek = await provestPrikazSpoluprace(
    spoluprace,
    { typ: "zneplatnitIdentifikator", identifikator, cas: ted() },
    klasifikace,
  );
  if (vysledek.stav !== "ulozeno") return vysledek;
  const cteni = await nacistSpolupraci(spoluprace);
  if (cteni.stav !== "platny") return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
  const nalez = cteni.dokument.zaznamy
    .flatMap((zaznam) => zaznam.odkazy)
    .find((odkaz) => odkaz.identifikator === identifikator);
  if (!nalez || nalez.stav !== "neplatny" || nalez.zruseno === null) {
    return { stav: "nepotvrzeno", hlaska: SPOLUPRACE_HLASKY.nepotvrzeno };
  }
  return vysledek;
}
