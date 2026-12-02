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
} from "@/lib/na-kole/uloziste/prikazy";
import type { VysledekNaKoleZapisu } from "@/lib/na-kole/uloziste/vysledky";
import { validovatSouborZalohy } from "./obalka";
import type {
  NacteniZivehoDokumentu,
  VysledekObnovyZalohy,
  VysledekSmazaniZalohy,
  VysledekStazeniZalohy,
  VysledekVytvoreniZalohy,
} from "./operace";

/**
 * Průběh praktické zkoušky záloh. Sám na úložiště nesahá.
 * Obnova používá stejnou funkci jako budoucí administrace,
 * takže bezpečnostní záloha vznikne uvnitř obnovy.
 * Když dokument už obsahuje místo, průběh se zastaví bez zápisu.
 */

const ID_HAJENKY = "fiktivni-hajenka";
const ID_RYBNIKU = "fiktivni-rybnik";
const zavreno: NaKoleStavDne = { stav: "zavreno" };

export type KrokZkouskyZalohy = {
  nazev: string;
  stav: "prosel" | "selhaniPredZapisem" | "nepotvrzeno" | "neshoda" | "zastaveno";
  poznamka: string;
};

export type VysledekZkouskyZalohyNaKole = {
  vysledek: "prosel" | "zastaveno" | "selhaniPredZapisem" | "nepotvrzeno" | "neshoda";
  zaver: string;
  skutecnyStav: string;
  kroky: readonly KrokZkouskyZalohy[];
};

type SBranou<T> =
  | T
  | { stav: "neprihlaseno"; hlaska: string }
  | { stav: "nedostupne"; hlaska: string };

export type ZkouskaZalohyIo = {
  nacist: () => Promise<NacteniZivehoDokumentu>;
  ulozitPrikaz: (prikaz: NaKolePrikaz) => Promise<VysledekNaKoleZapisu>;
  vytvoritZalohu: () => Promise<SBranou<VysledekVytvoreniZalohy>>;
  stahnoutZalohu: (id: string) => Promise<SBranou<VysledekStazeniZalohy>>;
  obnovit: (vstup: {
    id: string;
    potvrzeni: true;
    ocekavanaZnacka: string;
  }) => Promise<SBranou<VysledekObnovyZalohy>>;
  smazatZalohu: (id: string) => Promise<SBranou<VysledekSmazaniZalohy>>;
};

type Ukonceni = "selhaniPredZapisem" | "nepotvrzeno" | "neshoda" | "zastaveno";

function tyden(sobota: NaKoleStavDne, nedele: NaKoleStavDne = zavreno) {
  return Object.fromEntries(
    NA_KOLE_DNY.map((den) => [
      den,
      den === "sobota" ? sobota : den === "nedele" ? nedele : zavreno,
    ]),
  );
}

function dokumentZ(mista: readonly unknown[]): NaKoleDokument | null {
  const vysledek = validovatNaKoleDokument({ verze: NA_KOLE_VERZE_DOKUMENTU, mista });
  return vysledek.ok ? vysledek.dokument : null;
}

