/**
 * Ověření soukromé spolupráce NA KOLE bez zápisu do Blobu a bez redakčních dat.
 * Spuštění: npm run test:na-kole-spoluprace
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import {
  NA_KOLE_CESTA_HISTORIE,
  parsovatNaKoleHistorii,
  type NaKoleZaznamHistorie,
} from "../src/lib/na-kole/historie/archiv";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  verejnyPohledNaKole,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import {
  NA_KOLE_PRODUKCNI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  PojistkaBlobChyba,
  tykaSeFacebookoveKarty,
  volbySoukromehoUlozisteNaKole,
  vykonatAzPoPojistce,
} from "../src/lib/na-kole/pojistka-blob";
import {
  jenProSpravce,
  NA_KOLE_ADMIN_ODMITNUTI,
  type OdmitnutyPristupAdmin,
} from "../src/lib/na-kole/admin/pristup";
import { jeNahodnyKlic, nahodnyKlic } from "../src/lib/na-kole/spoluprace/nahoda";
import { podkladyZCteni } from "../src/lib/na-kole/spoluprace/rozliseni";
import { overitIdentifikator } from "../src/lib/na-kole/spoluprace/overeni";
import { rozhodnoutSpolupraci, SPOLUPRACE_HLASKY } from "../src/lib/na-kole/spoluprace/prikazy";
import {
  nacistSpolupraci,
  provestPrikazSpoluprace,
  type SpolupraceIo,
} from "../src/lib/na-kole/spoluprace/smycka";
import { SPOLUPRACE_CESTA, type SpolupraceDokument } from "../src/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "../src/lib/na-kole/spoluprace/validace";
import {
  odstranitMistoAZneplatnitOdkazy,
  ulozitKontaktMista,
  vytvoritIdentifikatorMista,
  zalozitMistoSNovymZivotem,
  zneplatnitUlozenyIdentifikator,
} from "../src/lib/na-kole/spoluprace/zivot-mista";
import { jeKonfliktZapisuNaKole, jeNejasnyZapisNaKole } from "../src/lib/na-kole/uloziste/klasifikace";
import { NA_KOLE_CESTA_DOKUMENTU } from "../src/lib/na-kole/uloziste/cesta";
import { prikazNahraditMisto } from "../src/lib/na-kole/uloziste/prikazy";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "../src/lib/na-kole/uloziste/smycka";
import { NA_KOLE_PREFIX_ZALOH } from "../src/lib/na-kole/zaloha/obalka";

const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

const CAS = "2026-04-01T08:00:00.000Z";
const CAS_DALSI = "2026-04-02T08:00:00.000Z";
const TELEFON = "777000111";
const POZNAMKA = "Fiktivní vnitřní poznámka";
const DATUM = "2026-04-01";
const G1 = "a".repeat(64);
const G2 = "b".repeat(64);
const G3 = "1".repeat(64);
const T1 = "c".repeat(64);
const T2 = "d".repeat(64);
const T3 = "e".repeat(64);
const zavreno: NaKoleStavDne = { stav: "zavreno" };

function jeOdmitnutyPristup(
  vysledek: string | OdmitnutyPristupAdmin,
): vysledek is OdmitnutyPristupAdmin {
  return typeof vysledek !== "string";
}

function overit(nazev: string, podminka: boolean): void {
  if (!podminka) throw new Error(nazev);
  console.log(`OK  ${nazev}`);
}

function klic(znak: string, poradi: number): string {
  return `${znak}${poradi.toString(16).padStart(2, "0")}`.padEnd(64, znak);
}

function dokumentZ(mista: readonly NaKoleMisto[]): NaKoleDokument {
  const vysledek = validovatNaKoleDokument({ verze: NA_KOLE_VERZE_DOKUMENTU, mista });
  if (!vysledek.ok) throw new Error("fiktivní místo není platné");
  return vysledek.dokument;
}

function sestavitMisto(id: string, nazev: string): NaKoleMisto {
  const tyden = Object.fromEntries(NA_KOLE_DNY.map((den) => [den, zavreno]));
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [
      {
        id,
        nazev,
        mistopis: null,
        odkazMapy: null,
        verejne: true,
        vyber: { zarazeno: false },
        kategorieNarocnosti: 1,
        zdroje: [],
        poznamka: null,
        kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
        bezny: { platnost: { typ: "neomezena" }, tyden },
        sezony: [],
        vyjimky: [],
      },
    ],
  });
  if (!vysledek.ok) throw new Error("fiktivní místo nelze sestavit");
  const misto = vysledek.dokument.mista[0];
  if (!misto) throw new Error("fiktivní místo chybí");
  return misto;
}

function pametMist() {
  let dokument: NaKoleDokument | null = null;
  let etagCislo = 0;
  let zapisu = 0;
  let selhat = 0;
  let neplatny = false;
  let hodit = false;
  const io: NaKoleUlozisteIo = {
    async nacist() {
      if (hodit) throw new Error("cteni");
      if (neplatny) return { stav: "neplatny", etag: "1" };
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      if (selhat > 0) {
        selhat -= 1;
        throw new Error("sit");
      }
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
    nastav(dalsi: NaKoleDokument | null) {
      dokument = dalsi;
      if (dalsi && etagCislo === 0) etagCislo = 1;
    },
    selhatPristi() {
      selhat = 1;
    },
    neplatneCteni(ano: boolean) {
      neplatny = ano;
    },
    hoditCteni(ano: boolean) {
      hodit = ano;
    },
  };
}

function pametSpoluprace() {
  let dokument: SpolupraceDokument | null = null;
  let etagCislo = 0;
  let zapisu = 0;
  let selhat = 0;
  let selhatNa = 0;
  let potvrdit: "ne" | "vyjimka" = "ne";
  let neplatny = false;
  let hodit = false;
  let cizi: SpolupraceDokument | null = null;
  const io: SpolupraceIo = {
    async nacist() {
      if (hodit) throw new Error("cteni");
      if (neplatny) return { stav: "neplatny", etag: dokument ? String(etagCislo) : "1" };
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      if (cizi) {
        const validni = validovatSpolupraci(cizi);
        if (!validni.ok) throw new Error("cizi dokument");
        dokument = validni.dokument;
        etagCislo += 1;
        cizi = null;
        throw new BlobPreconditionFailedError();
      }
      if (selhatNa === zapisu) {
        selhatNa = 0;
        throw new Error("sit");
      }
      if (selhat > 0) {
        selhat -= 1;
        throw new Error("sit");
      }
      if (etag === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      const validni = validovatSpolupraci(novy);
      if (!validni.ok) throw new Error("neplatny zapis");
      dokument = validni.dokument;
      etagCislo += 1;
      if (potvrdit === "vyjimka") {
        potvrdit = "ne";
        throw new TypeError("preruseno");
      }
      return { etag: String(etagCislo) };
    },
  };
  return {
    io,
    zapisu: () => zapisu,
    dokument: () => dokument,
    selhatPristi() {
      selhat = 1;
    },
    selhatNaZapisu(poradi: number) {
      selhatNa = poradi;
    },
    vyjimkaPoZapisu() {
      potvrdit = "vyjimka";
    },
    neplatneCteni(ano: boolean) {
      neplatny = ano;
    },
    hoditCteni(ano: boolean) {
      hodit = ano;
    },
    podstrcit(dalsi: SpolupraceDokument) {
      cizi = dalsi;
    },
  };
}

function existuje(mista: ReturnType<typeof pametMist>, id: string): boolean {
  return mista.dokument()?.mista.some((misto) => misto.id === id) === true;
}

function zaznam(dokument: SpolupraceDokument | null, id: string) {
  return dokument?.zaznamy.find((polozka) => polozka.mistoId === id) ?? null;
}

function zdroje(generace: string[], identifikatory: string[], cas = () => CAS) {
  let g = 0;
  let t = 0;
  return {
    generace: () => {
      const dalsi = generace[g] ?? klic("a", g + 1);
      g += 1;
      return dalsi;
    },
    identifikator: () => {
      const dalsi = identifikatory[t] ?? klic("c", t + 1);
      t += 1;
      return dalsi;
    },
    ted: cas,
  };
}

function textSlozky(adresar: string, pominout: (cesta: string) => boolean = () => false): string {
  let text = "";
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (pominout(cesta)) continue;
    if (polozka.isDirectory()) text += textSlozky(cesta, pominout);
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) {
      text += readFileSync(cesta, "utf8");
    }
  }
  return text;
}

function teloFunkce(zdroj: string, nazev: string): string {
  const zacatek = zdroj.indexOf(`export async function ${nazev}`);
  const dalsi = zdroj.indexOf("\nexport ", zacatek + 10);
  return zdroj.slice(zacatek, dalsi === -1 ? undefined : dalsi);
}

const KLIC_POZADAVKU = Symbol.for("@vercel/request-context");

/** Volby a pojistka bez síťového volání. Prostředí se po zkoušce vrátí. */
function overitVyberSoukromehoUloziste(): boolean {
  const svet = globalThis as typeof globalThis & {
    [KLIC_POZADAVKU]?: { get?: () => unknown };
  };
  const puvodni = {
    env: process.env.VERCEL_ENV,
    vetev: process.env.VERCEL_GIT_COMMIT_REF,
    oidc: process.env.VERCEL_OIDC_TOKEN,
    store: process.env.NA_KOLE_PROD_STORE_ID,
    token: process.env.NA_KOLE_PROD_READ_WRITE_TOKEN,
    kontext: svet[KLIC_POZADAVKU],
  };
  const tokenProdukce = `vercel_blob_rw_${NA_KOLE_PRODUKCNI_ULOZISTE}_pouzeProTest`;
  const kulturni = "vercel_blob_rw_8l4CDeJsxUEt11AJ_pouzeProTest";
  const selhalo = (): boolean => {
    try {
      volbySoukromehoUlozisteNaKole();
      return false;
    } catch (error) {
      return error instanceof PojistkaBlobChyba;
    }
  };
  const pojistkaSelze = (volby: unknown): boolean => {
    try {
      vykonatAzPoPojistce(volby, () => {
        throw new Error("sit");
      });
      return false;
    } catch (error) {
      return error instanceof PojistkaBlobChyba;
    }
  };
  try {
    delete svet[KLIC_POZADAVKU];
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    delete process.env.NA_KOLE_PROD_STORE_ID;
    delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    const nahled = volbySoukromehoUlozisteNaKole();
    const predani: { storeId?: string; token?: string; access?: string } = {};
    vykonatAzPoPojistce(nahled, (volby) => {
      Object.assign(predani, volby);
    });
    const nahledDrziTest =
      nahled.access === "private" &&
      nahled.token === undefined &&
      nahled.storeId === undefined &&
      predani.access === "private" &&
      predani.storeId === NA_KOLE_TESTOVACI_ULOZISTE &&
      predani.token === undefined;
    delete process.env.VERCEL_OIDC_TOKEN;
    const bezOidc = selhalo();
    const nahledNepustiProdukci = pojistkaSelze({
      access: "private",
      token: tokenProdukce,
      storeId: NA_KOLE_PRODUKCNI_ULOZISTE,
    });

    process.env.VERCEL_ENV = "production";
    delete process.env.VERCEL_GIT_COMMIT_REF;
    delete process.env.VERCEL_OIDC_TOKEN;
    const bezKonfigurace = selhalo();
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    const bezTokenu = selhalo();
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = kulturni;
    const kulturniToken = selhalo();
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_TESTOVACI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenProdukce;
    const ciziId = selhalo();
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    const produkce = volbySoukromehoUlozisteNaKole();
    const produkcniPredani: { storeId?: string; token?: string; access?: string } = {};
    vykonatAzPoPojistce(produkce, (volby) => {
      Object.assign(produkcniPredani, volby);
    });
    const idPoPojistce = produkcniPredani.storeId;
    const produkceJeVlastni = idPoPojistce === NA_KOLE_PRODUKCNI_ULOZISTE;
    const produkceNeniTest = idPoPojistce !== NA_KOLE_TESTOVACI_ULOZISTE;
    const produkceDrziSoukrome =
      produkce.access === "private" &&
      produkce.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
      produkce.token === tokenProdukce &&
      produkcniPredani.token === tokenProdukce &&
      produkceJeVlastni &&
      produkceNeniTest;

    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    const ostatni = selhalo();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = "jina-vetev";
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    const jinaVetev = selhalo();

    return (
      nahledDrziTest &&
      bezOidc &&
      nahledNepustiProdukci &&
      bezKonfigurace &&
      bezTokenu &&
      kulturniToken &&
      ciziId &&
      produkceDrziSoukrome &&
      ostatni &&
      jinaVetev
    );
  } finally {
    if (puvodni.env === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = puvodni.env;
    if (puvodni.vetev === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
    else process.env.VERCEL_GIT_COMMIT_REF = puvodni.vetev;
    if (puvodni.oidc === undefined) delete process.env.VERCEL_OIDC_TOKEN;
    else process.env.VERCEL_OIDC_TOKEN = puvodni.oidc;
    if (puvodni.store === undefined) delete process.env.NA_KOLE_PROD_STORE_ID;
    else process.env.NA_KOLE_PROD_STORE_ID = puvodni.store;
    if (puvodni.token === undefined) delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    else process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = puvodni.token;
    if (puvodni.kontext === undefined) delete svet[KLIC_POZADAVKU];
    else svet[KLIC_POZADAVKU] = puvodni.kontext;
  }
}

async function hlavni(): Promise<void> {
  const misto = sestavitMisto("fiktivni-hajenka", "Fiktivní hájenka");
  const prejmenovane = { ...misto, nazev: "Fiktivní hájenka u hráze" };
  const nahodaA = nahodnyKlic();
  const nahodaB = nahodnyKlic();
  overit(
    "náhodný klíč má 32 bajtů a dvě volání se liší",
    jeNahodnyKlic(nahodaA) && jeNahodnyKlic(nahodaB) && nahodaA.length === 64 && nahodaA !== nahodaB,
  );

  const mista = pametMist();
  const spoluprace = pametSpoluprace();
  const historie: NaKoleZaznamHistorie[] = [];
  const zalozeni = await zalozitMistoSNovymZivotem(mista.io, spoluprace.io, misto, {
    ...zdroje([G1, G2, G3], [T1, T2, T3]),
    historie: {
      async zaznamenat(zaznam) {
        historie.push(zaznam);
        return "zapsano";
      },
    },
  });
  overit(
    "založení místa zapíše nový život a zastávku",
    zalozeni.stav === "ulozeno" &&
      existuje(mista, misto.id) &&
      zaznam(spoluprace.dokument(), misto.id)?.generace === G1 &&
      spoluprace.zapisu() === 1 &&
      mista.zapisu() === 1,
  );

  const kontakt = await ulozitKontaktMista(
    mista.io,
    spoluprace.io,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G3 },
  );
  const nactenyKontakt = await nacistSpolupraci(spoluprace.io);
  const ulozenyKontakt = nactenyKontakt.stav === "platny" ? zaznam(nactenyKontakt.dokument, misto.id) : null;
  overit(
    "kontakt se uloží a znovu načte, generace zůstane",
    kontakt.stav === "ulozeno" &&
      ulozenyKontakt?.telefon === TELEFON &&
      ulozenyKontakt.poznamka === POZNAMKA &&
      ulozenyKontakt.overeniKontaktu === DATUM &&
      ulozenyKontakt.generace === G1,
  );
  const zapisuPoKontaktu = spoluprace.zapisu();
  const znovuKontakt = await nacistSpolupraci(spoluprace.io);
  overit(
    "opakované načtení kontaktu nezapisuje",
    znovuKontakt.stav === "platny" && spoluprace.zapisu() === zapisuPoKontaktu,
  );

  const prvniOdkaz = await vytvoritIdentifikatorMista(
    mista.io,
    spoluprace.io,
    misto.id,
    zdroje([G3], [T1, T2, T3]),
  );
  const poPrvnim = await nacistSpolupraci(spoluprace.io);
  const odkazPoPrvnim =
    poPrvnim.stav === "platny" ? zaznam(poPrvnim.dokument, misto.id)?.odkazy[0] : undefined;
  overit(
    "identifikátor se vytvoří a opakovaně načte stejný",
    prvniOdkaz.stav === "vytvoren" &&
      prvniOdkaz.identifikator === T1 &&
      odkazPoPrvnim?.identifikator === T1 &&
      odkazPoPrvnim.stav === "platny" &&
      odkazPoPrvnim.generace === G1,
  );
  const zapisuPoOdkazu = spoluprace.zapisu();
  const cteniOdkazu = await nacistSpolupraci(spoluprace.io);
  const stejny =
    cteniOdkazu.stav === "platny" ? zaznam(cteniOdkazu.dokument, misto.id)?.odkazy[0]?.identifikator : null;
  overit("druhé načtení vrátí stejný identifikátor a nezapisuje", stejny === T1 && spoluprace.zapisu() === zapisuPoOdkazu);
  overit(
    "platný odkaz projde serverovým ověřením",
    cteniOdkazu.stav === "platny" &&
      overitIdentifikator(cteniOdkazu.dokument, T1, () => true).stav === "platny",
  );

  const zruseni = await zneplatnitUlozenyIdentifikator(spoluprace.io, T1, () => CAS_DALSI);
  const poZruseni = spoluprace.dokument();
  const zruseny = zaznam(poZruseni, misto.id)?.odkazy[0];
  const kontaktPoZruseni = zaznam(poZruseni, misto.id);
  overit(
    "zneplatnění ponechá odkaz neplatný, zapíše čas a kontakt zachová",
    zruseni.stav === "ulozeno" &&
      zruseny?.stav === "neplatny" &&
      zruseny.zruseno === CAS_DALSI &&
      kontaktPoZruseni?.telefon === TELEFON &&
      kontaktPoZruseni.poznamka === POZNAMKA &&
      kontaktPoZruseni.overeniKontaktu === DATUM,
  );
  const opakovaneZruseni = await zneplatnitUlozenyIdentifikator(spoluprace.io, T1, () => "2026-05-01T08:00:00.000Z");
  overit(
    "opakované zneplatnění odkaz znovu nezapne ani nepřepíše čas",
    opakovaneZruseni.stav === "ulozeno" &&
      opakovaneZruseni.bezeZmeny &&
      zaznam(spoluprace.dokument(), misto.id)?.odkazy[0]?.zruseno === CAS_DALSI,
  );
  const pokusOZapnuti = rozhodnoutSpolupraci(spoluprace.dokument(), {
    typ: "vytvoritOdkaz",
    mistoId: misto.id,
    generace: G1,
    identifikator: T1,
    cas: CAS_DALSI,
  });
  overit("příkaz neumí zneplatněný odkaz znovu zapnout", pokusOZapnuti.typ === "neplatne");

  const druhyOdkaz = await vytvoritIdentifikatorMista(
    mista.io,
    spoluprace.io,
    misto.id,
    zdroje([G3], [T2]),
  );
  const odkazy = zaznam(spoluprace.dokument(), misto.id)?.odkazy ?? [];
  overit(
    "nový odkaz je jiný identifikátor a starý zůstane neplatný",
    druhyOdkaz.stav === "vytvoren" &&
      druhyOdkaz.identifikator === T2 &&
      T2 !== T1 &&
      odkazy[0]?.stav === "neplatny" &&
      odkazy[1]?.identifikator === T2 &&
      odkazy[1]?.stav === "platny",
  );

  const predUpravou = JSON.stringify(spoluprace.dokument());
  const zapisuPredUpravou = spoluprace.zapisu();
  const ulozenaPredUpravou = mista.dokument()?.mista[0];
  if (!ulozenaPredUpravou) throw new Error("uložené místo chybí");
  const uprava = await provestNaKolePrikaz(
    mista.io,
    prikazNahraditMisto(misto.id, ulozenaPredUpravou, prejmenovane),
    klasifikace,
  );
  const kontaktPoPrejmenovani = zaznam(spoluprace.dokument(), misto.id);
  overit(
    "přejmenování změní název a ponechá id, kontakt i odkaz",
    uprava.stav === "ulozeno" &&
      mista.dokument()?.mista[0]?.nazev === prejmenovane.nazev &&
      mista.dokument()?.mista[0]?.id === misto.id &&
      JSON.stringify(spoluprace.dokument()) === predUpravou &&
      spoluprace.zapisu() === zapisuPredUpravou &&
      kontaktPoPrejmenovani?.telefon === TELEFON &&
      kontaktPoPrejmenovani.poznamka === POZNAMKA &&
      kontaktPoPrejmenovani.overeniKontaktu === DATUM &&
      kontaktPoPrejmenovani.generace === G1 &&
      kontaktPoPrejmenovani.odkazy.some((odkaz) => odkaz.identifikator === T2 && odkaz.stav === "platny"),
  );

  const predProvozem = JSON.stringify(spoluprace.dokument());
  const zapisuPredProvozem = spoluprace.zapisu();
  const ulozenaKProvozu = mista.dokument()?.mista[0];
  if (!ulozenaKProvozu) throw new Error("místo před změnou provozu chybí");
  const provozne = dokumentZ([
    {
      ...ulozenaKProvozu,
      bezny: {
        ...ulozenaKProvozu.bezny,
        tyden: {
          ...ulozenaKProvozu.bezny.tyden,
          sobota: { stav: "otevreno", intervaly: [{ od: "10:00", do: "16:00" }] },
        },
      },
    },
  ]).mista[0];
  if (!provozne) throw new Error("provozní údaj nelze sestavit");
  const provoz = await provestNaKolePrikaz(
    mista.io,
    prikazNahraditMisto(misto.id, ulozenaKProvozu, provozne),
    klasifikace,
  );
  const kontaktPoProvozu = zaznam(spoluprace.dokument(), misto.id);
  overit(
    "změna provozních údajů ponechá kontakt i odkaz",
    provoz.stav === "ulozeno" &&
      mista.dokument()?.mista[0]?.bezny.tyden.sobota.stav === "otevreno" &&
      JSON.stringify(spoluprace.dokument()) === predProvozem &&
      spoluprace.zapisu() === zapisuPredProvozem &&
      kontaktPoProvozu?.telefon === TELEFON &&
      kontaktPoProvozu.poznamka === POZNAMKA &&
      kontaktPoProvozu.overeniKontaktu === DATUM &&
      kontaktPoProvozu.odkazy.some((odkaz) => odkaz.identifikator === T2 && odkaz.stav === "platny"),
  );

  const ulozenaPoUprave = mista.dokument()?.mista[0];
  if (!ulozenaPoUprave) throw new Error("upravené místo chybí");
  const odstraneni = await odstranitMistoAZneplatnitOdkazy(
    mista.io,
    spoluprace.io,
    ulozenaPoUprave,
    { ted: () => CAS_DALSI },
  );
  const poSmazani = zaznam(spoluprace.dokument(), misto.id);
  overit(
    "odstranění smaže kontakt a zneplatní odkazy",
    odstraneni.stav === "ulozeno" &&
      !existuje(mista, misto.id) &&
      poSmazani?.telefon === null &&
      poSmazani.poznamka === null &&
      poSmazani.overeniKontaktu === null &&
      poSmazani.odkazy.length === 2 &&
      poSmazani.odkazy.every((odkaz) => odkaz.stav === "neplatny" && odkaz.zruseno !== null),
  );
  const dokumentPoSmazani = spoluprace.dokument();
  if (!dokumentPoSmazani || !mista) throw new Error("stav po smazání chybí");
  overit(
    "smazané místo ani jeho odkaz serverově neplatí",
    overitIdentifikator(dokumentPoSmazani, T1, () => false).stav === "neplatny" &&
      overitIdentifikator(dokumentPoSmazani, T2, () => false).stav === "neplatny",
  );

  const obnoveneMisto = dokumentZ([prejmenovane]);
  mista.nastav(obnoveneMisto);
  const poObnove = await nacistSpolupraci(spoluprace.io);
  overit(
    "obnova místa nezmění spolupráci a starý odkaz nezapne",
    existuje(mista, misto.id) &&
      poObnove.stav === "platny" &&
      JSON.stringify(poObnove.dokument) === JSON.stringify(dokumentPoSmazani) &&
      overitIdentifikator(poObnove.dokument, T2, (id) => id === misto.id).stav === "neplatny",
  );

  mista.nastav(null);
  const rozdeleny = pametSpoluprace();
  const rozdelenaMista = pametMist();
  const zalozenyZivot = await provestPrikazSpoluprace(
    rozdeleny.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  const vlozenyOdkaz = await provestPrikazSpoluprace(
    rozdeleny.io,
    { typ: "vytvoritOdkaz", mistoId: misto.id, generace: G1, identifikator: T1, cas: CAS },
    klasifikace,
  );
  rozdelenaMista.nastav(dokumentZ([misto]));
  const kontaktRozdeleny = await ulozitKontaktMista(
    rozdelenaMista.io,
    rozdeleny.io,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G3 },
  );
  rozdelenaMista.nastav(null);
  overit(
    "příprava částečného selhání má platný odkaz bez místa",
    zalozenyZivot.stav === "ulozeno" &&
      vlozenyOdkaz.stav === "ulozeno" &&
      kontaktRozdeleny.stav === "ulozeno" &&
      zaznam(rozdeleny.dokument(), misto.id)?.odkazy[0]?.stav === "platny" &&
      !existuje(rozdelenaMista, misto.id),
  );
  const znovuZalozeni = await zalozitMistoSNovymZivotem(
    rozdelenaMista.io,
    rozdeleny.io,
    misto,
    zdroje([G2], []),
  );
  const poNovemZivote = zaznam(rozdeleny.dokument(), misto.id);
  overit(
    "nové místo se stejným id nedostane starý odkaz, i když zneplatnění dřív selhalo",
    znovuZalozeni.stav === "ulozeno" &&
      existuje(rozdelenaMista, misto.id) &&
      poNovemZivote?.generace === G2 &&
      poNovemZivote.odkazy[0]?.stav === "neplatny" &&
      poNovemZivote.odkazy.every((odkaz) => odkaz.stav !== "platny") &&
      poNovemZivote.telefon === null &&
      poNovemZivote.poznamka === null &&
      poNovemZivote.overeniKontaktu === null &&
      overitIdentifikator(rozdeleny.dokument() as SpolupraceDokument, T1, () => true).stav === "neplatny",
  );
  const znovuStary = rozhodnoutSpolupraci(rozdeleny.dokument(), {
    typ: "vytvoritOdkaz",
    mistoId: misto.id,
    generace: G2,
    identifikator: T1,
    cas: CAS_DALSI,
  });
  overit("nové založení starý identifikátor nezapne", znovuStary.typ === "neplatne");

  const poZmene = pametSpoluprace();
  const poZmeneMista = pametMist();
  await provestPrikazSpoluprace(
    poZmene.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  await provestPrikazSpoluprace(
    poZmene.io,
    { typ: "vytvoritOdkaz", mistoId: misto.id, generace: G1, identifikator: T3, cas: CAS },
    klasifikace,
  );
  await provestPrikazSpoluprace(
    poZmene.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: POZNAMKA,
      overeniKontaktu: DATUM,
      cas: CAS,
    },
    klasifikace,
  );
  poZmeneMista.selhatPristi();
  const mistoSeNeulozilo = await zalozitMistoSNovymZivotem(
    poZmeneMista.io,
    poZmene.io,
    misto,
    zdroje([G2], []),
  );
  overit(
    "když se zastávka po novém životě neuloží, starý odkaz už neplatí",
    mistoSeNeulozilo.stav === "nedostupne" &&
      !existuje(poZmeneMista, misto.id) &&
      zaznam(poZmene.dokument(), misto.id)?.generace === G2 &&
      zaznam(poZmene.dokument(), misto.id)?.odkazy[0]?.stav === "neplatny" &&
      zaznam(poZmene.dokument(), misto.id)?.telefon === null &&
      zaznam(poZmene.dokument(), misto.id)?.poznamka === null &&
      zaznam(poZmene.dokument(), misto.id)?.overeniKontaktu === null &&
      overitIdentifikator(poZmene.dokument() as SpolupraceDokument, T3, () => true).stav === "neplatny",
  );

  const zachovane = pametSpoluprace();
  const zachovanaMista = pametMist();
  zachovanaMista.nastav(dokumentZ([misto]));
  await provestPrikazSpoluprace(
    zachovane.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  await ulozitKontaktMista(
    zachovanaMista.io,
    zachovane.io,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G3 },
  );
  zachovanaMista.selhatPristi();
  const neodstraneno = await odstranitMistoAZneplatnitOdkazy(zachovanaMista.io, zachovane.io, misto, {
    ted: () => CAS_DALSI,
  });
  const kontaktZustal = zaznam(zachovane.dokument(), misto.id);
  overit(
    "neúspěšné odstranění kontakt nesmaže",
    neodstraneno.stav !== "ulozeno" &&
      existuje(zachovanaMista, misto.id) &&
      kontaktZustal?.telefon === TELEFON &&
      kontaktZustal.poznamka === POZNAMKA &&
      kontaktZustal.overeniKontaktu === DATUM,
  );

  const vymaz = pametSpoluprace();
  const vymazMista = pametMist();
  vymazMista.nastav(dokumentZ([misto]));
  await provestPrikazSpoluprace(
    vymaz.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  await ulozitKontaktMista(
    vymazMista.io,
    vymaz.io,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G3 },
  );
  await vytvoritIdentifikatorMista(vymazMista.io, vymaz.io, misto.id, zdroje([G3], [T2]));
  vymaz.selhatNaZapisu(vymaz.zapisu() + 2);
  const nepotvrzenyVymaz = await odstranitMistoAZneplatnitOdkazy(vymazMista.io, vymaz.io, misto, {
    ted: () => CAS_DALSI,
  });
  const kontaktPoSelhaniVymazu = zaznam(vymaz.dokument(), misto.id);
  overit(
    "selhání výmazu kontaktu není tiché uložení",
    nepotvrzenyVymaz.stav === "nepotvrzeno" &&
      !existuje(vymazMista, misto.id) &&
      kontaktPoSelhaniVymazu?.telefon === TELEFON &&
      kontaktPoSelhaniVymazu.poznamka === POZNAMKA &&
      kontaktPoSelhaniVymazu.overeniKontaktu === DATUM &&
      kontaktPoSelhaniVymazu.odkazy.every((odkaz) => odkaz.stav === "neplatny"),
  );
  const opravaVymazu = await odstranitMistoAZneplatnitOdkazy(vymazMista.io, vymaz.io, misto, {
    ted: () => CAS_DALSI,
  });
  const poOpraveVymazu = zaznam(vymaz.dokument(), misto.id);
  overit(
    "opakované odstranění kontakt smaže a starý odkaz nezapne",
    opravaVymazu.stav === "ulozeno" &&
      poOpraveVymazu?.telefon === null &&
      poOpraveVymazu.poznamka === null &&
      poOpraveVymazu.overeniKontaktu === null &&
      poOpraveVymazu.odkazy.every((odkaz) => odkaz.stav === "neplatny") &&
      overitIdentifikator(vymaz.dokument() as SpolupraceDokument, T2, () => true).stav === "neplatny",
  );

  const soubehKontaktu = pametSpoluprace();
  await provestPrikazSpoluprace(
    soubehKontaktu.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  await provestPrikazSpoluprace(
    soubehKontaktu.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: POZNAMKA,
      overeniKontaktu: DATUM,
      cas: CAS,
    },
    klasifikace,
  );
  const dokumentNovehoZivota = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G2,
        telefon: "111222333",
        poznamka: "Nový život",
        overeniKontaktu: "2026-05-01",
        odkazy: [
          { identifikator: T1, generace: G1, stav: "neplatny", vytvoreno: CAS, zruseno: CAS_DALSI },
        ],
      },
    ],
  });
  if (!dokumentNovehoZivota.ok) throw new Error("souběh nelze sestavit");
  soubehKontaktu.podstrcit(dokumentNovehoZivota.dokument);
  const vymazSoubehu = await provestPrikazSpoluprace(
    soubehKontaktu.io,
    { typ: "vymazatKontakty", mistoId: misto.id, generace: G1, cas: CAS_DALSI },
    klasifikace,
  );
  const poSoubehu = zaznam(soubehKontaktu.dokument(), misto.id);
  overit(
    "opožděný výmaz starší generace nesmaže kontakt nového života",
    vymazSoubehu.stav === "ulozeno" &&
      vymazSoubehu.bezeZmeny &&
      poSoubehu?.generace === G2 &&
      poSoubehu.telefon === "111222333" &&
      poSoubehu.poznamka === "Nový život" &&
      poSoubehu.odkazy[0]?.stav === "neplatny",
  );
  const staryKontakt = await provestPrikazSpoluprace(
    soubehKontaktu.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: POZNAMKA,
      overeniKontaktu: DATUM,
      cas: CAS,
    },
    klasifikace,
  );
  overit(
    "opožděný kontakt starší generace se na nový život nezapíše",
    staryKontakt.stav === "neplatne" &&
      zaznam(soubehKontaktu.dokument(), misto.id)?.generace === G2 &&
      zaznam(soubehKontaktu.dokument(), misto.id)?.telefon === "111222333",
  );
  const opakovanyZivot = await provestPrikazSpoluprace(
    soubehKontaktu.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G2, predchozi: G1, cas: CAS_DALSI },
    klasifikace,
  );
  overit(
    "opakovaný zápis stejného života kontakt nesmaže",
    opakovanyZivot.stav === "ulozeno" &&
      opakovanyZivot.bezeZmeny &&
      zaznam(soubehKontaktu.dokument(), misto.id)?.telefon === "111222333" &&
      zaznam(soubehKontaktu.dokument(), misto.id)?.generace === G2,
  );

  const nesoulad = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G2,
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        odkazy: [
          { identifikator: T3, generace: G1, stav: "platny", vytvoreno: CAS, zruseno: null },
        ],
      },
    ],
  });
  overit(
    "platný odkaz starší generace serverově neplatí",
    nesoulad.ok && overitIdentifikator(nesoulad.dokument, T3, () => true).stav === "neplatny",
  );

  const selhaniSpoluprace = pametSpoluprace();
  const selhaniMist = pametMist();
  selhaniSpoluprace.hoditCteni(true);
  const bezZivota = await zalozitMistoSNovymZivotem(selhaniMist.io, selhaniSpoluprace.io, misto, zdroje([G1], []));
  overit(
    "chyba čtení spolupráce místo nezaloží a nic nepřepíše",
    bezZivota.stav === "nedostupne" && selhaniMist.zapisu() === 0 && selhaniSpoluprace.zapisu() === 0,
  );

  const ulozene = pametSpoluprace();
  await provestPrikazSpoluprace(
    ulozene.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  const predChybou = JSON.stringify(ulozene.dokument());
  const zapisuPredChybou = ulozene.zapisu();
  ulozene.hoditCteni(true);
  const cteniSelhalo = await provestPrikazSpoluprace(
    ulozene.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: null,
      overeniKontaktu: null,
      cas: CAS,
    },
    klasifikace,
  );
  ulozene.hoditCteni(false);
  overit(
    "chyba čtení nepřepíše uloženou spolupráci",
    cteniSelhalo.stav === "nedostupne" &&
      ulozene.zapisu() === zapisuPredChybou &&
      JSON.stringify(ulozene.dokument()) === predChybou,
  );

  ulozene.neplatneCteni(true);
  const neplatneCteni = await provestPrikazSpoluprace(
    ulozene.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G2, predchozi: G1, cas: CAS },
    klasifikace,
  );
  ulozene.neplatneCteni(false);
  overit(
    "neplatný dokument se nepřepisuje",
    neplatneCteni.stav === "neplatnyDokument" && JSON.stringify(ulozene.dokument()) === predChybou,
  );
  overit(
    "neznámá verze a neznámý údaj jsou neplatný dokument",
    !validovatSpolupraci({ verze: 2, zaznamy: [] }).ok &&
      !validovatSpolupraci({ verze: 1, zaznamy: [], tajemstvi: "fiktivni" }).ok,
  );
  const staryZaznam = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G1,
        telefon: TELEFON,
        poznamka: null,
        overeniKontaktu: null,
        odkazy: [],
      },
    ],
  });
  const sCasem = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G1,
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        kontaktyUlozeny: CAS,
        odkazy: [],
      },
    ],
  });
  const spatnyCas = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G1,
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        kontaktyUlozeny: "vcera",
        odkazy: [],
      },
    ],
  });
  overit(
    "starší záznam bez času kontaktu zůstane platný a neznámý čas se odmítne",
    staryZaznam.ok &&
      staryZaznam.dokument.zaznamy[0]?.kontaktyUlozeny === undefined &&
      sCasem.ok &&
      sCasem.dokument.zaznamy[0]?.kontaktyUlozeny === CAS &&
      !spatnyCas.ok,
  );
  const casKontaktu = pametSpoluprace();
  await provestPrikazSpoluprace(
    casKontaktu.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  await provestPrikazSpoluprace(
    casKontaktu.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: POZNAMKA,
      overeniKontaktu: DATUM,
      cas: CAS,
    },
    klasifikace,
  );
  const predBezeZmeny = JSON.stringify(casKontaktu.dokument());
  const bezeZmenyKontaktu = await provestPrikazSpoluprace(
    casKontaktu.io,
    {
      typ: "ulozitKontakt",
      mistoId: misto.id,
      generace: G1,
      telefon: TELEFON,
      poznamka: POZNAMKA,
      overeniKontaktu: DATUM,
      cas: CAS_DALSI,
    },
    klasifikace,
  );
  overit(
    "uložení beze změny čas kontaktu neposune",
    bezeZmenyKontaktu.stav === "ulozeno" &&
      bezeZmenyKontaktu.bezeZmeny &&
      JSON.stringify(casKontaktu.dokument()) === predBezeZmeny &&
      zaznam(casKontaktu.dokument(), misto.id)?.kontaktyUlozeny === CAS,
  );
  const vymazanyKontakt = await provestPrikazSpoluprace(
    casKontaktu.io,
    { typ: "vymazatKontakty", mistoId: misto.id, generace: G1, cas: CAS_DALSI },
    klasifikace,
  );
  const poVymazu = zaznam(casKontaktu.dokument(), misto.id);
  const druhyVymaz = await provestPrikazSpoluprace(
    casKontaktu.io,
    { typ: "vymazatKontakty", mistoId: misto.id, generace: G1, cas: "2026-04-03T08:00:00.000Z" },
    klasifikace,
  );
  overit(
    "úmyslné vymazání kontaktu zapíše čas a opakování ho neposune",
    vymazanyKontakt.stav === "ulozeno" &&
      !vymazanyKontakt.bezeZmeny &&
      poVymazu?.telefon === null &&
      poVymazu.poznamka === null &&
      poVymazu.kontaktyUlozeny === CAS_DALSI &&
      druhyVymaz.stav === "ulozeno" &&
      druhyVymaz.bezeZmeny &&
      zaznam(casKontaktu.dokument(), misto.id)?.kontaktyUlozeny === CAS_DALSI,
  );

  const soubeh = pametSpoluprace();
  const ciziZivot = validovatSpolupraci({
    verze: 1,
    zaznamy: [
      {
        mistoId: misto.id,
        generace: G2,
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        odkazy: [],
      },
    ],
  });
  if (!ciziZivot.ok) throw new Error("souběžný dokument není platný");
  soubeh.podstrcit(ciziZivot.dokument);
  const staryPrikaz = await provestPrikazSpoluprace(
    soubeh.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  overit(
    "starší souběžný zápis nevrátí dřívější generaci",
    staryPrikaz.stav === "ulozeno" &&
      staryPrikaz.bezeZmeny &&
      zaznam(soubeh.dokument(), misto.id)?.generace === G2,
  );
  const rozhodnutiZpatky = rozhodnoutSpolupraci(soubeh.dokument(), {
    typ: "novyZivot",
    mistoId: misto.id,
    generace: G1,
    predchozi: G3,
    cas: CAS,
  });
  overit(
    "rozhodnutí staršího života dokument nemění",
    rozhodnutiZpatky.typ === "hotovo" && zaznam(rozhodnutiZpatky.dokument, misto.id)?.generace === G2,
  );

  const preruseni = pametSpoluprace();
  preruseni.vyjimkaPoZapisu();
  const potvrzeno = await provestPrikazSpoluprace(
    preruseni.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  overit(
    "zápis, jehož odpověď se ztratí, se potvrdí dalším čtením",
    potvrzeno.stav === "ulozeno" && zaznam(preruseni.dokument(), misto.id)?.generace === G1,
  );
  const predSite = JSON.stringify(preruseni.dokument());
  preruseni.selhatPristi();
  const sitSelhala = await provestPrikazSpoluprace(
    preruseni.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G2, predchozi: G1, cas: CAS_DALSI },
    klasifikace,
  );
  overit(
    "selhání zápisu ponechá předchozí dokument",
    sitSelhala.stav === "nedostupne" && JSON.stringify(preruseni.dokument()) === predSite,
  );

  const bezMista = pametMist();
  const bezZapisu = pametSpoluprace();
  const kontaktBezMista = await ulozitKontaktMista(
    bezMista.io,
    bezZapisu.io,
    misto.id,
    { telefon: TELEFON, poznamka: null, overeniKontaktu: null },
    { generace: () => G1 },
  );
  overit(
    "kontakt bez existujícího místa se nezapíše",
    kontaktBezMista.stav === "neplatne" && bezZapisu.zapisu() === 0,
  );

  const verejne = mista.dokument() ? verejnyPohledNaKole(mista.dokument() as NaKoleDokument) : null;
  const textVerejny = JSON.stringify(verejne);
  const textMista = JSON.stringify(mista.dokument());
  const textHistorie = JSON.stringify(historie);
  const textSpoluprace = JSON.stringify(spoluprace.dokument());
  overit(
    "veřejný výřez, dokument míst a Učení neobsahují kontakt ani identifikátor",
    textVerejny !== undefined &&
      !textVerejny.includes(TELEFON) &&
      !textVerejny.includes(POZNAMKA) &&
      !textVerejny.includes(T1) &&
      !textVerejny.includes(T2) &&
      !textMista.includes(TELEFON) &&
      !textMista.includes(T1) &&
      !textHistorie.includes(TELEFON) &&
      !textHistorie.includes(POZNAMKA) &&
      !textHistorie.includes(T1) &&
      !textHistorie.includes(G1) &&
      !textSpoluprace.includes(TELEFON) &&
      !textSpoluprace.includes(POZNAMKA) &&
      textSpoluprace.includes(T1) &&
      textSpoluprace.includes(T2),
  );
  const mistoSTelefone = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [{ ...misto, telefon: TELEFON }],
  });
  const historieSTelefone = parsovatNaKoleHistorii({
    verze: 1,
    zaznamy: [{ cas: CAS, typ: "ulozeni", id: misto.id, misto: { ...misto, telefon: TELEFON } }],
  });
  const spolupraceJakoMisto = validovatNaKoleDokument(spoluprace.dokument());
  overit(
    "kontakt nejde vložit do místa, Učení ani zálohy zastávek",
    !mistoSTelefone.ok && historieSTelefone === null && !spolupraceJakoMisto.ok,
  );

  const koren = join(import.meta.dirname, "..");
  const blob = readFileSync(join(koren, "src/lib/na-kole/spoluprace/blob.ts"), "utf8");
  const sit = readFileSync(join(koren, "src/lib/na-kole/admin/mista-sit.ts"), "utf8");
  const slozka = textSlozky(join(koren, "src/lib/na-kole/spoluprace"));
  overit(
    "blob spolupráce je soukromý, v testovacím úložišti a mimo dokument míst",
    blob.includes('access: "private"') &&
      !blob.includes('access: "public"') &&
      blob.includes("vyzadovatTestovaciBeh") &&
      blob.includes("SPOLUPRACE_CESTA") &&
      !blob.includes("@vercel/blob") &&
      !blob.includes("console.") &&
      !slozka.includes("console.") &&
      !slozka.includes("brana/vzkaz") &&
      (SPOLUPRACE_CESTA as string) !== NA_KOLE_CESTA_DOKUMENTU &&
      (SPOLUPRACE_CESTA as string) !== NA_KOLE_CESTA_HISTORIE &&
      !(SPOLUPRACE_CESTA as string).startsWith(NA_KOLE_PREFIX_ZALOH) &&
      !tykaSeFacebookoveKarty({ pathname: SPOLUPRACE_CESTA }),
  );
  overit(
    "úprava místa spolupráci nevolá, založení a odstranění ano",
    teloFunkce(sit, "ulozitUpravuMista").includes("prikazNahraditMisto") &&
      !teloFunkce(sit, "ulozitUpravuMista").includes("Spoluprace") &&
      teloFunkce(sit, "ulozitNoveMisto").includes("zalozitMistoSNovymZivotem") &&
      teloFunkce(sit, "odstranitMisto").includes("odstranitMistoAZneplatnitOdkazy"),
  );
  const zakazane = ["src/lib/na-kole/historie", "src/lib/na-kole/zaloha", "src/components", "src/lib/brana/analytika"];
  const souhrnCesta = join(koren, "src/app/api/na-kole/pozornost/souhrn/route.ts");
  const souhrn = readFileSync(souhrnCesta, "utf8");
  const getSouhrnu = souhrn.slice(souhrn.indexOf("export async function GET"));
  overit(
    "Učení, zálohy, komponenty, API a analytika spolupráci neimportují",
    zakazane.every((adresar) => !textSlozky(join(koren, adresar)).includes("na-kole/spoluprace")) &&
      !textSlozky(join(koren, "src/app/api"), (cesta) => cesta === souhrnCesta).includes("na-kole/spoluprace") &&
      souhrn.includes('from "@/lib/na-kole/spoluprace/blob"') &&
      souhrn.includes("vytvoritBlobSpolupraceProSpravu()") &&
      !souhrn.includes("vytvoritBlobSpoluprace()") &&
      getSouhrnu.indexOf("jeNaKoleProdukcniBeh()") >= 0 &&
      getSouhrnu.indexOf("jeNaKoleProdukcniBeh()") < getSouhrnu.indexOf("nacistPodkladySouhrnu()") &&
      !getSouhrnu.includes("telefon") &&
      !getSouhrnu.includes("put("),
  );
  let nepovoleneVolani = 0;
  const neprihlaseny = await jenProSpravce(
    async () => false,
    async () => {
      nepovoleneVolani += 1;
      return "zapis";
    },
  );
  const chybaPrihlaseni = await jenProSpravce(
    async () => {
      throw new Error("auth");
    },
    async () => {
      nepovoleneVolani += 1;
      return "zapis";
    },
  );
  overit(
    "nepřihlášený správce nečte ani nezapisuje",
    jeOdmitnutyPristup(neprihlaseny) &&
      neprihlaseny.stav === "odmitnuto" &&
      neprihlaseny.hlaska === NA_KOLE_ADMIN_ODMITNUTI &&
      jeOdmitnutyPristup(chybaPrihlaseni) &&
      chybaPrihlaseni.stav === "odmitnuto" &&
      nepovoleneVolani === 0,
  );

  const zmizeni = pametSpoluprace();
  const zmizelaMista: NaKoleUlozisteIo = {
    async nacist() {
      const poradi = zmizeni.zapisu();
      if (poradi === 0) return { stav: "platny", dokument: dokumentZ([misto]), etag: "1" };
      return { stav: "neexistuje" };
    },
    async ulozit() {
      throw new Error("dokument míst se při kontaktu nesmí zapisovat");
    },
  };
  await provestPrikazSpoluprace(
    zmizeni.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  const kontaktPoZmizeni = await ulozitKontaktMista(
    zmizelaMista,
    zmizeni.io,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G2 },
  );
  overit(
    "již chybějící místo kontakt neuloží",
    kontaktPoZmizeni.stav !== "ulozeno" &&
      zmizeni.zapisu() === 1 &&
      zaznam(zmizeni.dokument(), misto.id)?.telefon === null &&
      zaznam(zmizeni.dokument(), misto.id)?.generace === G1,
  );

  const behKontaktu = pametSpoluprace();
  await provestPrikazSpoluprace(
    behKontaktu.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  const prubeh: string[] = [];
  let cteniMist = 0;
  const mistaPriZapisu: NaKoleUlozisteIo = {
    async nacist() {
      cteniMist += 1;
      if (cteniMist === 1) {
        prubeh.push("misto-je");
        return { stav: "platny", dokument: dokumentZ([misto]), etag: "1" };
      }
      prubeh.push("misto-chybi");
      return { stav: "neexistuje" };
    },
    async ulozit() {
      throw new Error("dokument míst se při kontaktu nesmí zapisovat");
    },
  };
  const spolupracePriZapisu: SpolupraceIo = {
    nacist: () => behKontaktu.io.nacist(),
    async ulozit(novy, etag) {
      const ulozeny = novy.zaznamy.find((polozka) => polozka.mistoId === misto.id);
      if (ulozeny?.telefon === TELEFON && ulozeny.poznamka === POZNAMKA && ulozeny.overeniKontaktu === DATUM) {
        prubeh.push("kontakt-zapsan");
      } else if (ulozeny?.telefon === null && ulozeny.poznamka === null && ulozeny.overeniKontaktu === null) {
        prubeh.push("kontakt-smazan");
      } else {
        prubeh.push("neocekavany-zapis");
      }
      return behKontaktu.io.ulozit(novy, etag);
    },
  };
  const kontaktPoZapisu = await ulozitKontaktMista(
    mistaPriZapisu,
    spolupracePriZapisu,
    misto.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => G2 },
  );
  const poZmizeni = zaznam(behKontaktu.dokument(), misto.id);
  overit(
    "místo zmizí až po zápisu kontaktu a úspěch se nepotvrdí",
    prubeh.join(",") === "misto-je,kontakt-zapsan,misto-chybi,kontakt-smazan" &&
      cteniMist === 2 &&
      kontaktPoZapisu.stav === "neplatne" &&
      kontaktPoZapisu.hlaska === SPOLUPRACE_HLASKY.mistoChybi &&
      poZmizeni?.telefon === null &&
      poZmizeni.poznamka === null &&
      poZmizeni.overeniKontaktu === null &&
      poZmizeni.generace === G1 &&
      behKontaktu.zapisu() === 3,
  );

  const ciziGenerace = pametMist();
  const ciziSpoluprace = pametSpoluprace();
  ciziGenerace.nastav(dokumentZ([misto]));
  await provestPrikazSpoluprace(
    ciziSpoluprace.io,
    { typ: "novyZivot", mistoId: misto.id, generace: G1, predchozi: null, cas: CAS },
    klasifikace,
  );
  const predCizi = JSON.stringify(ciziSpoluprace.dokument());
  const staraGenerace = await provestPrikazSpoluprace(
    ciziSpoluprace.io,
    { typ: "vytvoritOdkaz", mistoId: misto.id, generace: G2, identifikator: T1, cas: CAS },
    klasifikace,
  );
  overit(
    "identifikátor se nepřiřadí k neaktuální generaci",
    staraGenerace.stav === "neplatne" &&
      JSON.stringify(ciziSpoluprace.dokument()) === predCizi &&
      (zaznam(ciziSpoluprace.dokument(), misto.id)?.odkazy.length ?? 1) === 0,
  );
  const prvniPlatny = await vytvoritIdentifikatorMista(
    ciziGenerace.io,
    ciziSpoluprace.io,
    misto.id,
    zdroje([G3], [T1]),
  );
  const druhyPlatny = await vytvoritIdentifikatorMista(
    ciziGenerace.io,
    ciziSpoluprace.io,
    misto.id,
    zdroje([G3], [T2]),
  );
  const odkazyPoDruchem = zaznam(ciziSpoluprace.dokument(), misto.id);
  overit(
    "nový identifikátor zneplatní předchozí a ponechá generaci",
    prvniPlatny.stav === "vytvoren" &&
      druhyPlatny.stav === "vytvoren" &&
      druhyPlatny.identifikator === T2 &&
      odkazyPoDruchem?.generace === G1 &&
      odkazyPoDruchem.odkazy[0]?.identifikator === T1 &&
      odkazyPoDruchem.odkazy[0]?.stav === "neplatny" &&
      odkazyPoDruchem.odkazy[1]?.stav === "platny" &&
      !JSON.stringify(ciziGenerace.dokument()).includes(T1) &&
      !JSON.stringify(verejnyPohledNaKole(ciziGenerace.dokument() as NaKoleDokument)).includes(TELEFON),
  );

  const neplatnaSpoluprace = pametSpoluprace();
  const mistaProNeplatne = pametMist();
  mistaProNeplatne.nastav(dokumentZ([misto]));
  neplatnaSpoluprace.neplatneCteni(true);
  const kontaktDoNeplatneho = await ulozitKontaktMista(
    mistaProNeplatne.io,
    neplatnaSpoluprace.io,
    misto.id,
    { telefon: TELEFON, poznamka: null, overeniKontaktu: null },
    { generace: () => G1 },
  );
  neplatnaSpoluprace.neplatneCteni(false);
  neplatnaSpoluprace.hoditCteni(true);
  const kontaktBezSit = await ulozitKontaktMista(
    mistaProNeplatne.io,
    neplatnaSpoluprace.io,
    misto.id,
    { telefon: TELEFON, poznamka: null, overeniKontaktu: null },
    { generace: () => G1 },
  );
  overit(
    "neplatný ani nedostupný dokument spolupráce se nepřepisuje",
    kontaktDoNeplatneho.stav === "neplatnyDokument" &&
      kontaktBezSit.stav === "nedostupne" &&
      neplatnaSpoluprace.zapisu() === 0 &&
      neplatnaSpoluprace.dokument() === null,
  );
  const podkladyProdukce = podkladyZCteni("platny", ciziSpoluprace.dokument(), "nedostupne", [
    { id: misto.id, nazev: misto.nazev },
  ]);
  overit(
    "veřejné ověření při nedostupných místech nic nepotvrdí",
    podkladyProdukce.stav === "nedostupne",
  );

  const sitSpoluprace = readFileSync(join(koren, "src/lib/na-kole/spoluprace/sit.ts"), "utf8");
  const zacatekTestovaciho = blob.indexOf("export function vytvoritBlobSpoluprace()");
  const teloTestovaciho = blob.slice(
    zacatekTestovaciho,
    blob.indexOf("/** Správa podle společných voleb. */"),
  );
  overit(
    "administrace spolupráce vyžaduje přihlášení a testovací běh",
    sitSpoluprace.includes("jenProSpravce") && sitSpoluprace.includes("jeNaKoleTestovaciBeh"),
  );
  const podkladySpravy = teloFunkce(sitSpoluprace, "nacistPodkladyOdkazu");
  const ulozisteMist = readFileSync(join(koren, "src/lib/na-kole/uloziste/blob.ts"), "utf8");
  const verejneCteniMist = teloFunkce(ulozisteMist, "nacistDokumentMistProVerejneCteni");
  const cteniSpoluprace = blob.slice(
    blob.indexOf("async function nacistSpolupraciDleProstredi"),
    blob.indexOf("async function ulozitSpolupraciDleProstredi"),
  );
  const vyberUloziste = overitVyberSoukromehoUloziste();
  overit(
    "životní cyklus je oddělený od kontaktů, odkazů a záloh",
    blob.includes("vytvoritBlobSpolupraceProSpravu") &&
      teloTestovaciho.includes("nacistZTestovacihoUloziste") &&
      !teloTestovaciho.includes("volbySoukromehoUlozisteNaKole()") &&
      teloFunkce(sitSpoluprace, "ulozitKontaktProSpravu").includes("vytvoritBlobSpolupraceProSpravu") &&
      teloFunkce(sitSpoluprace, "vytvoritIdentifikatorProSpravu").includes("vytvoritBlobSpolupraceProSpravu") &&
      teloFunkce(sitSpoluprace, "zneplatnitIdentifikatorProSpravu").includes("vytvoritBlobSpolupraceProSpravu") &&
      podkladySpravy.includes("nacistSpolupraci(") &&
      podkladySpravy.includes("vytvoritBlobSpolupraceProSpravu()") &&
      podkladySpravy.includes("nacistDokumentMistProVerejneCteni()") &&
      !podkladySpravy.includes("vytvoritBlobSpoluprace()") &&
      !podkladySpravy.includes("nacistUlozenyNaKoleDokument") &&
      !podkladySpravy.includes("ulozit") &&
      !podkladySpravy.includes("put(") &&
      !podkladySpravy.includes("NA_KOLE_PROD_") &&
      !podkladySpravy.includes("volbySoukromehoUlozisteNaKole") &&
      cteniSpoluprace.includes("return { stav: \"nedostupne\" }") &&
      cteniSpoluprace.indexOf("volbySoukromehoUlozisteNaKole()") >= 0 &&
      cteniSpoluprace.indexOf("volbySoukromehoUlozisteNaKole()") < cteniSpoluprace.indexOf("head(") &&
      cteniSpoluprace.indexOf("head(") < cteniSpoluprace.indexOf("get(") &&
      !cteniSpoluprace.includes("put(") &&
      verejneCteniMist.includes("volbySoukromehoUlozisteNaKole") &&
      verejneCteniMist.includes("head(") &&
      verejneCteniMist.includes("get(") &&
      !verejneCteniMist.includes("put(") &&
      vyberUloziste &&
      !sitSpoluprace.includes("volbySoukromehoUlozisteNaKole") &&
      !sitSpoluprace.includes("BLOB_READ_WRITE_TOKEN") &&
      sit.includes("vytvoritBlobSpolupraceProSpravu") &&
      teloFunkce(sit, "ulozitUpravuMista").includes("ulozitNaKolePrikazProSpravu") &&
      teloFunkce(sit, "ulozitZmenuVyberu").includes("ulozitNaKolePrikazProSpravu") &&
      teloFunkce(sit, "ulozitNoveMisto").includes("vytvoritBlobSpolupraceProSpravu") &&
      teloFunkce(sit, "odstranitMisto").includes("vytvoritBlobSpolupraceProSpravu") &&
      readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8").includes(
        "vytvoritBlobSpolupraceProSpravu().nacist()",
      ) &&
      readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8").includes(
        "vytvoritBlobSpolupraceProSpravu().ulozit",
      ) &&
      !readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8").includes(
        "vytvoritBlobSpoluprace()",
      ) &&
      readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8").includes(
        'prostrediNaKole() !== "produkce"',
      ) &&
      !readFileSync(join(koren, "src/lib/na-kole/zaloha-spoluprace/sit.ts"), "utf8").includes(
        "BLOB_READ_WRITE_TOKEN",
      ),
  );

  console.log("Spolupráce NA KOLE: vše prošlo.");
}

hlavni().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Ověření spolupráce selhalo.");
  process.exitCode = 1;
});
