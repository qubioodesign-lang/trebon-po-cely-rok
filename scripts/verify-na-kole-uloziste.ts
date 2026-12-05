/**
 * Ověření ukládání NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-uloziste
 * Síť nevolá a soubor blob.ts nenačítá.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import { NA_KOLE_CESTA_DOKUMENTU } from "../src/lib/na-kole/uloziste/cesta";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "../src/lib/na-kole/uloziste/klasifikace";
import {
  prikazNahraditMisto,
  prikazOdebratMisto,
  prikazZalozitDokument,
  prikazZalozitMisto,
  prikazZmenitVyber,
  type NaKolePrikaz,
} from "../src/lib/na-kole/uloziste/prikazy";
import {
  NA_KOLE_MAX_POKUSU_ZAPISU,
  nacistNaKoleDokument,
  provestNaKolePrikaz,
  type NaKoleUlozisteIo,
} from "../src/lib/na-kole/uloziste/smycka";
import { NA_KOLE_HLASKY } from "../src/lib/na-kole/uloziste/vysledky";
import { spustitZkouskuUlozeniNaKole } from "../src/lib/na-kole/uloziste/zkouska";
const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

const zavreno: NaKoleStavDne = { stav: "zavreno" };

function overit(nazev: string, podminka: boolean, detail = ""): void {
  if (!podminka) {
    throw new Error(detail ? `${nazev}: ${detail}` : nazev);
  }
  console.log(`OK  ${nazev}`);
}

function otevreno(od: string, konec: string): NaKoleStavDne {
  return { stav: "otevreno", intervaly: [{ od, do: konec }] };
}

function sestavitMisto(
  id: string,
  nazev: string,
  sobota: NaKoleStavDne = zavreno,
  nedele: NaKoleStavDne = zavreno,
): unknown {
  const tyden = Object.fromEntries(
    NA_KOLE_DNY.map((den) => [
      den,
      den === "sobota" ? sobota : den === "nedele" ? nedele : zavreno,
    ]),
  );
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

function dokumentZ(mista: readonly NaKoleMisto[]): NaKoleDokument {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista,
  });
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => chyba.zprava).join(" | "));
  }
  return vysledek.dokument;
}

function spustit(io: NaKoleUlozisteIo, prikaz: NaKolePrikaz) {
  return provestNaKolePrikaz(io, prikaz, klasifikace);
}

function pamet(pocatek: NaKoleDokument | null = null) {
  let dokument = pocatek ? dokumentZ(pocatek.mista) : null;
  let etagCislo = dokument ? 1 : 0;
  let zapisu = 0;
  const etagy: Array<string | null> = [];
  const io: NaKoleUlozisteIo = {
    async nacist() {
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      etagy.push(etag);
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
  return {
    io,
    zapisu: () => zapisu,
    dokument: () => dokument,
    etagy: () => etagy,
  };
}

function cestySouboru(adresar: string): string[] {
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (polozka.isDirectory()) nalezene.push(...cestySouboru(cesta));
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) nalezene.push(cesta);
  }
  return nalezene;
}

function textSlozky(adresar: string, pominout: (cesta: string) => boolean = () => false): string {
  let text = "";
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (pominout(cesta)) continue;
    if (polozka.isDirectory()) {
      text += textSlozky(cesta, pominout);
    } else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) {
      text += readFileSync(cesta, "utf8");
    }
  }
  return text;
}

async function hlavni(): Promise<void> {
  const hajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("11:00", "02:00")),
  );
  const rybnik = kanonMisto(sestavitMisto("fiktivni-rybnik", "Fiktivní rybník"));

  const prvni = pamet();
  const zalozeni = await spustit(prvni.io, prikazZalozitDokument());
  overit(
    "první založení dokumentu",
    zalozeni.stav === "ulozeno" &&
      zalozeni.dokument.mista.length === 0 &&
      prvni.etagy()[0] === null &&
      prvni.zapisu() === 1,
  );

  const nacteni = await nacistNaKoleDokument(prvni.io);
  overit(
    "načtení existujícího dokumentu",
    nacteni.stav === "platny" && nacteni.dokument.mista.length === 0 && nacteni.etag === "1",
  );

  const sMistem = pamet();
  const zalozeniMista = await spustit(sMistem.io, prikazZalozitMisto(hajenka));
  overit(
    "založení místa",
    zalozeniMista.stav === "ulozeno" &&
      zalozeniMista.dokument.mista.length === 1 &&
      zalozeniMista.dokument.mista[0]?.nazev === "Fiktivní hájenka" &&
      zalozeniMista.dokument.mista[0]?.bezny.tyden.sobota.stav === "otevreno" &&
      sMistem.etagy()[0] === null,
  );

  const puvodniHajenka = sMistem.dokument()?.mista[0];
  if (!puvodniHajenka) throw new Error("Uložené místo chybí.");
  const zmenena = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("10:00", "18:00")),
  );
  const zmena = await spustit(
    sMistem.io,
    prikazNahraditMisto("fiktivni-hajenka", puvodniHajenka, zmenena),
  );
  const sobota = zmena.stav === "ulozeno" ? zmena.dokument.mista[0]?.bezny.tyden.sobota : null;
  overit(
    "změna existujícího místa",
    zmena.stav === "ulozeno" &&
      sobota?.stav === "otevreno" &&
      JSON.stringify(sobota.intervaly) === JSON.stringify([{ od: "10:00", do: "18:00" }]),
  );

  const dve = pamet(dokumentZ([hajenka, rybnik]));
  const puvodniRybnik = dve.dokument()?.mista.find((misto) => misto.id === "fiktivni-rybnik");
  const rybnikPoZmene = kanonMisto(
    sestavitMisto("fiktivni-rybnik", "Fiktivní rybník", otevreno("09:00", "17:00")),
  );
  const zmenaDruheho = await spustit(
    dve.io,
    prikazNahraditMisto("fiktivni-rybnik", puvodniRybnik, rybnikPoZmene),
  );
  const zachovana =
    zmenaDruheho.stav === "ulozeno"
      ? zmenaDruheho.dokument.mista.find((misto) => misto.id === "fiktivni-hajenka")
      : null;
  overit(
    "zachování ostatních míst",
    Boolean(zachovana) && JSON.stringify(zachovana) === JSON.stringify(hajenka),
  );

  const predNeplatnym = JSON.stringify(dve.dokument());
  const zapisuPredNeplatnym = dve.zapisu();
  const neplatne = await spustit(
    dve.io,
    prikazNahraditMisto(
      "fiktivni-hajenka",
      hajenka,
      sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka", otevreno("10:00", "10:00")),
    ),
  );
  overit(
    "odmítnutí neplatných dat",
    neplatne.stav === "neplatne" &&
      dve.zapisu() === zapisuPredNeplatnym &&
      JSON.stringify(dve.dokument()) === predNeplatnym,
  );

  const cteniSelhalo: NaKoleUlozisteIo = {
    async nacist() {
      throw new Error("čtení selhalo");
    },
    async ulozit() {
      throw new Error("zápis se neměl volat");
    },
  };
  const chybaCteni = await spustit(cteniSelhalo, prikazZalozitMisto(hajenka));
  overit("chyba čtení", chybaCteni.stav === "nedostupne");

  let zapisuNeplatneho = 0;
  const neplatnyDokumentIo: NaKoleUlozisteIo = {
    async nacist() {
      return { stav: "neplatny", etag: "9" };
    },
    async ulozit() {
      zapisuNeplatneho += 1;
      return { etag: "10" };
    },
  };
  const neplatny = await spustit(neplatnyDokumentIo, prikazZalozitDokument());
  overit(
    "neplatný existující dokument",
    neplatny.stav === "neplatnyDokument" && zapisuNeplatneho === 0,
  );

  const predChybou = pamet(dokumentZ([hajenka]));
  const puvodniPredChybou = JSON.stringify(predChybou.dokument());
  let zapisuChyby = 0;
  const chybaZapisu = await spustit(
    {
      nacist: () => predChybou.io.nacist(),
      async ulozit() {
        zapisuChyby += 1;
        throw new Error("úložiště odmítlo zápis");
      },
    },
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "chyba zápisu",
    chybaZapisu.stav === "nedostupne" &&
      zapisuChyby === 1 &&
      JSON.stringify(predChybou.dokument()) === puvodniPredChybou,
  );

  const soubezneZalozeni = pamet(dokumentZ([hajenka]));
  let prvniCteniZalozeni = true;
  const vysledekSoubeznehoZalozeni = await spustit(
    {
      async nacist() {
        if (prvniCteniZalozeni) {
          prvniCteniZalozeni = false;
          return { stav: "neexistuje" };
        }
        return soubezneZalozeni.io.nacist();
      },
      ulozit: soubezneZalozeni.io.ulozit,
    },
    prikazZalozitMisto(rybnik),
  );
  const idPoSoubeznemZalozeni =
    vysledekSoubeznehoZalozeni.stav === "ulozeno"
      ? vysledekSoubeznehoZalozeni.dokument.mista.map((misto) => misto.id).sort()
      : [];
  overit(
    "souběžné založení dokumentu",
    vysledekSoubeznehoZalozeni.stav === "ulozeno" &&
      JSON.stringify(idPoSoubeznemZalozeni) ===
        JSON.stringify(["fiktivni-hajenka", "fiktivni-rybnik"]),
  );

  const stejneSoubezne = pamet(dokumentZ([hajenka]));
  let prvniStejne = true;
  const stejneZalozeni = await spustit(
    {
      async nacist() {
        if (prvniStejne) {
          prvniStejne = false;
          return { stav: "neexistuje" };
        }
        return stejneSoubezne.io.nacist();
      },
      ulozit: stejneSoubezne.io.ulozit,
    },
    prikazZalozitMisto(hajenka),
  );
  overit(
    "souběžné založení stejného místa bez duplicity",
    stejneZalozeni.stav === "ulozeno" && stejneZalozeni.dokument.mista.length === 1,
  );

  const jinaHajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Jiná hájenka", otevreno("11:00", "02:00")),
  );
  const konfliktZalozeni = pamet(dokumentZ([hajenka]));
  let prvniKonfliktZalozeni = true;
  const stejneId = await spustit(
    {
      async nacist() {
        if (prvniKonfliktZalozeni) {
          prvniKonfliktZalozeni = false;
          return { stav: "neexistuje" };
        }
        return konfliktZalozeni.io.nacist();
      },
      ulozit: konfliktZalozeni.io.ulozit,
    },
    prikazZalozitMisto(jinaHajenka),
  );
  overit(
    "souběžné založení stejného id s jiným obsahem",
    stejneId.stav === "konflikt" &&
      stejneId.duvod === "udaj" &&
      konfliktZalozeni.dokument()?.mista[0]?.nazev === "Fiktivní hájenka",
  );

  const ciziHajenka = kanonMisto(
    sestavitMisto("fiktivni-hajenka", "Hájenka po cizím zápisu", otevreno("11:00", "02:00")),
  );
  const ciziDokument = dokumentZ([ciziHajenka, rybnik]);
  const soubeznaMista = pamet(ciziDokument);
  const vychozi = dokumentZ([hajenka, rybnik]);
  let prvniSoubezneCteni = true;
  const soubeznaZmena = await spustit(
    {
      async nacist() {
        if (prvniSoubezneCteni) {
          prvniSoubezneCteni = false;
          return { stav: "platny", dokument: vychozi, etag: "stary" };
        }
        return soubeznaMista.io.nacist();
      },
      async ulozit(dokument, etag) {
        if (etag === "stary") throw new BlobPreconditionFailedError();
        return soubeznaMista.io.ulozit(dokument, etag);
      },
    },
    prikazNahraditMisto("fiktivni-rybnik", rybnik, rybnikPoZmene),
  );
  const hajenkaPoSoubehu =
    soubeznaZmena.stav === "ulozeno"
      ? soubeznaZmena.dokument.mista.find((misto) => misto.id === "fiktivni-hajenka")
      : null;
  const rybnikPoSoubehu =
    soubeznaZmena.stav === "ulozeno"
      ? soubeznaZmena.dokument.mista.find((misto) => misto.id === "fiktivni-rybnik")
      : null;
  overit(
    "souběžné změny různých míst",
    soubeznaZmena.stav === "ulozeno" &&
      JSON.stringify(hajenkaPoSoubehu) === JSON.stringify(ciziHajenka) &&
      JSON.stringify(rybnikPoSoubehu?.bezny.tyden.sobota) ===
        JSON.stringify(otevreno("09:00", "17:00")),
  );

  const konfliktUdaje = pamet(dokumentZ([ciziHajenka]));
  let prvniKonfliktUdaje = true;
  const konflikt = await spustit(
    {
      async nacist() {
        if (prvniKonfliktUdaje) {
          prvniKonfliktUdaje = false;
          return { stav: "platny", dokument: dokumentZ([hajenka]), etag: "stary" };
        }
        return konfliktUdaje.io.nacist();
      },
      async ulozit(dokument, etag) {
        if (etag === "stary") throw new BlobPreconditionFailedError();
        return konfliktUdaje.io.ulozit(dokument, etag);
      },
    },
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "konflikt změn stejného údaje",
    konflikt.stav === "konflikt" &&
      konflikt.duvod === "udaj" &&
      konfliktUdaje.dokument()?.mista[0]?.nazev === "Hájenka po cizím zápisu",
  );

  const opakovani = pamet();
  const prvniPokus = await spustit(opakovani.io, prikazZalozitMisto(hajenka));
  const zapisuPoPrvnim = opakovani.zapisu();
  const druhyPokus = await spustit(opakovani.io, prikazZalozitMisto(hajenka));
  overit(
    "opakovaný pokus bez duplicity",
    prvniPokus.stav === "ulozeno" &&
      druhyPokus.stav === "ulozeno" &&
      druhyPokus.dokument.mista.length === 1 &&
      opakovani.zapisu() === zapisuPoPrvnim,
  );

  let prijato: NaKoleDokument | null = null;
  let etagPoPrijeti = 0;
  let zapisuPrijeti = 0;
  const preruseni: NaKoleUlozisteIo = {
    async nacist() {
      if (!prijato) return { stav: "neexistuje" };
      return { stav: "platny", dokument: prijato, etag: String(etagPoPrijeti) };
    },
    async ulozit(dokument) {
      zapisuPrijeti += 1;
      prijato = dokumentZ(dokument.mista);
      etagPoPrijeti += 1;
      throw new TypeError("fetch failed");
    },
  };
  const poPreruseni = await spustit(preruseni, prikazZalozitMisto(hajenka));
  overit(
    "přerušení spojení po přijetí zápisu",
    poPreruseni.stav === "ulozeno" &&
      zapisuPrijeti === 1 &&
      poPreruseni.dokument.mista.length === 1 &&
      poPreruseni.dokument.mista[0]?.nazev === "Fiktivní hájenka",
  );

  let zapisuVycerpani = 0;
  const vycerpani: NaKoleUlozisteIo = {
    async nacist() {
      zapisuVycerpani += 0;
      return { stav: "platny", dokument: dokumentZ([hajenka]), etag: `e${zapisuVycerpani + 1}` };
    },
    async ulozit() {
      zapisuVycerpani += 1;
      throw new BlobPreconditionFailedError();
    },
  };
  const poLimitu = await spustit(
    vycerpani,
    prikazNahraditMisto("fiktivni-hajenka", hajenka, zmenena),
  );
  overit(
    "vyčerpání povoleného počtu pokusů",
    poLimitu.stav === "konflikt" &&
      poLimitu.duvod === "vycerpano" &&
      zapisuVycerpani === NA_KOLE_MAX_POKUSU_ZAPISU,
  );

  const plny = pamet(dokumentZ([hajenka]));
  const bezPrepsani = await spustit(plny.io, prikazZalozitDokument());
  overit(
    "existující dokument se nezakládá znovu",
    bezPrepsani.stav === "ulozeno" &&
      bezPrepsani.dokument.mista.length === 1 &&
      plny.zapisu() === 0,
  );

  let zapisuNejasne = 0;
  const nepotvrzenoIo: NaKoleUlozisteIo = {
    async nacist() {
      if (zapisuNejasne === 0) return { stav: "neexistuje" };
      return { stav: "nedostupne" };
    },
    async ulozit() {
      zapisuNejasne += 1;
      throw new TypeError("fetch failed");
    },
  };
  const nepotvrzeno = await spustit(nepotvrzenoIo, prikazZalozitMisto(hajenka));
  overit(
    "nepotvrzený výsledek při výpadku ověření",
    nepotvrzeno.stav === "nepotvrzeno" && zapisuNejasne === 1,
  );

  const kOdstraneni = pamet(dokumentZ([hajenka, rybnik]));
  const odstraneni = await spustit(
    kOdstraneni.io,
    prikazOdebratMisto("fiktivni-hajenka", hajenka),
  );
  const znovuOdstraneni = await spustit(
    kOdstraneni.io,
    prikazOdebratMisto("fiktivni-hajenka", hajenka),
  );
  overit(
    "odstranění jen zvoleného místa",
    odstraneni.stav === "ulozeno" &&
      odstraneni.dokument.mista.length === 1 &&
      odstraneni.dokument.mista[0]?.id === "fiktivni-rybnik" &&
      znovuOdstraneni.stav === "ulozeno" &&
      znovuOdstraneni.dokument.mista.length === 1,
  );

  const prazdnaZkouska = pamet();
  const typyZkousky: string[] = [];
  const prakticka = await spustitZkouskuUlozeniNaKole({
    nacist: () => prazdnaZkouska.io.nacist(),
    ulozit: async (prikaz) => {
      typyZkousky.push(prikaz.typ);
      return provestNaKolePrikaz(prazdnaZkouska.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška na prázdném úložišti",
    prakticka.vysledek === "prosel" &&
      JSON.stringify(typyZkousky) ===
        JSON.stringify(["zalozitMisto", "nahraditMisto", "odebratMisto"]) &&
      prazdnaZkouska.dokument()?.verze === 1 &&
      prazdnaZkouska.dokument()?.mista.length === 0 &&
      prakticka.kroky.map((krok) => krok.nazev).join("|") ===
        [
          "založení fiktivního místa",
          "nové načtení a shoda údajů",
          "změna otevírací doby",
          "nové načtení a shoda změny",
          "zachování nezměněných údajů",
          "odstranění pouze fiktivního místa",
          "výsledný platný prázdný dokument",
        ].join("|"),
  );

  const obsazenaZkouska = pamet(dokumentZ([rybnik]));
  let zapisuObsazene = 0;
  const zastavena = await spustitZkouskuUlozeniNaKole({
    nacist: () => obsazenaZkouska.io.nacist(),
    ulozit: async (prikaz) => {
      zapisuObsazene += 1;
      return provestNaKolePrikaz(obsazenaZkouska.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška se zastaví, když dokument už obsahuje místo",
    zastavena.vysledek === "zastaveno" &&
      zapisuObsazene === 0 &&
      obsazenaZkouska.dokument()?.mista[0]?.id === "fiktivni-rybnik",
  );

  const bezCteni = await spustitZkouskuUlozeniNaKole({
    nacist: async () => ({ stav: "nedostupne" }),
    ulozit: async () => {
      throw new Error("zápis se neměl volat");
    },
  });
  overit("praktická zkouška při chybě čtení nezapisuje", bezCteni.vysledek === "zastaveno");

  const poSelhani = pamet();
  let zapisuPoSelhani = 0;
  const nedokoncena = await spustitZkouskuUlozeniNaKole({
    nacist: () => poSelhani.io.nacist(),
    ulozit: async (prikaz) => {
      if (prikaz.typ !== "zalozitMisto") {
        zapisuPoSelhani += 1;
        return { stav: "nedostupne", hlaska: NA_KOLE_HLASKY.nedostupne };
      }
      return provestNaKolePrikaz(poSelhani.io, prikaz, klasifikace);
    },
  });
  overit(
    "praktická zkouška po neúspěchu nepokračuje",
    nedokoncena.vysledek === "zastaveno" &&
      zapisuPoSelhani === 1 &&
      poSelhani.dokument()?.mista.length === 1 &&
      nedokoncena.skutecnyStav.includes("fiktivni-hajenka"),
  );

  const zaznamy: string[] = [];
  const vyberUloziste = pamet(dokumentZ([hajenka, rybnik]));
  const zarazeni = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(hajenka.id, "zaradit"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:00.000Z",
      async zaznamenat(zaznam) {
        zaznamy.push(zaznam.id);
        return "zapsano";
      },
    },
  );
  const poZarazeni = vyberUloziste.dokument()?.mista.find((misto) => misto.id === hajenka.id);
  const rybnikBezeZmeny = vyberUloziste.dokument()?.mista.find((misto) => misto.id === rybnik.id);
  overit(
    "zařazení uloží jen Výběr a zapíše snímek",
    zarazeni.stav === "ulozeno" &&
      zarazeni.historie === "zapsana" &&
      zaznamy.join(",") === hajenka.id &&
      poZarazeni?.vyber.zarazeno === true &&
      poZarazeni.vyber.poradi === 1 &&
      poZarazeni.verejne === true &&
      poZarazeni.nazev === hajenka.nazev &&
      JSON.stringify(rybnikBezeZmeny) === JSON.stringify(rybnik) &&
      vyberUloziste.etagy()[0] === "1",
  );
  const druheZarazeni = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(rybnik.id, "zaradit"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:01.000Z",
      async zaznamenat(zaznam) {
        zaznamy.push(`${zaznam.id}:${zaznam.misto.vyber.zarazeno ? zaznam.misto.vyber.poradi : 0}`);
        return "zapsano";
      },
    },
  );
  overit(
    "druhé místo jde na konec a historie má jen něj",
    druheZarazeni.stav === "ulozeno" &&
      druheZarazeni.historie === "zapsana" &&
      zaznamy.at(-1) === `${rybnik.id}:2`,
  );
  const posun = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(rybnik.id, "nahoru"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:02.000Z",
      async zaznamenat() {
        return "selhalo";
      },
    },
  );
  const poPosunu = vyberUloziste.dokument()?.mista ?? [];
  const poradiMista = (id: string) => {
    const nalezene = poPosunu.find((misto) => misto.id === id);
    return nalezene?.vyber.zarazeno ? nalezene.vyber.poradi : 0;
  };
  overit(
    "neúspěšné Učení neruší uložené pořadí",
    posun.stav === "ulozeno" &&
      posun.historie === "selhala" &&
      poradiMista(rybnik.id) === 1 &&
      poradiMista(hajenka.id) === 2,
  );
  const oba: string[] = [];
  const zpet = await provestNaKolePrikaz(
    vyberUloziste.io,
    prikazZmenitVyber(hajenka.id, "nahoru"),
    klasifikace,
    {
      ted: () => "2026-12-03T12:00:03.000Z",
      async zaznamenat(zaznam) {
        oba.push(zaznam.id);
        return "zapsano";
      },
    },
  );
  overit(
    "posun zapíše snímek obou změněných míst",
    zpet.stav === "ulozeno" &&
      zpet.historie === "zapsana" &&
      oba.slice().sort().join(",") === [hajenka.id, rybnik.id].slice().sort().join(","),
  );

  const root = fileURLToPath(new URL("..", import.meta.url));
  const uloziste = textSlozky(join(root, "src/lib/na-kole/uloziste"));
  const ciziOdkazy = cestySouboru(join(root, "src/app")).filter((cesta) =>
    readFileSync(cesta, "utf8").includes("na-kole/uloziste"),
  );
  const docasnaStranka = join(root, "src/app/na-kole/admin/zkouska-uloziste");
  const napojeniZalohy = join(root, "src/lib/na-kole/zaloha/sit.ts");
  const zkouskaZalohy = join(root, "src/lib/na-kole/zaloha/zkouska.ts");
  const spravaMist = join(root, "src/lib/na-kole/admin/mista-sit.ts");
  const verejnyZdroj = join(root, "src/lib/na-kole/verejny-zdroj.ts");
  const zivotSpoluprace = join(root, "src/lib/na-kole/spoluprace/zivot-mista.ts");
  const sitSpoluprace = join(root, "src/lib/na-kole/spoluprace/sit.ts");
  const sitZalohySpoluprace = join(root, "src/lib/na-kole/zaloha-spoluprace/sit.ts");
  const ostatniNaKole = textSlozky(
    join(root, "src/lib/na-kole"),
    (cesta) =>
      cesta.includes(`${join("na-kole", "uloziste")}`) ||
      cesta === napojeniZalohy ||
      cesta === zkouskaZalohy ||
      cesta === spravaMist ||
      cesta === verejnyZdroj ||
      cesta === zivotSpoluprace ||
      cesta === sitSpoluprace ||
      cesta === sitZalohySpoluprace,
  );
  const sitZalohy = readFileSync(napojeniZalohy, "utf8");
  const blob = readFileSync(join(root, "src/lib/na-kole/uloziste/blob.ts"), "utf8");
  const cesta = readFileSync(join(root, "src/lib/na-kole/uloziste/cesta.ts"), "utf8");
  overit(
    "oddělení od ukázkových dat a veřejné aplikace",
    NA_KOLE_CESTA_DOKUMENTU === "na-kole/dokument.json" &&
      !uloziste.includes("ukazkova") &&
      !uloziste.includes("BLOB_READ_WRITE_TOKEN") &&
      !uloziste.includes("vercel_blob") &&
      ciziOdkazy.length === 0 &&
      !existsSync(docasnaStranka) &&
      !ostatniNaKole.includes("na-kole/uloziste") &&
      sitZalohy.includes("nacistUlozenyNaKoleDokument") &&
      sitZalohy.includes("vytvoritBlobUlozisteNaKole") &&
      sitZalohy.includes("jeAdminPrihlasen") &&
      sitZalohy.includes("jeNaKoleTestovaciBeh") &&
      readFileSync(spravaMist, "utf8").includes("jeAdminPrihlasen") &&
      readFileSync(spravaMist, "utf8").includes("jeNaKoleTestovaciBeh") &&
      readFileSync(spravaMist, "utf8").includes("ulozitNaKolePrikaz") &&
      readFileSync(spravaMist, "utf8").includes("nacistUlozenyNaKoleDokument") &&
      !readFileSync(spravaMist, "utf8").includes("BLOB_READ_WRITE_TOKEN") &&
      blob.includes("jeNaKoleTestovaciBeh") &&
      blob.includes("allowOverwrite: etag !== null") &&
      blob.includes("useCache: false") &&
      blob.includes('access: "private"') &&
      blob.includes("ifMatch: etag") &&
      cesta.includes("na-kole/dokument.json") &&
      !cesta.includes("brana-") &&
      readFileSync(verejnyZdroj, "utf8").includes("nacistUlozenyNaKoleDokument") &&
      !readFileSync(verejnyZdroj, "utf8").includes("ukazkova") &&
      !readFileSync(verejnyZdroj, "utf8").includes("BLOB_READ_WRITE_TOKEN"),
  );

  console.log("Všechna ověření ukládání prošla.");
}

void hlavni().then(
  () => undefined,
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
