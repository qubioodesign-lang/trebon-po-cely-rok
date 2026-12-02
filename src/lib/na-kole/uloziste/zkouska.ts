import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "@/lib/na-kole/model";
import {
  prikazNahraditMisto,
  prikazOdebratMisto,
  prikazZalozitMisto,
  type NaKolePrikaz,
} from "./prikazy";
import type { NacteniNaKoleDokumentu, VysledekNaKoleZapisu } from "./vysledky";

/**
 * Ověřený průběh praktické zkoušky pro automatické testy.
 * Sám na úložiště nesahá. Budoucí administrace používá stejné příkazy.
 * Když dokument už obsahuje místo, průběh se zastaví bez zápisu.
 */

const ID_MISTA = "fiktivni-hajenka";
const NAZEV_MISTA = "Fiktivní hájenka";

const zavreno: NaKoleStavDne = { stav: "zavreno" };

export type KrokZkouskyUlozeni = {
  nazev: string;
  stav: "prosel" | "zastaveno";
  poznamka: string;
};

export type VysledekZkouskyUlozeniNaKole = {
  vysledek: "prosel" | "zastaveno";
  zaver: string;
  skutecnyStav: string;
  kroky: readonly KrokZkouskyUlozeni[];
};

export type ZakladZkouskyUlozeni = {
  nacist: () => Promise<NacteniNaKoleDokumentu>;
  ulozit: (prikaz: NaKolePrikaz) => Promise<VysledekNaKoleZapisu>;
};

function sestavitMisto(sobota: NaKoleStavDne): unknown {
  const tyden = Object.fromEntries(
    NA_KOLE_DNY.map((den) => [den, den === "sobota" ? sobota : zavreno]),
  );
  return {
    id: ID_MISTA,
    nazev: NAZEV_MISTA,
    mistopis: null,
    odkazMapy: null,
    verejne: false,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 1,
    zdroje: [],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden },
    sezony: [],
    vyjimky: [],
  };
}

function ocekavaneMisto(od: string, konec: string): NaKoleMisto | null {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [sestavitMisto({ stav: "otevreno", intervaly: [{ od, do: konec }] })],
  });
  if (!vysledek.ok) return null;
  return vysledek.dokument.mista[0] ?? null;
}

function popisCteni(cteni: NacteniNaKoleDokumentu): string {
  if (cteni.stav === "neexistuje") return "Dokument neexistuje.";
  if (cteni.stav === "nedostupne") return "Úložiště se nepodařilo přečíst.";
  if (cteni.stav === "neplatny") return "Dokument existuje, ale je neplatný.";
  if (cteni.dokument.mista.length === 0) return "Dokument je platný a neobsahuje žádné místo.";
  const id = cteni.dokument.mista.map((misto) => misto.id).join(", ");
  return `Dokument je platný a obsahuje místa: ${id}.`;
}

function popisZapisu(vysledek: VysledekNaKoleZapisu): string {
  if (vysledek.stav === "ulozeno") return "Uloženo.";
  if (vysledek.stav === "neplatne") return "Neplatné údaje. Nic dalšího jsem nezapisoval.";
  if (vysledek.stav === "konflikt") return "Konflikt změn. Nic dalšího jsem nezapisoval.";
  if (vysledek.stav === "nedostupne") return "Úložiště je nedostupné. Nic dalšího jsem nezapisoval.";
  if (vysledek.stav === "nepotvrzeno") return "Výsledek zápisu se nepotvrdil. Nic dalšího jsem nezapisoval.";
  return "Uložený dokument je neplatný. Nic dalšího jsem nezapisoval.";
}

function mistoVDokumentu(dokument: NaKoleDokument): NaKoleMisto | null {
  if (dokument.mista.length !== 1) return null;
  const misto = dokument.mista[0];
  if (!misto || misto.id !== ID_MISTA) return null;
  return misto;
}

function stejneMisto(a: NaKoleMisto, b: NaKoleMisto): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sobotaSedi(misto: NaKoleMisto | null, ocekavane: NaKoleMisto): boolean {
  if (!misto || misto.bezny.tyden.sobota.stav !== "otevreno") return false;
  return (
    JSON.stringify(misto.bezny.tyden.sobota) === JSON.stringify(ocekavane.bezny.tyden.sobota)
  );
}

async function nacistBezpecne(
  io: ZakladZkouskyUlozeni,
): Promise<NacteniNaKoleDokumentu | null> {
  try {
    return await io.nacist();
  } catch {
    return null;
  }
}

function zastaveno(
  kroky: KrokZkouskyUlozeni[],
  nazev: string,
  poznamka: string,
  cteni: NacteniNaKoleDokumentu | null,
): VysledekZkouskyUlozeniNaKole {
  kroky.push({ nazev, stav: "zastaveno", poznamka });
  return {
    vysledek: "zastaveno",
    zaver: "Zkouška se zastavila. Další zápis jsem neprovedl.",
    skutecnyStav: cteni ? popisCteni(cteni) : "Stav dokumentu se nepodařilo načíst.",
    kroky,
  };
}

/**
 * Založí fiktivní hájenku, ověří ji novým načtením, změní sobotu,
 * znovu načte a pak odstraní jen toto místo.
 * Při nesouladu nebo chybě další zápis nepokračuje.
 */