function stejny(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function popis(cteni: NacteniZivehoDokumentu): string {
  if (cteni.stav === "nedostupne") return "Dokument se nepodařilo načíst.";
  if (cteni.stav === "neplatny") return "Dokument je neplatný.";
  if (cteni.stav === "neexistuje") return "Dokument neexistuje.";
  const id = cteni.dokument.mista.map((misto) => misto.id).join(", ");
  return `Verze ${cteni.dokument.verze}, míst: ${cteni.dokument.mista.length}${id ? ` (${id})` : ""}.`;
}

function textHlasky(hodnota: { hlaska?: string }, nahradni: string): string {
  return typeof hodnota.hlaska === "string" && hodnota.hlaska.trim() !== ""
    ? hodnota.hlaska
    : nahradni;
}

function zaverPro(ukonceni: Ukonceni): string {
  if (ukonceni === "zastaveno") return "Dokument už obsahuje místa. Nic nebylo zapsáno.";
  if (ukonceni === "nepotvrzeno") {
    return "Výsledek zápisu není potvrzený. V dalších krocích ani v úklidu se nepokračovalo.";
  }
  if (ukonceni === "neshoda") {
    return "Ověření po zápisu nesedí. V dalších krocích ani v úklidu se nepokračovalo.";
  }
  return "Tento krok se nezapsal. V dalších krocích ani v úklidu se nepokračovalo.";
}

function pripravitUdaje(): {
  hajenka: NaKoleMisto;
  rybnik: NaKoleMisto;
  oba: NaKoleDokument;
  poZmene: NaKoleDokument;
  predObnovou: NaKoleDokument;
} | null {
  const hajenka = {
    id: ID_HAJENKY,
    nazev: "Fiktivní hájenka",
    mistopis: "U fiktivního rybníka",
    odkazMapy: "https://mapy.com/s/fiktivnihajenka",
    verejne: false,
    vyber: { zarazeno: true, poradi: 2 },
    kategorieNarocnosti: 3,
    zdroje: [
      {
        id: "zdroj-hajenky",
        nazev: "Fiktivní vývěska",
        odkaz: "https://example.com/fiktivni-hajenka",
        poznamka: "Interní zdroj hájenky",
      },
    ],
    poznamka: "Interní poznámka hájenky",
    kontrola: {
      posledniOvereni: "2026-05-01",
      nejblizsiKontrola: "2026-05-15",
      pravidelnost: 14,
    },
    bezny: {
      platnost: { typ: "neomezena" },
      tyden: tyden({ stav: "otevreno", intervaly: [{ od: "11:00", do: "02:00" }] }),
    },
    sezony: [
      {
        id: "sezona-leto",
        od: "2026-06-01",
        do: "2026-08-31",
        tyden: tyden({ stav: "otevreno", intervaly: [{ od: "10:00", do: "18:00" }] }),
      },
    ],
    vyjimky: [
      {
        id: "vyjimka-stedry-den",
        od: "2026-12-24",
        do: "2026-12-24",
        udaj: zavreno,
      },
    ],
  };
  const rybnik = {
    id: ID_RYBNIKU,
    nazev: "Fiktivní rybník",
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: true, poradi: 5 },
    kategorieNarocnosti: 1,
    zdroje: [],
    poznamka: "Poznámka rybníka",
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: {
      platnost: { typ: "neomezena" },
      tyden: tyden(zavreno, { stav: "otevreno", intervaly: [{ od: "09:00", do: "12:00" }] }),
    },
    sezony: [],
    vyjimky: [],
  };
  const oba = dokumentZ([hajenka, rybnik]);
  const ulozenyRybnik = oba?.mista.find((misto) => misto.id === ID_RYBNIKU);
  if (!oba || !oba.mista[0] || !ulozenyRybnik) return null;
  const upraveny = JSON.parse(JSON.stringify(ulozenyRybnik)) as {
    nazev: string;
    poznamka: string | null;
    bezny: { tyden: { nedele: NaKoleStavDne } };
  };
  upraveny.nazev = "Změněný rybník";
  upraveny.poznamka = "Dočasná změna zkoušky";
  upraveny.bezny.tyden.nedele = { stav: "otevreno", intervaly: [{ od: "10:00", do: "14:00" }] };
  const poZmene = dokumentZ([oba.mista[0], upraveny]);
  const predObnovou = dokumentZ([upraveny]);
  const kanonHajenky = oba.mista.find((misto) => misto.id === ID_HAJENKY);
  if (!poZmene || !predObnovou || !kanonHajenky) return null;
  return { hajenka: kanonHajenky, rybnik: ulozenyRybnik, oba, poZmene, predObnovou };
}

/** Obsah, podle kterého se pozná původní a bezpečnostní záloha praktické zkoušky. */
export function dokumentyPraktickeZkouskyZalohy(): {
  puvodni: NaKoleDokument;
  predObnovou: NaKoleDokument;
} | null {
  const udaje = pripravitUdaje();
  if (!udaje) return null;
  return {
    puvodni: JSON.parse(JSON.stringify(udaje.oba)) as NaKoleDokument,
    predObnovou: JSON.parse(JSON.stringify(udaje.predObnovou)) as NaKoleDokument,
  };
}

