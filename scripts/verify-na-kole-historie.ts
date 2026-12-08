/**
 * Ověření soukromé historie míst NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-historie
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import {
  jsonKeStazeniHistorie,
  nazevSouboruHistorie,
  parsovatNaKoleHistorii,
  prazdnyArchivHistorie,
  prehledZCteniHistorie,
  rozhodnoutVyprazdneniHistorie,
  textObdobiHistorie,
  textVelikostiSouboru,
  type CteniNaKoleHistorie,
  type NaKoleArchivHistorie,
  type NaKoleZaznamHistorie,
} from "../src/lib/na-kole/historie/archiv";
import { etagZDukazuStazeni, vydatDukazStazeni } from "../src/lib/na-kole/historie/dukaz";
import {
  NA_KOLE_PRODUKCNI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  uplatnitPojistkuVolby,
  volbySoukromehoUlozisteNaKole,
} from "../src/lib/na-kole/pojistka-blob";
import {
  pripojitZaznamHistorie,
  provestVyprazdneniHistorie,
  type NaKoleHistorieIo,
} from "../src/lib/na-kole/historie/smycka";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import { NA_KOLE_CESTA_HISTORIE } from "../src/lib/na-kole/uloziste/cesta";
import { jeKonfliktZapisuNaKole } from "../src/lib/na-kole/uloziste/klasifikace";
import {
  prikazNahraditMisto,
  prikazOdebratMisto,
  prikazZalozitMisto,
} from "../src/lib/na-kole/uloziste/prikazy";
import {
  provestNaKolePrikaz,
  type NaKoleHistorieZapisu,
  type NaKoleUlozisteIo,
} from "../src/lib/na-kole/uloziste/smycka";

const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: () => false,
};

const zavreno: NaKoleStavDne = { stav: "zavreno" };
const koren = fileURLToPath(new URL("..", import.meta.url));

function overit(nazev: string, podminka: boolean, detail = ""): void {
  if (!podminka) throw new Error(detail ? `${nazev}: ${detail}` : nazev);
  console.log(`OK  ${nazev}`);
}

function sestavitMisto(id: string, nazev: string): unknown {
  const tyden = Object.fromEntries(NA_KOLE_DNY.map((den) => [den, zavreno]));
  return {
    id,
    nazev,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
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

function kanonMisto(vstup: unknown): NaKoleMisto {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [vstup],
  });
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => `${chyba.cesta}: ${chyba.zprava}`).join(" | "));
  }
  const misto = vysledek.dokument.mista[0];
  if (!misto) throw new Error("Validace nevrátila místo.");
  return misto;
}

function sNazvem(misto: NaKoleMisto, nazev: string): NaKoleMisto {
  return kanonMisto({ ...misto, nazev });
}

function dokumentZ(mista: readonly NaKoleMisto[]): NaKoleDokument {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista,
  });
  if (!vysledek.ok) throw new Error(vysledek.chyby.map((chyba) => chyba.zprava).join(" | "));
  return vysledek.dokument;
}

function pametDokumentu() {
  let dokument: NaKoleDokument | null = null;
  let etagCislo = 0;
  const io: NaKoleUlozisteIo = {
    async nacist() {
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      if (etag === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      dokument = dokumentZ(novy.mista);
      etagCislo += 1;
      return { etag: String(etagCislo) };
    },
  };
  return { io, dokument: () => dokument };
}

function pametHistorie(pocatek: "neplatny" | NaKoleArchivHistorie | null = null) {
  let archiv = pocatek && pocatek !== "neplatny" ? pocatek : null;
  let neplatny = pocatek === "neplatny";
  let etagCislo = archiv || neplatny ? 1 : 0;
  let zapisu = 0;
  const io: NaKoleHistorieIo = {
    jeKonflikt: jeKonfliktZapisuNaKole,
    async nacist() {
      if (neplatny) return { stav: "neplatny" };
      if (!archiv) return { stav: "neexistuje" };
      return {
        stav: "platny",
        archiv,
        etag: String(etagCislo),
        velikostBajtu: Buffer.byteLength(JSON.stringify(archiv), "utf8"),
      };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      if (neplatny) throw new Error("Neplatný archiv se nesmí přepsat.");
      if (etag === null) {
        if (archiv) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      archiv = novy;
      etagCislo += 1;
    },
  };
  return {
    io,
    zapisu: () => zapisu,
    archiv: () => archiv,
    neplatny: () => neplatny,
  };
}

function napojit(
  historie: ReturnType<typeof pametHistorie>,
  casy: readonly string[],
  selhat?: () => boolean,
): { zapis: NaKoleHistorieZapisu; casVolani: () => number } {
  let poradi = 0;
  const zapis: NaKoleHistorieZapisu = {
    ted: () => {
      const cas = casy[poradi];
      poradi += 1;
      if (!cas) throw new Error("Došly připravené časy.");
      return cas;
    },
    zaznamenat: async (zaznam) => {
      if (selhat?.()) return "selhalo";
      return pripojitZaznamHistorie(
        { ...historie.io, jeKonflikt: jeKonfliktZapisuNaKole },
        zaznam,
      );
    },
  };
  return { zapis, casVolani: () => poradi };
}

function stejnyObsah(a: NaKoleMisto, b: NaKoleMisto): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function provest(
  io: NaKoleUlozisteIo,
  prikaz: Parameters<typeof provestNaKolePrikaz>[1],
  historie?: NaKoleHistorieZapisu,
) {
  return provestNaKolePrikaz(io, prikaz, klasifikace, historie);
}

async function hlavni(): Promise<void> {
  const mistoA = kanonMisto(sestavitMisto("zkouska-3b4", "Zkouška 3B.4"));
  const mistoB = sNazvem(mistoA, "Zkouška 3B.4 upravená");
  const casy = [
    "2026-12-03T06:00:01.000Z",
    "2026-12-03T06:00:02.000Z",
    "2026-12-03T06:00:03.000Z",
    "2026-12-03T06:00:04.000Z",
  ];

  const dokument = pametDokumentu();
  const historie = pametHistorie();
  const napojeni = napojit(historie, casy);

  const zalozeni = await provest(dokument.io, prikazZalozitMisto(mistoA), napojeni.zapis);
  const poZalozeni = historie.archiv();
  overit(
    "založení místa",
    zalozeni.stav === "ulozeno" &&
      zalozeni.historie === "zapsana" &&
      poZalozeni?.zaznamy.length === 1 &&
      poZalozeni.zaznamy[0]?.typ === "ulozeni" &&
      poZalozeni.zaznamy[0].id === mistoA.id &&
      stejnyObsah(poZalozeni.zaznamy[0].misto, mistoA) &&
      poZalozeni.zaznamy[0].cas === casy[0],
  );

  const bezeZmeny = await provest(dokument.io, prikazZalozitMisto(mistoA), napojeni.zapis);
  overit(
    "uložení beze změny",
    bezeZmeny.stav === "ulozeno" &&
      bezeZmeny.historie === "bezeZmeny" &&
      historie.archiv()?.zaznamy.length === 1 &&
      napojeni.casVolani() === 1,
  );

  const zmena = await provest(
    dokument.io,
    prikazNahraditMisto(mistoA.id, mistoA, mistoB),
    napojeni.zapis,
  );
  overit(
    "změna místa",
    zmena.stav === "ulozeno" &&
      historie.archiv()?.zaznamy.length === 2 &&
      historie.archiv()?.zaznamy[0]?.typ === "ulozeni" &&
      stejnyObsah(historie.archiv()?.zaznamy[0].misto ?? mistoB, mistoA) &&
      historie.archiv()?.zaznamy[1]?.typ === "ulozeni" &&
      stejnyObsah(historie.archiv()?.zaznamy[1].misto ?? mistoA, mistoB),
  );

  const navrat = await provest(
    dokument.io,
    prikazNahraditMisto(mistoA.id, mistoB, mistoA),
    napojeni.zapis,
  );
  const poNavratu = historie.archiv();
  overit(
    "posloupnost A–B–A",
    navrat.stav === "ulozeno" &&
      poNavratu?.zaznamy.length === 3 &&
      poNavratu.zaznamy[0]?.cas === casy[0] &&
      poNavratu.zaznamy[1]?.cas === casy[1] &&
      poNavratu.zaznamy[2]?.cas === casy[2] &&
      stejnyObsah(poNavratu.zaznamy[0].misto, mistoA) &&
      stejnyObsah(poNavratu.zaznamy[1].misto, mistoB) &&
      stejnyObsah(poNavratu.zaznamy[2].misto, mistoA) &&
      poNavratu.zaznamy[0].cas !== poNavratu.zaznamy[2].cas,
  );

  const starsi = JSON.stringify(poNavratu?.zaznamy[0]);
  const odstraneni = await provest(
    dokument.io,
    prikazOdebratMisto(mistoA.id, mistoA),
    napojeni.zapis,
  );
  const poOdstraneni = historie.archiv();
  overit(
    "odstranění s posledním stavem",
    odstraneni.stav === "ulozeno" &&
      !dokument.dokument()?.mista.some((misto) => misto.id === mistoA.id) &&
      poOdstraneni?.zaznamy.length === 4 &&
      JSON.stringify(poOdstraneni.zaznamy[0]) === starsi &&
      poOdstraneni.zaznamy[3]?.typ === "odstraneni" &&
      poOdstraneni.zaznamy[3].id === mistoA.id &&
      stejnyObsah(poOdstraneni.zaznamy[3].misto, mistoA),
  );

  const znovuOdstraneni = await provest(
    dokument.io,
    prikazOdebratMisto(mistoA.id, mistoA),
    napojeni.zapis,
  );
  overit(
    "opakované odstranění",
    znovuOdstraneni.stav === "ulozeno" &&
      znovuOdstraneni.historie === "bezeZmeny" &&
      historie.archiv()?.zaznamy.length === 4 &&
      napojeni.casVolani() === 4,
  );

  const selhaniDokument = pametDokumentu();
  const selhaniHistorie = pametHistorie();
  let selhat = true;
  const selhaniNapojeni = napojit(selhaniHistorie, ["2026-12-03T07:00:01.000Z"], () => selhat);
  const prvniSelhani = await provest(
    selhaniDokument.io,
    prikazZalozitMisto(mistoA),
    selhaniNapojeni.zapis,
  );
  selhat = false;
  const opakovani = await provest(
    selhaniDokument.io,
    prikazZalozitMisto(mistoA),
    selhaniNapojeni.zapis,
  );
  overit(
    "selhání zápisu historie",
    prvniSelhani.stav === "ulozeno" &&
      prvniSelhani.historie === "selhala" &&
      selhaniDokument.dokument()?.mista.length === 1 &&
      selhaniHistorie.archiv() === null &&
      selhaniHistorie.zapisu() === 0,
  );
  overit(
    "opakování po selhání historie",
    opakovani.stav === "ulozeno" &&
      opakovani.historie === "bezeZmeny" &&
      selhaniHistorie.archiv() === null &&
      selhaniNapojeni.casVolani() === 1,
    "opakovaný požadavek nesmí starší stav označit novějším časem",
  );

  const neplatna = pametHistorie("neplatny");
  const neplatnyDokument = pametDokumentu();
  const neplatneNapojeni = napojit(neplatna, ["2026-12-03T08:00:01.000Z"]);
  const presNeplatny = await provest(
    neplatnyDokument.io,
    prikazZalozitMisto(mistoA),
    neplatneNapojeni.zapis,
  );
  overit(
    "neplatný archiv",
    presNeplatny.stav === "ulozeno" &&
      presNeplatny.historie === "selhala" &&
      neplatnyDokument.dokument()?.mista.length === 1 &&
      neplatna.neplatny() &&
      neplatna.zapisu() === 0 &&
      neplatna.archiv() === null,
  );

  const rucni = pametHistorie();
  const zaznamPozdeji: NaKoleZaznamHistorie = {
    cas: "2026-12-03T09:00:02.000Z",
    typ: "ulozeni",
    id: mistoB.id,
    misto: mistoB,
  };
  const zaznamDriv: NaKoleZaznamHistorie = {
    cas: "2026-12-03T09:00:01.000Z",
    typ: "ulozeni",
    id: mistoA.id,
    misto: mistoA,
  };
  overit(
    "opožděný zápis se zařadí podle času",
    (await pripojitZaznamHistorie({ ...rucni.io, jeKonflikt: jeKonfliktZapisuNaKole }, zaznamPozdeji)) ===
      "zapsano" &&
      (await pripojitZaznamHistorie({ ...rucni.io, jeKonflikt: jeKonfliktZapisuNaKole }, zaznamDriv)) ===
        "zapsano" &&
      rucni.archiv()?.zaznamy[0]?.cas === zaznamDriv.cas &&
      rucni.archiv()?.zaznamy[1]?.cas === zaznamPozdeji.cas,
  );

  const opakovanyZaznam = rucni.archiv()?.zaznamy[0];
  if (!opakovanyZaznam) throw new Error("Chybí záznam pro opakování.");
  overit(
    "stejný záznam se nezapíše podruhé",
    (await pripojitZaznamHistorie(
      { ...rucni.io, jeKonflikt: jeKonfliktZapisuNaKole },
      opakovanyZaznam,
    )) === "zapsano" && rucni.archiv()?.zaznamy.length === 2,
  );

  const mistoC = sNazvem(kanonMisto(sestavitMisto("zkouska-opakovani", "Zkouška opakování")), "Zkouška opakování");
  const casOpakovani = "2026-12-03T09:30:01.000Z";
  let konfliktu = 0;
  const sKonfliktem: NaKoleHistorieIo = {
    nacist: rucni.io.nacist,
    jeKonflikt: jeKonfliktZapisuNaKole,
    ulozit: async (novy, etag) => {
      konfliktu += 1;
      if (konfliktu === 1) throw new BlobPreconditionFailedError();
      await rucni.io.ulozit(novy, etag);
    },
  };
  const poKonfliktu = await pripojitZaznamHistorie(sKonfliktem, {
    cas: casOpakovani,
    typ: "ulozeni",
    id: mistoC.id,
    misto: mistoC,
  });
  overit(
    "opakování zápisu drží původní čas",
    poKonfliktu === "zapsano" &&
      konfliktu === 2 &&
      rucni.archiv()?.zaznamy.filter((zaznam) => zaznam.id === mistoC.id).length === 1 &&
      rucni.archiv()?.zaznamy.find((zaznam) => zaznam.id === mistoC.id)?.cas === casOpakovani,
  );

  const soubeh = pametHistorie();
  let nacteni = 0;
  let uvolnit = () => {};
  const brana = new Promise<void>((resolve) => {
    uvolnit = resolve;
  });
  const soubezneCteni: NaKoleHistorieIo = {
    jeKonflikt: jeKonfliktZapisuNaKole,
    ulozit: soubeh.io.ulozit,
    nacist: async () => {
      const poradi = ++nacteni;
      const stav = await soubeh.io.nacist();
      if (poradi === 1) await brana;
      if (poradi === 2) uvolnit();
      return stav;
    },
  };
  const prvniSoubeh: NaKoleZaznamHistorie = {
    cas: "2026-12-03T10:00:01.000Z",
    typ: "ulozeni",
    id: mistoA.id,
    misto: mistoA,
  };
  const druhySoubeh: NaKoleZaznamHistorie = {
    cas: "2026-12-03T10:00:02.000Z",
    typ: "ulozeni",
    id: mistoB.id,
    misto: mistoB,
  };
  const soubehVysledek = await Promise.race([
    Promise.all([
      pripojitZaznamHistorie(soubezneCteni, prvniSoubeh),
      pripojitZaznamHistorie(soubezneCteni, druhySoubeh),
    ]),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Souběh historie se nezastavil.")), 2000);
    }),
  ]);
  overit(
    "souběžné zápisy",
    soubehVysledek[0] === "zapsano" &&
      soubehVysledek[1] === "zapsano" &&
      soubeh.archiv()?.zaznamy.length === 2 &&
      soubeh.archiv()?.zaznamy[0]?.cas === prvniSoubeh.cas &&
      soubeh.archiv()?.zaznamy[1]?.cas === druhySoubeh.cas,
  );

  const vyber = kanonMisto({
    ...mistoA,
    id: "zkouska-vyber",
    nazev: "Zkouška výběru",
    vyber: { zarazeno: true, poradi: 1 },
    kontrola: { ...mistoA.kontrola, posledniOvereni: "2026-06-01" },
  });
  const vyberDokument = pametDokumentu();
  const vyberHistorie = pametHistorie();
  const vyberNapojeni = napojit(vyberHistorie, ["2026-12-03T11:00:01.000Z", "2026-12-03T11:00:02.000Z"]);
  const zalozenyVyber = kanonMisto({ ...vyber, vyber: { zarazeno: false } });
  await provest(vyberDokument.io, prikazZalozitMisto(zalozenyVyber), vyberNapojeni.zapis);
  const zmenaVyberu = await provest(
    vyberDokument.io,
    prikazNahraditMisto(vyber.id, zalozenyVyber, vyber),
    vyberNapojeni.zapis,
  );
  const zaznamVyberu = vyberHistorie.archiv()?.zaznamy[1];
  overit(
    "změna výběru a kontroly stejnou cestou",
    zmenaVyberu.stav === "ulozeno" &&
      zmenaVyberu.historie === "zapsana" &&
      zaznamVyberu?.typ === "ulozeni" &&
      zaznamVyberu.misto.vyber.zarazeno === true &&
      zaznamVyberu.misto.kontrola.posledniOvereni === "2026-06-01",
  );

  const sPlatnosti = kanonMisto({
    ...mistoA,
    bezny: {
      ...mistoA.bezny,
      platnost: { typ: "omezena", od: "2026-01-01", do: "2026-01-31" },
    },
  });
  const cteniPlatne: CteniNaKoleHistorie = {
    stav: "platny",
    etag: "h1",
    velikostBajtu: 345,
    archiv: {
      verze: 1,
      zaznamy: [
        {
          cas: "2026-12-03T06:00:00.000Z",
          typ: "ulozeni",
          id: sPlatnosti.id,
          misto: sPlatnosti,
        },
      ],
    },
  };
  const prehled = prehledZCteniHistorie(cteniPlatne);
  const obdobi =
    prehled.stav === "zaznamy" ? textObdobiHistorie(prehled.obdobi.od, prehled.obdobi.do) : "";
  overit(
    "období z času záznamu",
    prehled.stav === "zaznamy" &&
      prehled.pocet === 1 &&
      prehled.velikostBajtu === 345 &&
      prehled.obdobi.od === "2026-12-03T06:00:00.000Z" &&
      obdobi.includes("7:00") &&
      obdobi.includes("12.") &&
      !obdobi.includes("1. 1. 2026"),
    obdobi,
  );
  overit(
    "prázdný archiv",
    prehledZCteniHistorie({ stav: "neexistuje" }).stav === "prazdny" &&
      prehledZCteniHistorie({
        stav: "platny",
        etag: "h0",
        velikostBajtu: 24,
        archiv: { verze: 1, zaznamy: [] },
      }).stav === "prazdny",
  );
  overit(
    "chyba načtení není prázdný archiv",
    prehledZCteniHistorie({ stav: "neplatny" }).stav === "chyba" &&
      prehledZCteniHistorie({ stav: "nedostupne" }).stav === "chyba",
  );
  overit("velikost souboru", textVelikostiSouboru(0) === "0 B" && textVelikostiSouboru(1536) === "1,5 KB");

  const prazdneStazeni = jsonKeStazeniHistorie({ stav: "neexistuje" });
  const platneStazeni = jsonKeStazeniHistorie(cteniPlatne);
  const neplatneStazeni = jsonKeStazeniHistorie({ stav: "neplatny" });
  const nedostupneStazeni = jsonKeStazeniHistorie({ stav: "nedostupne" });
  overit(
    "bezpečné stažení JSON",
    prazdneStazeni.ok &&
      parsovatNaKoleHistorii(JSON.parse(prazdneStazeni.telo))?.zaznamy.length === 0 &&
      platneStazeni.ok &&
      parsovatNaKoleHistorii(JSON.parse(platneStazeni.telo))?.zaznamy.length === 1 &&
      !neplatneStazeni.ok &&
      !nedostupneStazeni.ok &&
      JSON.stringify(neplatneStazeni).includes('{"verze":1,"zaznamy":[]}') === false,
  );
  overit("neplatný archiv se neparsuje", parsovatNaKoleHistorii({ verze: 1, zaznamy: [], navic: true }) === null);

  const mistoHistorie = kanonMisto(sestavitMisto("hraz", "Hráz"));
  const staryZaznam: NaKoleZaznamHistorie = {
    cas: "2026-12-03T07:00:00.000Z",
    typ: "odstraneni",
    id: mistoHistorie.id,
    misto: mistoHistorie,
  };
  const novyZaznam: NaKoleZaznamHistorie = {
    ...staryZaznam,
    cas: "2026-12-03T08:00:00.000Z",
    typ: "ulozeni",
  };
  const archivOsmi = {
    verze: 1 as const,
    zaznamy: [staryZaznam],
  };
  overit(
    "název souboru v Praze",
    nazevSouboruHistorie(new Date("2026-12-03T07:38:12.000Z")) === "na-kole-uceni-2026-12-03-08-38-12.json" &&
      nazevSouboruHistorie(new Date("2026-07-01T22:30:45.000Z")) === "na-kole-uceni-2026-07-02-00-30-45.json",
  );
  const teloStazeni = jsonKeStazeniHistorie({
    stav: "platny",
    etag: "1",
    velikostBajtu: 10,
    archiv: archivOsmi,
  });
  const pametBezeZapisu = pametHistorie(archivOsmi);
  overit(
    "stažení bez změny historie",
    teloStazeni.ok &&
      parsovatNaKoleHistorii(JSON.parse(teloStazeni.telo))?.zaznamy.length === 1 &&
      pametBezeZapisu.zapisu() === 0 &&
      pametBezeZapisu.archiv()?.zaznamy.length === 1,
  );
  const pametChybejici = pametHistorie(null);
  const cteniChybi = await pametChybejici.io.nacist();
  const teloChybi = jsonKeStazeniHistorie(cteniChybi);
  const prehledChybi = prehledZCteniHistorie(cteniChybi);
  overit(
    "chybějící archiv je prázdný přehled a prázdné stažení a počet zápisů je nula",
    cteniChybi.stav === "neexistuje" &&
      teloChybi.ok &&
      teloChybi.telo === JSON.stringify(prazdnyArchivHistorie()) &&
      prehledChybi.stav === "prazdny" &&
      prehledChybi.pocet === 0 &&
      pametChybejici.zapisu() === 0,
  );
  const pametNeplatnehoCteni = pametHistorie("neplatny");
  const cteniNeplatne = await pametNeplatnehoCteni.io.nacist();
  const teloNeplatne = jsonKeStazeniHistorie(cteniNeplatne);
  overit(
    "neplatný archiv se nevydá jako prázdný a počet zápisů je nula",
    cteniNeplatne.stav === "neplatny" &&
      !teloNeplatne.ok &&
      prehledZCteniHistorie(cteniNeplatne).stav === "chyba" &&
      pametNeplatnehoCteni.zapisu() === 0,
  );
  const teloNedostupne = jsonKeStazeniHistorie({ stav: "nedostupne" });
  overit(
    "nedostupné úložiště není chybějící dokument a počet zápisů je nula",
    !teloNedostupne.ok &&
      prehledZCteniHistorie({ stav: "nedostupne" }).stav === "chyba" &&
      prehledZCteniHistorie({ stav: "neexistuje" }).stav === "prazdny" &&
      pametChybejici.zapisu() === 0,
  );
  const dukaz = vydatDukazStazeni("1");
  overit(
    "důkaz patří jen staženému etagu",
    dukaz !== null && etagZDukazuStazeni(dukaz) === "1" && etagZDukazuStazeni("") === null && etagZDukazuStazeni("1") === null,
  );

  const pametVyprazdneni = pametHistorie(archivOsmi);
  const vyprazdneni = await provestVyprazdneniHistorie(pametVyprazdneni.io, etagZDukazuStazeni(dukaz ?? ""));
  const prazdnyPoZapisu = pametVyprazdneni.archiv();
  overit(
    "vyprázdnění stažené verze",
    vyprazdneni.stav === "vyprzdneno" &&
      prazdnyPoZapisu !== null &&
      prazdnyPoZapisu.verze === 1 &&
      prazdnyPoZapisu.zaznamy.length === 0 &&
      pametVyprazdneni.zapisu() === 1,
  );

  const pametBezDukazu = pametHistorie(archivOsmi);
  const bezDukazu = await provestVyprazdneniHistorie(pametBezDukazu.io, null);
  overit(
    "odmítnutí bez předchozího stažení",
    bezDukazu.stav === "odmitnuto" &&
      bezDukazu.duvod === "bezStazeni" &&
      pametBezDukazu.zapisu() === 0 &&
      pametBezDukazu.archiv()?.zaznamy.length === 1,
  );

  const pametZmeny = pametHistorie(archivOsmi);
  await pripojitZaznamHistorie(pametZmeny.io, novyZaznam);
  const poZmene = await provestVyprazdneniHistorie(pametZmeny.io, "1");
  overit(
    "odmítnutí po změně historie",
    poZmene.stav === "odmitnuto" &&
      poZmene.duvod === "zmeneno" &&
      pametZmeny.archiv()?.zaznamy.length === 2,
  );

  let soubezny: { etag: string; archiv: NaKoleArchivHistorie } = {
    etag: "a",
    archiv: { verze: 1, zaznamy: [staryZaznam] },
  };
  let prvniCteni = true;
  let zapisuSoubehu = 0;
  const soubehVyprazdneni = await provestVyprazdneniHistorie(
    {
      jeKonflikt: (chyba) => chyba instanceof BlobPreconditionFailedError,
      async nacist() {
        const snimek: CteniNaKoleHistorie = {
          stav: "platny",
          etag: soubezny.etag,
          archiv: soubezny.archiv,
          velikostBajtu: 1,
        };
        if (prvniCteni) {
          prvniCteni = false;
          soubezny = { etag: "b", archiv: { verze: 1, zaznamy: [staryZaznam, novyZaznam] } };
        }
        return snimek;
      },
      async ulozit(novy, etag) {
        zapisuSoubehu += 1;
        if (etag !== soubezny.etag) throw new BlobPreconditionFailedError();
        soubezny = { etag: "c", archiv: novy };
      },
    },
    "a",
  );
  overit(
    "ochrana při souběžném zápisu",
    soubehVyprazdneni.stav === "odmitnuto" &&
      soubehVyprazdneni.duvod === "zmeneno" &&
      zapisuSoubehu === 1 &&
      soubezny.etag === "b" &&
      soubezny.archiv.zaznamy.length === 2,
  );

  const pametNeplatna = pametHistorie("neplatny");
  const neplatneVyprazdneni = await provestVyprazdneniHistorie(pametNeplatna.io, "1");
  overit(
    "odmítnutí neplatného archivu",
    neplatneVyprazdneni.stav === "odmitnuto" &&
      neplatneVyprazdneni.duvod === "neplatne" &&
      pametNeplatna.zapisu() === 0 &&
      rozhodnoutVyprazdneniHistorie({ stav: "nedostupne" }, "1").typ === "odmitnout",
  );

  const dalsi = await pripojitZaznamHistorie(pametVyprazdneni.io, novyZaznam);
  overit(
    "nový sběr historie od nuly",
    dalsi === "zapsano" &&
      pametVyprazdneni.archiv()?.zaznamy.length === 1 &&
      pametVyprazdneni.archiv()?.zaznamy[0]?.cas === novyZaznam.cas &&
      JSON.stringify(prazdnyArchivHistorie()) === '{"verze":1,"zaznamy":[]}',
  );

  const blob = readFileSync(join(koren, "src/lib/na-kole/historie/blob.ts"), "utf8");
  const route = readFileSync(join(koren, "src/app/api/na-kole/historie/stahnout/route.ts"), "utf8");
  const akce = readFileSync(join(koren, "src/app/na-kole/admin/sprava/zaloha/actions.ts"), "utf8");
  const dukazSoubor = readFileSync(join(koren, "src/lib/na-kole/historie/dukaz.ts"), "utf8");
  const zaloha = readFileSync(join(koren, "src/app/na-kole/admin/sprava/zaloha/page.tsx"), "utf8");
  const prehledSoubor = readFileSync(
    join(koren, "src/components/na-kole/admin/NaKoleUceniPrehled.tsx"),
    "utf8",
  );
  const upozorneni = readFileSync(
    join(koren, "src/components/na-kole/admin/UpozorneniHistorie.tsx"),
    "utf8",
  );
  const sekce = readFileSync(join(koren, "src/lib/na-kole/admin/sekce.ts"), "utf8");
  const zapis = readFileSync(join(koren, "src/lib/na-kole/uloziste/blob.ts"), "utf8");
  overit("cesta archivu", NA_KOLE_CESTA_HISTORIE === "na-kole/historie.json" && blob.includes("NA_KOLE_CESTA_HISTORIE"));
  overit(
    "podmíněný soukromý zápis",
    blob.includes('access: "private"') &&
      blob.includes("allowOverwrite: etag !== null") &&
      blob.includes("ifMatch: etag") &&
      blob.includes("jeNaKoleTestovaciBeh") &&
      blob.includes("BlobNotFoundError"),
  );
  overit(
    "stažení jen pro správce",
    route.includes("jeAdminPrihlasen") &&
      route.includes("jeNaKoleTestovaciBeh") &&
      route.includes("jsonKeStazeniHistorie") &&
      route.includes("nazevSouboruHistorie") &&
      route.includes("X-Na-Kole-Historie-Dukaz") &&
      route.includes("no-store") &&
      route.includes("attachment") &&
      !route.includes("put(") &&
      !route.includes("del("),
  );
  overit(
    "vyprázdnění jen pro správce a testovací historii",
    blob.includes("jeAdminPrihlasen") &&
      blob.includes("jeNaKoleTestovaciBeh") &&
      blob.includes("vyprazdnitNaKoleHistorii") &&
      blob.includes("etagZDukazuStazeni") &&
      blob.includes("provestVyprazdneniHistorie") &&
      !blob.includes("del(") &&
      !blob.includes("na-kole/dokument.json") &&
      !blob.includes("na-kole/zalohy") &&
      !blob.includes("brana-uceni") &&
      !akce.includes("na-kole/dokument.json") &&
      !akce.includes("na-kole/zalohy") &&
      !akce.includes("brana-uceni") &&
      !dukazSoubor.includes("brana-uceni"),
  );
  overit(
    "sekce Učení v Záloze",
    zaloha.includes("<NaKoleZalohyPrehled") &&
      zaloha.indexOf("<NaKoleZalohyPrehled") < zaloha.indexOf("<NaKoleUceniPrehled") &&
      zaloha.includes("<NaKoleUceniPrehled") &&
      prehledSoubor.includes("Počet záznamů") &&
      prehledSoubor.includes("Období") &&
      prehledSoubor.includes("Velikost") &&
      prehledSoubor.includes("Stáhnout JSON") &&
      prehledSoubor.includes("Vyprázdnit historii") &&
      prehledSoubor.includes("Před vyprázdněním mějte stažený soubor bezpečně uložený") &&
      prehledSoubor.includes("Opravdu vyprázdnit") &&
      !prehledSoubor.includes("Smazat") &&
      !prehledSoubor.includes("nk-chyba") &&
      !sekce.includes('id: "uceni"'),
  );
  overit("upozornění není červená chyba", !upozorneni.includes("nk-chyba"));
  overit(
    "historie není kulturní učení",
    !blob.includes("brana-uceni") && !blob.includes("vyprazdnitUceniArchiv") && zapis.includes("zaznamenatNaKoleHistorii"),
  );

  const verejne = ["page.tsx", "tyden/page.tsx", "vikend/page.tsx", "zitra/page.tsx"]
    .map((cesta) => readFileSync(join(koren, "src/app/na-kole/(verejne)", cesta), "utf8"))
    .join("\n");
  overit("veřejné stránky historii nečtou", !verejne.includes("historie"));

  const stare = sestavitMisto("stare-misto", "Staré místo");
  const staryArchiv = parsovatNaKoleHistorii({
    verze: 1,
    zaznamy: [
      {
        cas: "2026-12-01T10:00:00.000Z",
        typ: "ulozeni",
        id: "stare-misto",
        misto: stare,
      },
    ],
  });
  overit(
    "starý záznam Učení bez interní lokality zůstane platný",
    staryArchiv?.zaznamy[0]?.misto.interniLokalita === null,
  );
  const surovaKovarna = sestavitMisto("nova-kovarna", "Kovárna");
  if (typeof surovaKovarna !== "object" || surovaKovarna === null) {
    throw new Error("Zkušební místo pro lokalitu nevzniklo.");
  }
  const zaznamLokality = kanonMisto({ ...surovaKovarna, interniLokalita: "Lutová" });
  const archivLokality = parsovatNaKoleHistorii({
    verze: 1,
    zaznamy: [
      {
        cas: "2026-12-03T10:00:00.000Z",
        typ: "ulozeni",
        id: "nova-kovarna",
        misto: zaznamLokality,
      },
    ],
  });
  overit(
    "nový záznam Učení interní lokalitu udrží",
    archivLokality?.zaznamy[0]?.misto.interniLokalita === "Lutová",
  );

  const rezHistorie = blob.indexOf("/** Správa podle společných voleb. */");
  const starsiHistorie = blob.slice(0, rezHistorie);
  const spravaHistorie = blob.slice(rezHistorie);
  const cteniSpravy = spravaHistorie.slice(
    spravaHistorie.indexOf("async function nacistHistoriiDleProstredi"),
    spravaHistorie.indexOf("async function ulozitHistoriiDleProstredi"),
  );
  const zobrazeni = blob.slice(
    blob.indexOf("export async function nacistNaKoleHistoriiProZobrazeni"),
    blob.indexOf("export async function zaznamenatNaKoleHistorii("),
  );
  const vyprazdneniZdroj = blob.slice(
    blob.indexOf("export async function vyprazdnitNaKoleHistorii"),
    blob.indexOf("/** Správa podle společných voleb. */"),
  );
  const prihlaseni = route.indexOf("await jeAdminPrihlasen()");
  const prostredi = route.indexOf("prostrediNaKole()");
  const poradiNacteni = route.indexOf("nacistNaKoleHistoriiProZobrazeni()");
  const zalohaMist = readFileSync(join(koren, "src/lib/na-kole/zaloha/sit.ts"), "utf8");
  const zalohaSpoluprace = readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8");
  overit(
    "zdroj čtení historie nezapisuje a stažení jde přes společné volby",
    rezHistorie > 0 &&
      zobrazeni.includes("return nacistHistoriiDleProstredi()") &&
      !zobrazeni.includes("put(") &&
      !zobrazeni.includes("ulozitDoTestovacihoUloziste") &&
      cteniSpravy.indexOf("volbySoukromehoUlozisteNaKole()") < cteniSpravy.indexOf("head(") &&
      cteniSpravy.indexOf("head(") < cteniSpravy.indexOf("get(") &&
      cteniSpravy.includes("BlobNotFoundError") &&
      !cteniSpravy.includes("put(") &&
      !cteniSpravy.includes("del(") &&
      !starsiHistorie.includes("volbySoukromehoUlozisteNaKole()"),
  );
  overit(
    "zdroj stažení nic nezapisuje, přihlášení je první a důkaz zůstává",
    prihlaseni >= 0 &&
      prihlaseni < prostredi &&
      prostredi < poradiNacteni &&
      route.includes("jeNaKoleTestovaciBeh()") &&
      route.includes('prostrediNaKole() !== "produkce"') &&
      route.includes("jsonKeStazeniHistorie") &&
      route.includes('cteni.stav === "platny" && cteni.archiv.zaznamy.length > 0') &&
      route.includes("vydatDukazStazeni") &&
      route.includes("X-Na-Kole-Historie-Dukaz") &&
      !route.includes("put(") &&
      !route.includes("del(") &&
      !route.includes("vyprazdnitNaKoleHistorii"),
  );
  overit(
    "zdroj vyprázdnění jde přes společné volby a mimo povolený běh se nezapisuje",
    vyprazdneniZdroj.includes("jeAdminPrihlasen") &&
      vyprazdneniZdroj.indexOf("jeAdminPrihlasen") < vyprazdneniZdroj.indexOf("jeNaKoleTestovaciBeh()") &&
      vyprazdneniZdroj.includes('prostrediNaKole() !== "produkce"') &&
      vyprazdneniZdroj.includes("nacistHistoriiDleProstredi") &&
      vyprazdneniZdroj.includes("ulozitHistoriiDleProstredi") &&
      !vyprazdneniZdroj.includes("ulozitDoTestovacihoUloziste") &&
      !vyprazdneniZdroj.includes("nacistZTestovacihoUloziste") &&
      !vyprazdneniZdroj.includes("volbySoukromehoUlozisteNaKole()") &&
      !vyprazdneniZdroj.includes("put(") &&
      !vyprazdneniZdroj.includes("del("),
  );
  overit(
    "zdroj záloh čtení historie nevolá a soubory berou společné volby",
    !zalohaMist.includes("nacistNaKoleHistoriiProZobrazeni") &&
      !zalohaMist.includes("nacistHistoriiDleProstredi") &&
      zalohaMist.includes("volbySoukromehoUlozisteNaKole()") &&
      zalohaMist.includes("jeNaKoleTestovaciBeh()") &&
      !zalohaSpoluprace.includes("nacistNaKoleHistoriiProZobrazeni") &&
      !zalohaSpoluprace.includes("nacistHistoriiDleProstredi") &&
      zalohaSpoluprace.includes("volbySoukromehoUlozisteNaKole()") &&
      zalohaSpoluprace.includes("jeNaKoleTestovaciBeh()"),
  );
  await overitVolbyHistorie();
}