export async function spustitZkouskuUlozeniNaKole(
  io: ZakladZkouskyUlozeni,
): Promise<VysledekZkouskyUlozeniNaKole> {
  const kroky: KrokZkouskyUlozeni[] = [];
  const puvodni = ocekavaneMisto("11:00", "02:00");
  const zmenene = ocekavaneMisto("10:00", "18:00");
  if (!puvodni || !zmenene) {
    return zastaveno(
      kroky,
      "příprava fiktivního místa",
      "Fiktivní místo nejde sestavit.",
      null,
    );
  }

  const start = await nacistBezpecne(io);
  if (!start) {
    return zastaveno(kroky, "počáteční načtení", "Čtení dokumentu selhalo.", null);
  }
  if (start.stav === "nedostupne" || start.stav === "neplatny") {
    return zastaveno(kroky, "počáteční načtení", popisCteni(start), start);
  }
  if (start.stav === "platny" && start.dokument.mista.length > 0) {
    return zastaveno(
      kroky,
      "počáteční načtení",
      "Dokument už obsahuje místa. Nic jsem nezapsal.",
      start,
    );
  }

  const zalozeni = await io.ulozit(prikazZalozitMisto(puvodni));
  if (zalozeni.stav !== "ulozeno") {
    return zastaveno(kroky, "založení fiktivního místa", popisZapisu(zalozeni), await nacistBezpecne(io));
  }
  kroky.push({
    nazev: "založení fiktivního místa",
    stav: "prosel",
    poznamka: "Fiktivní hájenka se uložila.",
  });

  const poZalozeni = await nacistBezpecne(io);
  const mistoPoZalozeni =
    poZalozeni?.stav === "platny" ? mistoVDokumentu(poZalozeni.dokument) : null;
  if (!poZalozeni || !mistoPoZalozeni || !stejneMisto(mistoPoZalozeni, puvodni)) {
    return zastaveno(
      kroky,
      "nové načtení a shoda údajů",
      "Nově načtené údaje nesedí se založeným místem.",
      poZalozeni,
    );
  }
  kroky.push({
    nazev: "nové načtení a shoda údajů",
    stav: "prosel",
    poznamka: "Sobota je 11:00–02:00, neděle je zavřená a místo je neveřejné.",
  });

  const zmena = await io.ulozit(prikazNahraditMisto(ID_MISTA, mistoPoZalozeni, zmenene));
  if (zmena.stav !== "ulozeno") {
    return zastaveno(kroky, "změna otevírací doby", popisZapisu(zmena), await nacistBezpecne(io));
  }
  kroky.push({
    nazev: "změna otevírací doby",
    stav: "prosel",
    poznamka: "Sobota se změnila na 10:00–18:00.",
  });

  const poZmene = await nacistBezpecne(io);
  const mistoPoZmene = poZmene?.stav === "platny" ? mistoVDokumentu(poZmene.dokument) : null;
  if (!poZmene || !mistoPoZmene || !stejneMisto(mistoPoZmene, zmenene)) {
    const sediSobota = sobotaSedi(mistoPoZmene, zmenene);
    return zastaveno(
      kroky,
      sediSobota ? "zachování nezměněných údajů" : "nové načtení a shoda změny",
      sediSobota
        ? "Sobota sedí, ale jiný údaj se změnil."
        : "Nově načtená otevírací doba nesedí.",
      poZmene,
    );
  }
  kroky.push({
    nazev: "nové načtení a shoda změny",
    stav: "prosel",
    poznamka: "Sobota je 10:00–18:00.",
  });
  kroky.push({
    nazev: "zachování nezměněných údajů",
    stav: "prosel",
    poznamka: "Název, neděle, neveřejnost a ostatní dny zůstaly.",
  });

  const odstraneni = await io.ulozit(prikazOdebratMisto(ID_MISTA, mistoPoZmene));
  if (odstraneni.stav !== "ulozeno") {
    return zastaveno(
      kroky,
      "odstranění pouze fiktivního místa",
      popisZapisu(odstraneni),
      await nacistBezpecne(io),
    );
  }
  kroky.push({
    nazev: "odstranění pouze fiktivního místa",
    stav: "prosel",
    poznamka: "Odstranila se jen fiktivní hájenka.",
  });

  const konec = await nacistBezpecne(io);
  if (
    !konec ||
    konec.stav !== "platny" ||
    konec.dokument.verze !== NA_KOLE_VERZE_DOKUMENTU ||
    konec.dokument.mista.length !== 0
  ) {
    return zastaveno(
      kroky,
      "výsledný platný prázdný dokument",
      "Po odstranění nezůstal platný prázdný dokument.",
      konec,
    );
  }
  kroky.push({
    nazev: "výsledný platný prázdný dokument",
    stav: "prosel",
    poznamka: "Dokument je platný a neobsahuje žádné místo.",
  });

  return {
    vysledek: "prosel",
    zaver: "Zkouška prošla. Fiktivní místo je pryč a dokument je platný a prázdný.",
    skutecnyStav: popisCteni(konec),
    kroky,
  };
}