export async function spustitZkouskuZalohyNaKole(
  io: ZkouskaZalohyIo,
): Promise<VysledekZkouskyZalohyNaKole> {
  const kroky: KrokZkouskyZalohy[] = [];
  const udaje = pripravitUdaje();

  const skoncit = async (
    ukonceni: Ukonceni,
    nazev: string,
    poznamka: string,
    zaver = zaverPro(ukonceni),
  ): Promise<VysledekZkouskyZalohyNaKole> => {
    let skutecnyStav = "Skutečný stav se nepodařilo načíst. Další operace ani úklid neproběhly.";
    try {
      skutecnyStav = popis(await io.nacist());
    } catch {
      skutecnyStav = "Skutečný stav se nepodařilo načíst. Další operace ani úklid neproběhly.";
    }
    return {
      vysledek: ukonceni,
      zaver,
      skutecnyStav,
      kroky: [...kroky, { nazev, stav: ukonceni, poznamka }],
    };
  };

  if (!udaje) {
    return skoncit(
      "selhaniPredZapisem",
      "Příprava fiktivních údajů",
      "Zkušební údaje nejsou platné.",
      "Zkušební údaje nejsou platné. Nic nebylo zapsáno.",
    );
  }

  let cteni: NacteniZivehoDokumentu;
  try {
    cteni = await io.nacist();
  } catch {
    return skoncit("selhaniPredZapisem", "Načtení dokumentu", "Dokument se nepodařilo načíst.");
  }
  if (cteni.stav !== "platny") {
    return skoncit(
      "selhaniPredZapisem",
      "Načtení dokumentu",
      cteni.stav === "neexistuje"
        ? "Chybí platný prázdný dokument."
        : cteni.stav === "neplatny"
          ? "Dokument je neplatný."
          : "Dokument se nepodařilo načíst.",
    );
  }
  if (cteni.dokument.mista.length > 0) {
    return skoncit(
      "zastaveno",
      "Kontrola prázdného dokumentu",
      "Dokument už obsahuje místa.",
    );
  }
  if (cteni.dokument.verze !== NA_KOLE_VERZE_DOKUMENTU) {
    return skoncit("selhaniPredZapisem", "Kontrola prázdného dokumentu", "Verze dokumentu není 1.");
  }
  kroky.push({
    nazev: "Platný prázdný dokument",
    stav: "prosel",
    poznamka: "Dokument je verze 1 a neobsahuje žádné místo.",
  });

  const zalozeniHajenky = await io.ulozitPrikaz(prikazZalozitMisto(udaje.hajenka));
  if (zalozeniHajenky.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Založení fiktivní hájenky", textHlasky(zalozeniHajenky, ""));
  }
  if (zalozeniHajenky.stav !== "ulozeno") {
    return skoncit(
      "selhaniPredZapisem",
      "Založení fiktivní hájenky",
      textHlasky(zalozeniHajenky, "Hájenka se nezaložila."),
    );
  }
  const poHajence = await io.nacist();
  if (poHajence.stav !== "platny" || !stejny(poHajence.dokument, dokumentZ([udaje.hajenka])!)) {
    return skoncit(
      poHajence.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Načtení hájenky",
      "Uložená hájenka neodpovídá zadaným údajům.",
    );
  }
  kroky.push({
    nazev: "Založení fiktivní hájenky",
    stav: "prosel",
    poznamka: "Hájenka je uložená včetně skrytí, Výběru, zdroje, poznámky, kontroly, sezony a výjimky.",
  });

  const zalozeniRybniku = await io.ulozitPrikaz(prikazZalozitMisto(udaje.rybnik));
  if (zalozeniRybniku.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Založení fiktivního rybníka", textHlasky(zalozeniRybniku, ""));
  }
  if (zalozeniRybniku.stav !== "ulozeno") {
    return skoncit(
      "selhaniPredZapisem",
      "Založení fiktivního rybníka",
      textHlasky(zalozeniRybniku, "Rybník se nezaložil."),
    );
  }
  const poMistech = await io.nacist();
  if (poMistech.stav !== "platny" || !stejny(poMistech.dokument, udaje.oba)) {
    return skoncit(
      poMistech.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Načtení obou míst",
      "Dokument po založení neodpovídá oběma fiktivním místům.",
    );
  }
  kroky.push({
    nazev: "Založení fiktivního rybníka",
    stav: "prosel",
    poznamka: "V dokumentu jsou hájenka a rybník s odlišnými údaji.",
  });

  const zaloha = await io.vytvoritZalohu();
  if (zaloha.stav === "nepotvrzena") {
    return skoncit("nepotvrzeno", "Vytvoření zálohy", textHlasky(zaloha, ""));
  }
  if (zaloha.stav !== "vytvorena") {
    return skoncit("selhaniPredZapisem", "Vytvoření zálohy", textHlasky(zaloha, "Záloha nevznikla."));
  }
  kroky.push({
    nazev: "Vytvoření zálohy",
    stav: "prosel",
    poznamka: `Záloha ${zaloha.id} je uložená ${zaloha.vytvoreno}.`,
  });

  const soubor = await io.stahnoutZalohu(zaloha.id);
  if (soubor.stav !== "soubor") {
    return skoncit(
      soubor.stav === "neprihlaseno" ? "selhaniPredZapisem" : "selhaniPredZapisem",
      "Stažení záložního souboru",
      textHlasky(soubor, "Soubor zálohy se nepodařilo stáhnout."),
    );
  }
  const nactenySoubor = validovatSouborZalohy(soubor.obsah);
  if (
    !nactenySoubor.ok ||
    !stejny(nactenySoubor.zaloha.dokument, udaje.oba) ||
    !stejny(soubor.zaloha.dokument, nactenySoubor.zaloha.dokument)
  ) {
    return skoncit(
      "neshoda",
      "Opětovné načtení záložního souboru",
      "Stažený soubor neobsahuje úplnou shodu všech údajů.",
    );
  }
  kroky.push({
    nazev: "Stažení a opětovné načtení souboru",
    stav: "prosel",
    poznamka: `Soubor ${soubor.nazev} po opětovném načtení obsahuje obě místa a všechny údaje.`,
  });

  const zmena = await io.ulozitPrikaz(
    prikazNahraditMisto(ID_RYBNIKU, udaje.rybnik, udaje.poZmene.mista[1]),
  );
  if (zmena.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Změna rybníka", textHlasky(zmena, ""));
  }
  if (zmena.stav !== "ulozeno") {
    return skoncit("selhaniPredZapisem", "Změna rybníka", textHlasky(zmena, "Změna se nezapsala."));
  }
  const poZmene = await io.nacist();
  if (poZmene.stav !== "platny" || !stejny(poZmene.dokument, udaje.poZmene)) {
    return skoncit(
      poZmene.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Načtení změny",
      "Hájenka nebo změněný rybník neodpovídají očekávání.",
    );
  }
  kroky.push({
    nazev: "Změna rybníka",
    stav: "prosel",
    poznamka: "Rybník má nový název, poznámku a nedělní provoz. Hájenka zůstala beze změny.",
  });

  const odebrani = await io.ulozitPrikaz(prikazOdebratMisto(ID_HAJENKY, udaje.hajenka));
  if (odebrani.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Odstranění hájenky", textHlasky(odebrani, ""));
  }
  if (odebrani.stav !== "ulozeno") {
    return skoncit(
      "selhaniPredZapisem",
      "Odstranění hájenky",
      textHlasky(odebrani, "Hájenka se neodstranila."),
    );
  }
  const predObnovou = await io.nacist();
  if (
    predObnovou.stav !== "platny" ||
    predObnovou.etag.trim() === "" ||
    !stejny(predObnovou.dokument, udaje.predObnovou)
  ) {
    return skoncit(
      predObnovou.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Stav před obnovou",
      "Před obnovou v dokumentu nezůstal jen změněný rybník.",
    );
  }
  kroky.push({
    nazev: "Odstranění hájenky",
    stav: "prosel",
    poznamka: "Před obnovou zůstalo jen jedno změněné místo.",
  });

  const obnova = await io.obnovit({
    id: zaloha.id,
    potvrzeni: true,
    ocekavanaZnacka: predObnovou.etag,
  });
  if (obnova.stav === "nepotvrzeno" || (obnova.stav === "bezpecnostniZalohaSelhala" && obnova.id)) {
    return skoncit("nepotvrzeno", "Obnova původní zálohy", textHlasky(obnova, ""));
  }
  if (obnova.stav !== "obnoveno") {
    return skoncit("selhaniPredZapisem", "Obnova původní zálohy", textHlasky(obnova, "Obnova se nezapsala."));
  }
  kroky.push({
    nazev: "Obnova původní zálohy",
    stav: "prosel",
    poznamka: "Obnova prošla. Bezpečnostní záloha vznikla automaticky jako její součást.",
  });

  const bezpecnost = await io.stahnoutZalohu(obnova.bezpecnostniZalohaId);
  if (bezpecnost.stav !== "soubor") {
    return skoncit(
      "nepotvrzeno",
      "Bezpečnostní záloha z obnovy",
      textHlasky(bezpecnost, "Bezpečnostní zálohu se nepodařilo znovu načíst."),
    );
  }
  const nactenaBezpecnost = validovatSouborZalohy(bezpecnost.obsah);
  if (
    obnova.bezpecnostniZalohaId === zaloha.id ||
    !nactenaBezpecnost.ok ||
    !stejny(nactenaBezpecnost.zaloha.dokument, udaje.predObnovou)
  ) {
    return skoncit(
      "neshoda",
      "Bezpečnostní záloha z obnovy",
      "Bezpečnostní záloha neodpovídá stavu před obnovou.",
    );
  }
  kroky.push({
    nazev: "Bezpečnostní záloha z obnovy",
    stav: "prosel",
    poznamka: "Její obsah odpovídá změněnému dokumentu těsně před obnovou.",
  });

  const poObnove = await io.nacist();
  if (poObnove.stav !== "platny" || !stejny(poObnove.dokument, udaje.oba)) {
    return skoncit(
      poObnove.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Shoda dokumentu se zálohou",
      "Dokument po obnově neodpovídá původní záloze.",
    );
  }
  kroky.push({
    nazev: "Shoda dokumentu se zálohou",
    stav: "prosel",
    poznamka: "Nové načtení má obě místa a všechny původní údaje.",
  });

  const hajenkaPoObnove = poObnove.dokument.mista.find((misto) => misto.id === ID_HAJENKY);
  const rybnikPoObnove = poObnove.dokument.mista.find((misto) => misto.id === ID_RYBNIKU);
  if (!hajenkaPoObnove || !rybnikPoObnove) {
    return skoncit("neshoda", "Úklid zkušebních míst", "Po obnově chybí některé zkušební místo.");
  }
  const uklidHajenky = await io.ulozitPrikaz(prikazOdebratMisto(ID_HAJENKY, hajenkaPoObnove));
  if (uklidHajenky.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Úklid hájenky", textHlasky(uklidHajenky, ""));
  }
  if (uklidHajenky.stav !== "ulozeno") {
    return skoncit("selhaniPredZapisem", "Úklid hájenky", textHlasky(uklidHajenky, "Hájenka se nepodařila uklidit."));
  }
  const uklidRybniku = await io.ulozitPrikaz(prikazOdebratMisto(ID_RYBNIKU, rybnikPoObnove));
  if (uklidRybniku.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Úklid rybníka", textHlasky(uklidRybniku, ""));
  }
  if (uklidRybniku.stav !== "ulozeno") {
    return skoncit("selhaniPredZapisem", "Úklid rybníka", textHlasky(uklidRybniku, "Rybník se nepodařil uklidit."));
  }
  kroky.push({
    nazev: "Odstranění zkušebních míst",
    stav: "prosel",
    poznamka: "Odstranily se jen hájenka a rybník z této zkoušky.",
  });

  const smazaniPuvodni = await io.smazatZalohu(zaloha.id);
  if (smazaniPuvodni.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Úklid původní zálohy", textHlasky(smazaniPuvodni, ""));
  }
  if (smazaniPuvodni.stav !== "smazano") {
    return skoncit(
      "selhaniPredZapisem",
      "Úklid původní zálohy",
      textHlasky(smazaniPuvodni, "Původní záloha se nesmazala."),
    );
  }
  const smazaniBezpecnosti = await io.smazatZalohu(obnova.bezpecnostniZalohaId);
  if (smazaniBezpecnosti.stav === "nepotvrzeno") {
    return skoncit("nepotvrzeno", "Úklid bezpečnostní zálohy", textHlasky(smazaniBezpecnosti, ""));
  }
  if (smazaniBezpecnosti.stav !== "smazano") {
    return skoncit(
      "selhaniPredZapisem",
      "Úklid bezpečnostní zálohy",
      textHlasky(smazaniBezpecnosti, "Bezpečnostní záloha se nesmazala."),
    );
  }
  kroky.push({
    nazev: "Odstranění zkušebních záloh",
    stav: "prosel",
    poznamka: "Smazaly se jen dvě zálohy vytvořené touto zkouškou.",
  });

  const zaverecne = await io.nacist();
  if (
    zaverecne.stav !== "platny" ||
    zaverecne.dokument.verze !== NA_KOLE_VERZE_DOKUMENTU ||
    zaverecne.dokument.mista.length !== 0
  ) {
    return skoncit(
      zaverecne.stav === "platny" ? "neshoda" : "nepotvrzeno",
      "Výsledný dokument",
      "Po úklidu nezůstal platný prázdný dokument.",
    );
  }
  const puvodniPryc = await io.stahnoutZalohu(zaloha.id);
  const bezpecnostPryc = await io.stahnoutZalohu(obnova.bezpecnostniZalohaId);
  if (puvodniPryc.stav !== "chybi" || bezpecnostPryc.stav !== "chybi") {
    return skoncit(
      "nepotvrzeno",
      "Ověření smazaných záloh",
      "Smazání zkušebních záloh se nepodařilo znovu ověřit.",
    );
  }
  kroky.push({
    nazev: "Výsledný platný prázdný dokument",
    stav: "prosel",
    poznamka: "Dokument je verze 1, bez míst, a zkušební zálohy už nejsou dostupné.",
  });

  return {
    vysledek: "prosel",
    zaver: "Zkouška prošla. Dokument je znovu platný a prázdný.",
    skutecnyStav: popis(zaverecne),
    kroky,
  };
}