const TOKEN_PRODUKCE = `vercel_blob_rw_${NA_KOLE_PRODUKCNI_ULOZISTE}_pouzeProTest`;
const TOKEN_KULTURNI = "vercel_blob_rw_8l4CDeJsxUEt11AJ_pouzeProTest";
const KULTURNI_ID = "8l4CDeJsxUEt11AJ";

async function overitVolbyHistorie() {
  const puvodni = new Map<string, string | undefined>();
  const klice = [
    "VERCEL_ENV",
    "VERCEL_GIT_COMMIT_REF",
    "VERCEL_OIDC_TOKEN",
    "NA_KOLE_PROD_STORE_ID",
    "NA_KOLE_PROD_READ_WRITE_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
    "BLOB_STORE_ID",
  ] as const;
  for (const klic of klice) puvodni.set(klic, process.env[klic]);
  const smazat = () => {
    for (const klic of klice) delete process.env[klic];
  };
  const zastavit = (nazev: string, operace: () => void) => {
    try {
      operace();
      overit(nazev, false);
    } catch {
      overit(nazev, true);
    }
  };
  try {
    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PRODUKCE;
    process.env.BLOB_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const produkce = volbySoukromehoUlozisteNaKole();
    const poProdukci = uplatnitPojistkuVolby(produkce) as { storeId?: string; token?: string };
    overit(
      "produkční čtení historie míří na vlastní úložiště a ne na kulturní",
      produkce.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        produkce.token === TOKEN_PRODUKCE &&
        poProdukci.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        poProdukci.token === TOKEN_PRODUKCE &&
        !JSON.stringify(poProdukci).includes(KULTURNI_ID),
    );
    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    zastavit("chybějící token historie volby nevrátí", () => {
      volbySoukromehoUlozisteNaKole();
    });
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    zastavit("kulturní token historie volby nevrátí", () => {
      volbySoukromehoUlozisteNaKole();
    });
    smazat();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PRODUKCE;
    process.env.BLOB_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const nahled = volbySoukromehoUlozisteNaKole();
    const poNahledu = uplatnitPojistkuVolby(nahled) as { storeId?: string; token?: string; access?: string };
    overit(
      "náhled historie zůstane v testovacím úložišti",
      nahled.access === "private" &&
        nahled.token === undefined &&
        nahled.storeId === undefined &&
        poNahledu.storeId === NA_KOLE_TESTOVACI_ULOZISTE &&
        poNahledu.token === undefined &&
        !JSON.stringify(nahled).includes(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !JSON.stringify(poNahledu).includes(KULTURNI_ID) &&
        !JSON.stringify(poNahledu).includes(NA_KOLE_PRODUKCNI_ULOZISTE),
    );
  } finally {
    for (const [klic, hodnota] of puvodni) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
  }
}

hlavni().catch((chyba: unknown) => {
  console.error(chyba instanceof Error ? chyba.message : chyba);
  process.exit(1);
});
