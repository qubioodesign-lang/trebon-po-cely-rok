/**
 * Pojistka Blobu bez síťového volání a bez skutečných tokenů.
 * Spuštění: npx tsx scripts/verify-na-kole-pojistka-blob.ts
 */
import fs from "fs";
import path from "path";
import {
  BlobAccessError,
  BlobStoreNotFoundError,
  BlobStoreSuspendedError,
  BlobUnknownError,
} from "@vercel/blob";
import { put as ulozitSit } from "../src/lib/blob-sit";
import {
  NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
  NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
  NA_KOLE_PRODUKCNI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  PojistkaBlobChyba,
  duvodCteniZChyby,
  identitaTokenu,
  jeNaKoleTestovaciBeh,
  prostrediNaKole,
  rozhodnoutKontroluUloziste,
  volbySoukromehoUlozisteNaKole,
  volbyVerejnehoUlozisteFacebookNaKole,
  vykonatAzPoPojistce,
  vykonatFacebookovouKartu,
  vysledekCteniSeznamu,
} from "../src/lib/na-kole/pojistka-blob";

const VYCHOZI_ENV = process.env.VERCEL_ENV;
const VYCHOZI_VETEV = process.env.VERCEL_GIT_COMMIT_REF;
const VYCHOZI_OIDC = process.env.VERCEL_OIDC_TOKEN;
const VYCHOZI_FACEBOOK = process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
const KLIC_POZADAVKU = Symbol.for("@vercel/request-context");
const svet = globalThis as typeof globalThis & {
  [KLIC_POZADAVKU]?: { get?: () => unknown };
};
const VYCHOZI_KONTEXT = svet[KLIC_POZADAVKU];

function nastavitBeh(prostredi: string | undefined, vetev: string | undefined) {
  if (prostredi === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = prostredi;
  if (vetev === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
  else process.env.VERCEL_GIT_COMMIT_REF = vetev;
}

function nastavitOidc(hodnota: string | undefined) {
  if (hodnota === undefined) delete process.env.VERCEL_OIDC_TOKEN;
  else process.env.VERCEL_OIDC_TOKEN = hodnota;
}

function nastavitKontext(token: string | undefined) {
  if (token === undefined) {
    delete svet[KLIC_POZADAVKU];
    return;
  }
  svet[KLIC_POZADAVKU] = {
    get: () => ({ headers: { "x-vercel-oidc-token": token } }),
  };
}

function obnovitBeh() {
  nastavitBeh(VYCHOZI_ENV, VYCHOZI_VETEV);
  nastavitOidc(VYCHOZI_OIDC);
  if (VYCHOZI_FACEBOOK === undefined) delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
  else process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = VYCHOZI_FACEBOOK;
  delete process.env.NA_KOLE_PROD_STORE_ID;
  delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
  delete process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID;
  delete process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN;
  if (VYCHOZI_KONTEXT === undefined) delete svet[KLIC_POZADAVKU];
  else svet[KLIC_POZADAVKU] = VYCHOZI_KONTEXT;
}

function token(uloziste: string): string {
  return `vercel_blob_rw_${uloziste}_pouzeProTest`;
}

function chyba(nazev: string): never {
  throw new Error(nazev);
}

function ocekavatZastaveni(nazev: string, volby: unknown) {
  let sit = false;
  let padlo = false;
  try {
    vykonatAzPoPojistce(volby, () => {
      sit = true;
    });
  } catch (error) {
    padlo = error instanceof PojistkaBlobChyba;
  }
  if (!padlo || sit) chyba(nazev);
}

let ok = 0;
function hotovo(nazev: string) {
  ok += 1;
  console.log(`OK ${nazev}`);
}

try {
  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);
  nastavitOidc("oidc-pro-test");
  if (!jeNaKoleTestovaciBeh()) chyba("beh se nezapnul");
  hotovo("pojistka je zapnutá jen na preview této větve");

  const testovaci = token(NA_KOLE_TESTOVACI_ULOZISTE);
  const produkcniTokeny = [
    ["galerie", "8l4CDeJsxUEt11AJ"],
    ["brána", "QTIHSBhMOXkQ9oKw"],
    ["správce", "MjJTCsYS7B9tujNN"],
  ] as const;

  for (const [nazev, uloziste] of produkcniTokeny) {
    const produkcni = token(uloziste);
    let predane: { token?: string; oidcToken?: string; storeId?: string } | undefined;
    vykonatAzPoPojistce(
      {
        token: produkcni,
        oidcToken: "cizi-oidc",
        storeId: uloziste,
        access: "private",
      },
      (volby) => {
        predane = volby as { token?: string; oidcToken?: string; storeId?: string };
      },
    );
    const json = JSON.stringify(predane);
    if (
      predane?.token !== undefined ||
      predane?.oidcToken !== "oidc-pro-test" ||
      predane?.storeId !== NA_KOLE_TESTOVACI_ULOZISTE ||
      json.includes(produkcni) ||
      json.includes(uloziste) ||
      json.includes("cizi-oidc")
    ) {
      chyba(`produkční token ${nazev} prošel jako náhrada`);
    }
    if (identitaTokenu(produkcni) !== "produkce") {
      chyba(`identita produkce ${nazev}`);
    }
  }
  hotovo("produkční token ani cizí úložiště se k síti nedostanou");

  nastavitOidc(undefined);
  nastavitKontext("  oidc-z-pozadavku  ");
  const produkcni = token("8l4CDeJsxUEt11AJ");
  let zPozadavku: { token?: string; oidcToken?: string; storeId?: string } | undefined;
  vykonatAzPoPojistce(
    { token: produkcni, oidcToken: "cizi-oidc", storeId: "8l4CDeJsxUEt11AJ" },
    (volby) => {
      zPozadavku = volby as { token?: string; oidcToken?: string; storeId?: string };
    },
  );
  const jsonPozadavku = JSON.stringify(zPozadavku);
  if (
    zPozadavku?.token !== undefined ||
    zPozadavku?.oidcToken !== "oidc-z-pozadavku" ||
    zPozadavku?.storeId !== NA_KOLE_TESTOVACI_ULOZISTE ||
    jsonPozadavku.includes(produkcni) ||
    jsonPozadavku.includes("cizi-oidc")
  ) {
    chyba("OIDC z požadavku nepoužilo platformní token");
  }
  hotovo("OIDC z požadavku má přednost a produkční token zahodí");

  nastavitKontext(undefined);
  ocekavatZastaveni("chybějící OIDC se statickým tokenem", {
    token: testovaci,
    storeId: "8l4CDeJsxUEt11AJ",
  });
  ocekavatZastaveni("chybějící OIDC bez tokenu", {});
  ocekavatZastaveni("chybějící OIDC s cizím oidc", {
    oidcToken: "cizi-oidc",
    token: produkcni,
  });
  nastavitOidc("oidc-pro-test");
  nastavitKontext(undefined);
  ocekavatZastaveni("podpis místo OIDC", {
    presignedUrlPayload: { delegationToken: "x" },
  });
  hotovo("bez OIDC a s podpisem se síť nespustí");

  const teloTestu = rozhodnoutKontroluUloziste({
    testovaciBeh: true,
    prihlasen: true,
    galerie: testovaci,
    brana: token("QTIHSBhMOXkQ9oKw"),
    spravce: undefined,
  });
  const json = JSON.stringify(teloTestu);
  if (
    teloTestu.status !== 200 ||
    teloTestu.telo.tokeny?.BLOB_READ_WRITE_TOKEN !== "test" ||
    teloTestu.telo.tokeny?.BLOB_BRANA_ADMIN_READ_WRITE_TOKEN !== "produkce" ||
    teloTestu.telo.tokeny?.TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN !== "chybi" ||
    json.includes(testovaci) ||
    json.includes("QTIHSBhMOXkQ9oKw") ||
    json.includes("pouzeProTest")
  ) {
    chyba("diagnostika zveřejnila tajemství nebo špatnou identitu");
  }
  if (rozhodnoutKontroluUloziste({
    testovaciBeh: true,
    prihlasen: false,
    galerie: testovaci,
    brana: testovaci,
    spravce: testovaci,
  }).status !== 401) {
    chyba("nepřihlášený diagnostiku vidí");
  }
  if (rozhodnoutKontroluUloziste({
    testovaciBeh: false,
    prihlasen: true,
    galerie: testovaci,
    brana: testovaci,
    spravce: testovaci,
  }).status !== 404) {
    chyba("mimo testovací větev diagnostika odpovídá");
  }
  hotovo("diagnostika je chráněná a bez tajných hodnot");

  const prazdne = vysledekCteniSeznamu({ pocet: 0, dalsi: false });
  const neco = vysledekCteniSeznamu({ pocet: 1, dalsi: true });
  const neuplne = vysledekCteniSeznamu(null);
  const zamitnuto = duvodCteniZChyby(new BlobAccessError());
  const nenalezeno = duvodCteniZChyby(new BlobStoreNotFoundError());
  const pozastaveno = duvodCteniZChyby(new BlobStoreSuspendedError());
  const pojistka = duvodCteniZChyby(new PojistkaBlobChyba());
  const sitova = duvodCteniZChyby(new TypeError("fetch failed"));
  const httpChyba = Object.assign(new BlobUnknownError(), { status: 503 });
  const jine = duvodCteniZChyby(httpChyba);
  const tajna = new TypeError("vercel_blob_rw_tajnyToken_nesmi_ven");
  const cteniJson = JSON.stringify({
    prazdne,
    neco,
    neuplne,
    zamitnuto,
    nenalezeno,
    pozastaveno,
    pojistka,
    sitova,
    jine,
    tajna: duvodCteniZChyby(tajna),
  });
  if (prazdne.stav !== "platny" || prazdne.pocet !== 0) {
    chyba("prázdné čtení nemá počet nula");
  }
  if (neco.stav !== "platny" || neco.pocet < 1) {
    chyba("neprázdné čtení nemá kladný počet");
  }
  if (neuplne.stav !== "neplatny" || "pocet" in neuplne) {
    chyba("neúplná odpověď uvádí počet");
  }
  if (
    zamitnuto.stav !== "neplatny" ||
    zamitnuto.duvod !== "zamitnuto" ||
    nenalezeno.stav !== "neplatny" ||
    nenalezeno.duvod !== "nenalezeno" ||
    pozastaveno.stav !== "neplatny" ||
    pozastaveno.duvod !== "pozastaveno" ||
    pojistka.stav !== "neplatny" ||
    pojistka.duvod !== "pojistka" ||
    "pocet" in zamitnuto
  ) {
    chyba("známý důvod čtení nesedí");
  }
  if (
    sitova.stav !== "neplatny" ||
    sitova.duvod !== "jine" ||
    sitova.sit !== true ||
    sitova.typ !== "TypeError" ||
    jine.stav !== "neplatny" ||
    jine.duvod !== "jine" ||
    jine.http !== 503 ||
    jine.typ !== "BlobUnknownError" ||
    cteniJson.includes(testovaci) ||
    cteniJson.includes("tajnyToken") ||
    cteniJson.includes("Síťové volání")
  ) {
    chyba("čtecí výsledek pouští tajemství nebo špatný důvod");
  }
  hotovo("čtecí výsledek rozliší důvod a při chybě neuvádí počet");

  const cestaDiagnostiky = path.join(
    process.cwd(),
    "src",
    "app",
    "api",
    "na-kole",
    "kontrola-uloziste",
    "route.ts",
  );
  const diagnostika = fs.readFileSync(cestaDiagnostiky, "utf8");
  if (
    diagnostika.includes('from "@vercel/blob"') ||
    !diagnostika.includes('from "@/lib/blob-sit"') ||
    !diagnostika.includes("limit: 1") ||
    diagnostika.includes("token:") ||
    !diagnostika.includes("if (rozhodnuti.status !== 200)") ||
    diagnostika.includes("pathname") ||
    diagnostika.includes("downloadUrl") ||
    diagnostika.includes("console.")
  ) {
    chyba("diagnostika nečte přes pojistku nebo pouští soubory");
  }
  const vyskytu = diagnostika.split("cistPresPojistku(").length - 1;
  if (vyskytu !== 4) chyba("diagnostika nečte každý token samostatně");
  if (
    diagnostika.includes("zkouska") ||
    diagnostika.includes("provestZkouskuUloziste") ||
    fs.existsSync(path.join(process.cwd(), "src", "lib", "na-kole", "zkouska-uloziste.ts"))
  ) {
    chyba("zápisový test přes adresu zůstal");
  }
  hotovo("diagnostika čte tři tokeny přes pojistku a bez adres");

  const dokument = fs.readFileSync(
    path.join(process.cwd(), "docs", "na-kole-vyvojove-prostredi.md"),
    "utf8",
  );
  if (
    !dokument.includes("během ověřování bezpečnosti úložiště") ||
    !dokument.includes("Veřejnou část NA KOLE") ||
    !dokument.includes("na-kole-etapa-1") ||
    !dokument.includes("brana-na-kole-test") ||
    !dokument.includes("na-kole-prostredi-overeno") ||
    dokument.includes("vercel_blob")
  ) {
    chyba("dokument prostředí neříká rozsah zákazu veřejných stránek");
  }
  hotovo("dokument popisuje prostředí a dočasný zákaz veřejných stránek");

  nastavitBeh("production", "main");
  if (jeNaKoleTestovaciBeh()) chyba("produkce je omylem testovací běh");
  let produkcniPredani: { token?: string; oidcToken?: string } | undefined;
  const puvodni = { token: token("8l4CDeJsxUEt11AJ"), oidcToken: "oidc-produkce" };
  vykonatAzPoPojistce(puvodni, (volby) => {
    produkcniPredani = volby as { token?: string; oidcToken?: string };
  });
  if (produkcniPredani !== puvodni) chyba("produkce změnila volby");
  hotovo("produkční běh nechává volby beze změny");

  nastavitBeh("preview", "jina-vetev");
  let jinaPredani: unknown;
  vykonatAzPoPojistce(puvodni, (volby) => {
    jinaPredani = volby;
  });
  if (jinaPredani !== puvodni) chyba("jiná preview větev změnila volby");
  hotovo("jiná preview větev pojistku nespouští");

  const karta = "na-kole-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg";
  const volbyKarty = {
    access: "public" as const,
    contentType: "image/jpeg",
    allowOverwrite: false as const,
    storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
    token: token("8l4CDeJsxUEt11AJ"),
    oidcToken: "cizi-oidc",
  };
  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);
  nastavitOidc("oidc-pro-test");
  nastavitKontext(undefined);
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = `store_${NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE}`;
  let kartaPredana:
    | { token?: string; oidcToken?: string; storeId?: string; access?: string; allowOverwrite?: boolean }
    | undefined;
  vykonatFacebookovouKartu("put", karta, volbyKarty, (volby) => {
    kartaPredana = volby as typeof kartaPredana;
  });
  const kartaJson = JSON.stringify(kartaPredana);
  if (
    kartaPredana?.token !== undefined ||
    kartaPredana?.oidcToken !== "oidc-pro-test" ||
    kartaPredana?.storeId !== NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE ||
    kartaPredana?.access !== "public" ||
    kartaPredana?.allowOverwrite !== false ||
    kartaJson.includes("cizi-oidc") ||
    kartaJson.includes("8l4CDeJsxUEt11AJ")
  ) {
    chyba("povolený zápis facebookové karty neprošel čistě");
  }
  hotovo("povolený zápis facebookové karty");

  function odmitnoutKartu(
    nazev: string,
    cesta: string | undefined,
    volby: unknown,
    operace: "put" | "get" | "head" | "del" | "list" = "put",
  ) {
    let sit = false;
    let padlo = false;
    try {
      vykonatFacebookovouKartu(operace, cesta, volby, () => {
        sit = true;
      });
    } catch (error) {
      padlo = error instanceof PojistkaBlobChyba;
    }
    if (!padlo || sit) chyba(nazev);
  }

  odmitnoutKartu("odmítnutí nesprávného úložiště", karta, {
    ...volbyKarty,
    storeId: NA_KOLE_TESTOVACI_ULOZISTE,
  });
  odmitnoutKartu("odmítnutí kulturního úložiště", karta, {
    ...volbyKarty,
    storeId: "8l4CDeJsxUEt11AJ",
  });
  hotovo("odmítnutí nesprávného úložiště");

  for (const cesta of [
    "na-kole/dokument.json",
    "na-kole/historie.json",
    "na-kole/zalohy/01234567-89ab-cdef-0123-456789abcdef.json",
    "na-kole-facebook/nema-uuid.jpg",
    "brana-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg",
  ]) {
    odmitnoutKartu(`odmítnutí nesprávné cesty ${cesta}`, cesta, volbyKarty);
  }
  hotovo("odmítnutí nesprávné cesty");

  odmitnoutKartu("odmítnutí nesprávného typu", karta, {
    ...volbyKarty,
    contentType: "image/png",
  });
  hotovo("odmítnutí nesprávného typu");

  odmitnoutKartu("odmítnutí přepsání souboru", karta, {
    ...volbyKarty,
    allowOverwrite: true,
  });
  odmitnoutKartu("odmítnutí chybějícího zákazu přepsání", karta, {
    access: "public",
    contentType: "image/jpeg",
    storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
  });
  hotovo("odmítnutí přepsání souboru");

  nastavitOidc(undefined);
  nastavitKontext(undefined);
  odmitnoutKartu("odmítnutí chybějícího OIDC", karta, volbyKarty);
  hotovo("odmítnutí chybějícího OIDC");
  nastavitOidc("oidc-pro-test");

  for (const cesta of ["na-kole/dokument.json", "na-kole/historie.json", "na-kole/zalohy/a.json"]) {
    odmitnoutKartu(`soukromý dokument ${cesta}`, cesta, {
      ...volbyKarty,
      access: "private",
      contentType: "application/json",
    });
  }
  hotovo("nemožnost zápisu soukromých dokumentů do veřejného úložiště");

  delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
  odmitnoutKartu("odmítnutí chybějícího identifikátoru", karta, volbyKarty);
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = "8l4CDeJsxUEt11AJ";
  odmitnoutKartu("odmítnutí vyměněného identifikátoru", karta, volbyKarty);
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE;

  odmitnoutKartu(
    "odmítnutí výpisu celé složky",
    "na-kole-facebook/",
    { ...volbyKarty, prefix: "na-kole-facebook/" },
    "list",
  );
  let smazani = false;
  vykonatFacebookovouKartu(
    "del",
    `https://${NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE.toLowerCase()}.public.blob.vercel-storage.com/${karta}`,
    { access: "public", storeId: `store_${NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE}` },
    () => {
      smazani = true;
    },
  );
  if (!smazani) chyba("smazání přesné karty neprošlo");

  nastavitBeh("production", "main");
  odmitnoutKartu("mimo větev se karta nezapíše", karta, volbyKarty);
  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);

  let bezna:
    | { token?: string; storeId?: string }
    | undefined;
  vykonatAzPoPojistce(
    { token: token(NA_KOLE_TESTOVACI_ULOZISTE), access: "private", storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE },
    (volby) => {
      bezna = volby as typeof bezna;
    },
  );
  if (bezna?.token !== undefined || bezna?.storeId !== NA_KOLE_TESTOVACI_ULOZISTE) {
    chyba("běžné volání opustilo soukromé úložiště");
  }
  let sitKarty = false;
  try {
    ulozitSit("na-kole/dokument.json", "soukromy", {
      access: "private",
      contentType: "application/json",
      storeId: NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
      token: token("8l4CDeJsxUEt11AJ"),
    });
    sitKarty = true;
  } catch (error) {
    if (!(error instanceof PojistkaBlobChyba)) sitKarty = true;
  }
  if (sitKarty) chyba("síť propustila soukromý dokument do veřejného úložiště");
  hotovo("zachování původní izolace");

  const tokenSoukromy = token(NA_KOLE_PRODUKCNI_ULOZISTE);
  const tokenVerejny = token(NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE);
  const soukromyDokument = "na-kole/dokument.json";
  function nastavitProdukci() {
    nastavitBeh("production", "main");
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE;
    delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
    nastavitOidc(undefined);
  }
  function zastavit(nazev: string, akce: () => void) {
    let sit = false;
    let padlo = false;
    try {
      akce();
    } catch (error) {
      padlo = error instanceof PojistkaBlobChyba;
    }
    if (!padlo || sit) chyba(nazev);
  }
  nastavitProdukci();
  for (const operace of ["put", "get", "head", "del", "list"] as const) {
    let predane: { token?: string; storeId?: string; oidcToken?: string; access?: string } | undefined;
    const volby = {
      access: "private" as const,
      token: tokenSoukromy,
      storeId: NA_KOLE_PRODUKCNI_ULOZISTE,
      ...(operace === "list" ? { prefix: "na-kole/" } : {}),
    };
    vykonatAzPoPojistce(volby, (vysledek) => {
      predane = vysledek as typeof predane;
    });
    const text = JSON.stringify(predane);
    if (
      predane?.token !== tokenSoukromy ||
      predane?.storeId !== NA_KOLE_PRODUKCNI_ULOZISTE ||
      predane?.access !== "private" ||
      predane?.oidcToken !== undefined ||
      text.includes("8l4CDeJsxUEt11AJ") ||
      text.includes(NA_KOLE_TESTOVACI_ULOZISTE)
    ) {
      chyba(`produkční soukromá operace ${operace} nedrží své úložiště`);
    }
  }
  hotovo("produkční soukromé úložiště přijme jen vlastní token");

  zastavit("produkce bez konfigurace se zastaví", () => {
    delete process.env.NA_KOLE_PROD_STORE_ID;
    vykonatAzPoPojistce(
      { access: "private", token: tokenSoukromy, storeId: NA_KOLE_PRODUKCNI_ULOZISTE },
      () => {
        throw new Error("sit");
      },
    );
  });
  nastavitProdukci();
  zastavit("prohozený token se zastaví", () => {
    vykonatAzPoPojistce(
      { access: "private", token: tokenVerejny, storeId: NA_KOLE_PRODUKCNI_ULOZISTE },
      () => {
        throw new Error("sit");
      },
    );
  });
  zastavit("produkce odmítne testovací úložiště", () => {
    vykonatAzPoPojistce(
      { access: "private", token: token(NA_KOLE_TESTOVACI_ULOZISTE), storeId: NA_KOLE_TESTOVACI_ULOZISTE },
      () => {
        throw new Error("sit");
      },
    );
  });
  const kulturni = { token: token("8l4CDeJsxUEt11AJ"), storeId: "8l4CDeJsxUEt11AJ" };
  let kulturniPredani: unknown;
  vykonatAzPoPojistce(kulturni, (volby) => {
    kulturniPredani = volby;
  });
  if (kulturniPredani !== kulturni) chyba("produkce změnila kulturní volby");
  hotovo("produkce nechává kulturní úložiště beze změny");

  for (const operace of ["put", "get", "head", "del", "list"] as const) {
    let predane: { token?: string; storeId?: string; oidcToken?: string; access?: string } | undefined;
    const volby = {
      access: "public" as const,
      contentType: "image/jpeg",
      allowOverwrite: false as const,
      token: tokenVerejny,
      storeId: NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE,
      ...(operace === "list" ? { prefix: karta } : {}),
    };
    const cil = operace === "list" ? undefined : karta;
    vykonatFacebookovouKartu(operace, cil, volby, (vysledek) => {
      predane = vysledek as typeof predane;
    });
    const text = JSON.stringify(predane);
    if (
      predane?.token !== tokenVerejny ||
      predane?.storeId !== NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE ||
      predane?.oidcToken !== undefined ||
      text.includes(NA_KOLE_TESTOVACI_ULOZISTE) ||
      text.includes(NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE)
    ) {
      chyba(`produkční karta ${operace} nedrží veřejné úložiště`);
    }
  }
  hotovo("produkční facebook přijme jen vlastní JPEG kartu");
  zastavit("produkční facebook odmítne soukromý dokument", () => {
    vykonatFacebookovouKartu(
      "put",
      soukromyDokument,
      { access: "private", token: tokenVerejny, storeId: NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE, contentType: "application/json", allowOverwrite: false },
      () => {
        throw new Error("sit");
      },
    );
  });

  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);
  nastavitOidc("oidc-pro-test");
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE;
  zastavit("náhled odmítne produkční úložiště", () => {
    vykonatAzPoPojistce(
      { access: "private", token: tokenSoukromy, storeId: NA_KOLE_PRODUKCNI_ULOZISTE },
      () => {
        throw new Error("sit");
      },
    );
  });
  for (const beh of [
    ["preview", "jina-vetev"],
    [undefined, undefined],
  ] as const) {
    nastavitBeh(beh[0], beh[1]);
    const puvodniBeh = { token: token("8l4CDeJsxUEt11AJ"), storeId: "8l4CDeJsxUEt11AJ" };
    let predani: unknown;
    vykonatAzPoPojistce(puvodniBeh, (volby) => {
      predani = volby;
    });
    if (predani !== puvodniBeh) chyba("mimo produkci a testovací větev se kulturní volby změnily");
    zastavit("mimo povolený běh se produkční úložiště NA KOLE neotevře", () => {
      vykonatAzPoPojistce(
        { access: "private", token: tokenSoukromy, storeId: NA_KOLE_PRODUKCNI_ULOZISTE },
        () => {
          throw new Error("sit");
        },
      );
    });
  }
  hotovo("mimo Vercel a jiná preview větev produkční úložiště neotevře");

  function smazatVyberProstredi() {
    delete process.env.NA_KOLE_PROD_STORE_ID;
    delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    delete process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID;
    delete process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN;
    delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
    delete process.env.BLOB_READ_WRITE_TOKEN;
  }
  function nastavitVlastniProdukci() {
    nastavitBeh("production", "main");
    nastavitOidc(undefined);
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenSoukromy;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenVerejny;
    process.env.BLOB_READ_WRITE_TOKEN = token("8l4CDeJsxUEt11AJ");
  }
  nastavitVlastniProdukci();
  if (prostrediNaKole() !== "produkce" || jeNaKoleTestovaciBeh()) {
    chyba("produkce není oddělená od testovacího náhledu");
  }
  const soukromeVolby = volbySoukromehoUlozisteNaKole();
  const verejneVolby = volbyVerejnehoUlozisteFacebookNaKole();
  const textVyberu = JSON.stringify({ soukromeVolby, verejneVolby });
  if (
    soukromeVolby.access !== "private" ||
    soukromeVolby.token !== tokenSoukromy ||
    soukromeVolby.storeId !== NA_KOLE_PRODUKCNI_ULOZISTE ||
    verejneVolby.access !== "public" ||
    verejneVolby.token !== tokenVerejny ||
    verejneVolby.storeId !== NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE ||
    textVyberu.includes("8l4CDeJsxUEt11AJ") ||
    textVyberu.includes(NA_KOLE_TESTOVACI_ULOZISTE) ||
    textVyberu.includes(NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE) ||
    "oidcToken" in soukromeVolby ||
    "oidcToken" in verejneVolby
  ) {
    chyba("produkční výběr voleb nedrží vlastní úložiště");
  }
  let predaneSoukrome: { token?: string; storeId?: string; oidcToken?: string } | undefined;
  vykonatAzPoPojistce(soukromeVolby, (volby) => {
    predaneSoukrome = volby as typeof predaneSoukrome;
  });
  if (
    predaneSoukrome?.token !== tokenSoukromy ||
    predaneSoukrome?.storeId !== NA_KOLE_PRODUKCNI_ULOZISTE ||
    predaneSoukrome?.oidcToken !== undefined
  ) {
    chyba("pojistka změnila vybrané soukromé produkční volby");
  }
  hotovo("společný výběr v produkci drží dvě vlastní úložiště");

  zastavit("chybějící soukromá produkční hodnota se zastaví", () => {
    delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniProdukci();
  zastavit("kulturní token se do soukromého úložiště nedostane", () => {
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = token("8l4CDeJsxUEt11AJ");
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniProdukci();
  zastavit("prohozený facebookový token se do soukromého úložiště nedostane", () => {
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenVerejny;
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniProdukci();
  zastavit("kulturní identifikátor se za soukromé úložiště nepřijme", () => {
    process.env.NA_KOLE_PROD_STORE_ID = "8l4CDeJsxUEt11AJ";
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = token("8l4CDeJsxUEt11AJ");
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniProdukci();
  zastavit("chybějící veřejná produkční hodnota se zastaví", () => {
    delete process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID;
    volbyVerejnehoUlozisteFacebookNaKole();
  });
  nastavitVlastniProdukci();
  zastavit("prohozený soukromý token se do veřejného úložiště nedostane", () => {
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenSoukromy;
    volbyVerejnehoUlozisteFacebookNaKole();
  });
  hotovo("chybná produkční konfigurace voleb se zastaví před sítí");

  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);
  nastavitOidc("oidc-pro-test");
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE;
  process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenSoukromy;
  process.env.BLOB_READ_WRITE_TOKEN = token("8l4CDeJsxUEt11AJ");
  if (prostrediNaKole() !== "test" || !jeNaKoleTestovaciBeh()) {
    chyba("chráněný náhled není testovací běh");
  }
  const nahledSoukrome = volbySoukromehoUlozisteNaKole();
  const nahledVerejne = volbyVerejnehoUlozisteFacebookNaKole();
  const textNahledu = JSON.stringify({ nahledSoukrome, nahledVerejne });
  if (
    nahledSoukrome.access !== "private" ||
    "token" in nahledSoukrome ||
    nahledSoukrome.storeId !== undefined ||
    nahledVerejne.access !== "public" ||
    "token" in nahledVerejne ||
    nahledVerejne.storeId !== NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE ||
    textNahledu.includes(tokenSoukromy) ||
    textNahledu.includes("8l4CDeJsxUEt11AJ") ||
    textNahledu.includes(NA_KOLE_PRODUKCNI_ULOZISTE)
  ) {
    chyba("náhled vrátil token nebo produkční úložiště");
  }
  let poPojistce: { token?: string; storeId?: string; oidcToken?: string } | undefined;
  vykonatAzPoPojistce(nahledSoukrome, (volby) => {
    poPojistce = volby as typeof poPojistce;
  });
  if (
    poPojistce?.token !== undefined ||
    poPojistce?.storeId !== NA_KOLE_TESTOVACI_ULOZISTE ||
    poPojistce?.oidcToken !== "oidc-pro-test"
  ) {
    chyba("pojistka náhledu nedoplnila testovací úložiště");
  }
  hotovo("náhled vrací volby bez tokenu a pojistka doplní testovací úložiště");
  zastavit("náhled bez OIDC soukromé volby nevrátí", () => {
    nastavitOidc(undefined);
    volbySoukromehoUlozisteNaKole();
  });
  nastavitOidc("oidc-pro-test");
  zastavit("náhled s produkčním facebookovým id volby nevrátí", () => {
    process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE;
    volbyVerejnehoUlozisteFacebookNaKole();
  });

  for (const beh of [
    ["preview", "jina-vetev"],
    [undefined, undefined],
  ] as const) {
    nastavitBeh(beh[0], beh[1]);
    nastavitVlastniProdukci();
    nastavitBeh(beh[0], beh[1]);
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = tokenSoukromy;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenVerejny;
    if (prostrediNaKole() !== "ostatni") chyba("ostatní běh byl označen jako povolený");
    zastavit("ostatní běh soukromé volby nevrátí", () => {
      volbySoukromehoUlozisteNaKole();
    });
    zastavit("ostatní běh veřejné volby nevrátí", () => {
      volbyVerejnehoUlozisteFacebookNaKole();
    });
  }
  smazatVyberProstredi();
  hotovo("ostatní běh volby NA KOLE neotevře");

  for (const soubor of [
    "src/lib/na-kole/uloziste/blob.ts",
    "src/lib/na-kole/historie/blob.ts",
    "src/lib/na-kole/spoluprace/blob.ts",
    "src/lib/na-kole/analytika/blob.ts",
    "src/lib/na-kole/upozorneni/blob.ts",
    "src/lib/na-kole/vzkazy/sit.ts",
  ]) {
    const text = fs.readFileSync(soubor, "utf8");
    if (soubor === "src/lib/na-kole/uloziste/blob.ts") {
      const zapis = text.slice(
        text.indexOf("async function ulozitDoTestovacihoUloziste"),
        text.indexOf("export function vytvoritBlobUlozisteNaKole"),
      );
      const sprava = text.slice(
        text.indexOf("async function nacistZTestovacihoUloziste"),
        text.indexOf("async function ulozitDoTestovacihoUloziste"),
      );
      const verejne = text.slice(text.indexOf("export async function nacistDokumentMistProVerejneCteni"));
      const spravaZapisu = text.slice(
        text.indexOf("export function vytvoritBlobUlozisteNaKole"),
        text.indexOf("export async function nacistDokumentMistProVerejneCteni"),
      );
      if (
        !text.includes("jeNaKoleTestovaciBeh()") ||
        !text.includes("volbySoukromehoUlozisteNaKole") ||
        text.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
        text.includes("NA_KOLE_PROD_") ||
        text.includes("prostrediNaKole") ||
        text.includes("BLOB_READ_WRITE_TOKEN") ||
        zapis.indexOf("vyzadovatTestovaciBeh()") < 0 ||
        zapis.indexOf("put(") < 0 ||
        zapis.indexOf("vyzadovatTestovaciBeh()") > zapis.indexOf("put(") ||
        sprava.indexOf("vyzadovatTestovaciBeh()") < 0 ||
        spravaZapisu.indexOf("volbySoukromehoUlozisteNaKole()") < 0 ||
        spravaZapisu.indexOf("put(") < 0 ||
        spravaZapisu.indexOf("volbySoukromehoUlozisteNaKole()") > spravaZapisu.indexOf("put(") ||
        !spravaZapisu.includes("allowOverwrite: etag !== null") ||
        !spravaZapisu.includes("ifMatch: etag") ||
        verejne.includes("put(") ||
        !verejne.includes("head(") ||
        !verejne.includes("get(")
      ) {
        chyba(`${soubor} otevírá produkční zápis`);
      }
      continue;
    }
    if (
      soubor === "src/lib/na-kole/historie/blob.ts" ||
      soubor === "src/lib/na-kole/spoluprace/blob.ts" ||
      soubor === "src/lib/na-kole/upozorneni/blob.ts"
    ) {
      const rez = text.indexOf("/** Správa podle společných voleb. */");
      const starsi = text.slice(0, rez);
      const spravaZapisu = text.slice(rez);
      const testPut = starsi.indexOf("put(");
      const testBrana = starsi.indexOf("vyzadovatTestovaciBeh()");
      const spravaVolby = spravaZapisu.indexOf("volbySoukromehoUlozisteNaKole()");
      const spravaPut = spravaZapisu.indexOf("put(");
      if (
        rez < 0 ||
        !starsi.includes("jeNaKoleTestovaciBeh()") ||
        testBrana < 0 ||
        testPut < 0 ||
        testBrana > testPut ||
        starsi.includes("volbySoukromehoUlozisteNaKole()") ||
        starsi.includes("NA_KOLE_PROD_") ||
        starsi.includes("BLOB_READ_WRITE_TOKEN") ||
        spravaVolby < 0 ||
        spravaPut < 0 ||
        spravaVolby > spravaPut ||
        !spravaZapisu.includes("allowOverwrite: etag !== null") ||
        !spravaZapisu.includes("ifMatch: etag") ||
        !spravaZapisu.includes("BlobNotFoundError") ||
        spravaZapisu.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
        spravaZapisu.includes("NA_KOLE_PROD_") ||
        spravaZapisu.includes("prostrediNaKole") ||
        spravaZapisu.includes("BLOB_READ_WRITE_TOKEN") ||
        spravaZapisu.includes('access: "public"') ||
        spravaZapisu.includes("del(")
      ) {
        chyba(`${soubor} otevírá cizí zápis`);
      }
      continue;
    }
    if (soubor === "src/lib/na-kole/vzkazy/sit.ts") {
      const poradi = (cast: string, volani: string) => {
        const volby = cast.indexOf("volbyVzkazu()");
        const sit = cast.indexOf(volani);
        return volby >= 0 && sit > volby;
      };
      const cteni = text.slice(text.indexOf("async function nacistJeden"), text.indexOf("async function zalozit"));
      const zapis = text.slice(text.indexOf("async function zalozit"), text.indexOf("export async function ulozitPrijatyVzkaz"));
      const ulozeni = text.slice(
        text.indexOf("export async function ulozitPrijatyVzkaz"),
        text.indexOf("export async function nacistIdentifikovaneVzkazy"),
      );
      const seznam = text.slice(
        text.indexOf("export async function nacistIdentifikovaneVzkazy"),
        text.indexOf("export async function smazatIdentifikovanyVzkaz"),
      );
      const smazani = text.slice(text.indexOf("export async function smazatIdentifikovanyVzkaz"));
      if (
        !poradi(cteni, "get(") ||
        !poradi(zapis, "put(") ||
        !poradi(ulozeni, "dokoncitZapisVzkazu") ||
        !poradi(seznam, "list(") ||
        !poradi(smazani, "del(") ||
        !text.includes("return volbySoukromehoUlozisteNaKole()") ||
        !text.includes('access: "private"') ||
        !text.includes("allowOverwrite: false") ||
        text.includes("jeNaKoleTestovaciBeh()") ||
        text.includes("NA_KOLE_PROD_") ||
        text.includes("BLOB_READ_WRITE_TOKEN") ||
        text.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
        text.includes("prostrediNaKole") ||
        text.includes("data/brana-vzkazy")
      ) {
        chyba(`${soubor} nepoužívá soukromé úložiště NA KOLE`);
      }
      continue;
    }
    if (soubor === "src/lib/na-kole/analytika/blob.ts") {
      const pred = (cast: string, volani: string) => {
        const volby = cast.indexOf("volbyAnalytiky()");
        const sit = cast.indexOf(volani);
        return volby >= 0 && sit > volby;
      };
      const cteni = text.slice(text.indexOf("async function nacistMesic"), text.indexOf("async function ulozitMesic"));
      const zapis = text.slice(text.indexOf("async function ulozitMesic"), text.indexOf("export function vytvoritBlobAnalytiky"));
      const seznam = text.slice(text.indexOf("async function nacistNazvy"), text.indexOf("export async function pripravitZalohuAnalytiky"));
      if (
        !text.includes("jeNaKoleTestovaciBeh()") ||
        !text.includes("jeNaKoleProdukcniBeh()") ||
        !text.includes("return volbySoukromehoUlozisteNaKole()") ||
        !pred(cteni, "head(") ||
        !pred(cteni, "get(") ||
        !pred(zapis, "put(") ||
        !pred(seznam, "list(") ||
        !text.includes('access: "private"') ||
        !text.includes("allowOverwrite: etag !== null") ||
        !text.includes("ifMatch: etag") ||
        !text.includes("useCache: false") ||
        text.includes("NA_KOLE_PROD_") ||
        text.includes("BLOB_READ_WRITE_TOKEN") ||
        text.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
        text.includes("prostrediNaKole") ||
        text.includes("data/brana-analytika") ||
        text.includes('access: "public"') ||
        text.includes("del(") ||
        text.includes(", {}")
      ) {
        chyba(`${soubor} nepoužívá soukromé úložiště NA KOLE`);
      }
      continue;
    }
    if (
      !text.includes("jeNaKoleTestovaciBeh()") ||
      text.includes("NA_KOLE_PROD_") ||
      text.includes("volbySoukromehoUlozisteNaKole") ||
      text.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
      text.includes("prostrediNaKole")
    ) {
      chyba(`${soubor} otevírá produkční zápis`);
    }
  }
  const spravaMist = fs.readFileSync("src/lib/na-kole/admin/mista-sit.ts", "utf8");
  if (
    !spravaMist.includes("prostrediNaKole()") ||
    !spravaMist.includes("jeNaKoleTestovaciBeh()") ||
    !spravaMist.includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    !spravaMist.includes("vytvoritBlobSpolupraceProSpravu") ||
    !spravaMist.includes("zaznamenatNaKoleHistoriiProSpravu") ||
    !spravaMist.includes("ulozitNaKolePrikazProSpravu") ||
    !spravaMist.includes("nacistDokumentMistProSpravu") ||
    spravaMist.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
    spravaMist.includes("NA_KOLE_PROD_") ||
    spravaMist.includes("BLOB_READ_WRITE_TOKEN") ||
    spravaMist.includes("vytvoritBlobSpoluprace()") ||
    spravaMist.includes("vytvoritBlobUlozisteNaKole()") ||
    spravaMist.includes("nacistUlozenyNaKoleDokument")
  ) {
    chyba("správa míst otevírá uzavřenou cestu");
  }
  const vzkazySit = fs.readFileSync("src/lib/na-kole/vzkazy/sit.ts", "utf8");
  if (
    vzkazySit.includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    vzkazySit.includes("vytvoritBlobSpolupraceProSpravu") ||
    vzkazySit.includes("zaznamenatNaKoleHistoriiProSpravu") ||
    vzkazySit.includes("ulozitNaKolePrikazProSpravu") ||
    vzkazySit.includes("nacistDokumentMistProSpravu") ||
    vzkazySit.includes("volbyVerejnehoUlozisteFacebookNaKole")
  ) {
    chyba("src/lib/na-kole/vzkazy/sit.ts otevírá správu míst");
  }
  for (const uzavreny of ["src/lib/na-kole/verejny-zdroj.ts"]) {
    const telo = fs.readFileSync(uzavreny, "utf8");
    if (
      telo.includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
      telo.includes("vytvoritBlobSpolupraceProSpravu") ||
      telo.includes("zaznamenatNaKoleHistoriiProSpravu") ||
      telo.includes("ulozitNaKolePrikazProSpravu") ||
      telo.includes("nacistDokumentMistProSpravu") ||
      telo.includes("volbySoukromehoUlozisteNaKole") ||
      telo.includes("volbyVerejnehoUlozisteFacebookNaKole")
    ) {
      chyba(`${uzavreny} otevírá správu míst`);
    }
  }
  const volbyPredSiti = (text: string, od: string, kam: string, volani: string) => {
    const cast = text.slice(text.indexOf(od), text.indexOf(kam));
    const volby = cast.indexOf("volbySoukromychZaloh()");
    const sitni = cast.indexOf(volani);
    return volby >= 0 && sitni > volby;
  };
  for (const napojeny of [
    {
      cesta: "src/lib/na-kole/zaloha/sit.ts",
      cteni: ["nacistZalohu: async", "ulozitZalohu:"],
      zapis: ["ulozitZalohu: async", "seznamId:"],
      seznam: ["seznamId: async", "smazatZalohu:"],
      smazani: ["smazatZalohu: async", "async function sPrihlasenim"],
      potvrzeni: ["async function cistZalohuPodleSdk", "async function cistZalohuProPotvrzeniSmazani"],
    },
    {
      cesta: "src/lib/na-kole/zaloha-spoluprace/sit.ts",
      cteni: ["nacistZalohu: async", "ulozitZalohu:"],
      zapis: ["ulozitZalohu: async", "seznamId:"],
      seznam: ["seznamId: async", "smazatZalohu:"],
      smazani: ["smazatZalohu: async", "async function sPrihlasenim"],
      potvrzeni: ["async function cistZalohuProPotvrzeniSmazani", "function zdrojeSit"],
    },
  ]) {
    const telo = fs.readFileSync(napojeny.cesta, "utf8");
    if (
      !telo.includes("jeNaKoleTestovaciBeh()") ||
      !telo.includes('prostrediNaKole() !== "produkce"') ||
      !telo.includes("volbySoukromehoUlozisteNaKole()") ||
      !telo.includes('access: "private"') ||
      !telo.includes("allowOverwrite: false") ||
      telo.includes("allowOverwrite: true") ||
      telo.includes(", {}") ||
      telo.includes("BLOB_READ_WRITE_TOKEN") ||
      telo.includes("NA_KOLE_PROD_") ||
      telo.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
      telo.includes('access: "public"') ||
      !volbyPredSiti(telo, napojeny.cteni[0], napojeny.cteni[1], "get(") ||
      !volbyPredSiti(telo, napojeny.zapis[0], napojeny.zapis[1], "put(") ||
      !volbyPredSiti(telo, napojeny.seznam[0], napojeny.seznam[1], "list(") ||
      !volbyPredSiti(telo, napojeny.smazani[0], napojeny.smazani[1], "del(") ||
      !volbyPredSiti(telo, napojeny.potvrzeni[0], napojeny.potvrzeni[1], "get(")
    ) {
      chyba(`${napojeny.cesta} nepoužívá soukromé úložiště NA KOLE`);
    }
  }
  const sitSpoluprace = fs.readFileSync("src/lib/na-kole/spoluprace/sit.ts", "utf8");
  const teloSit = (nazev: string) => {
    const zacatek = sitSpoluprace.indexOf(`export async function ${nazev}`);
    const dalsi = sitSpoluprace.indexOf("\nexport ", zacatek + 10);
    return sitSpoluprace.slice(zacatek, dalsi === -1 ? undefined : dalsi);
  };
  const branaSit = sitSpoluprace.slice(
    sitSpoluprace.indexOf("async function vPovolenemBehu"),
    sitSpoluprace.indexOf("function ted"),
  );
  const podklady = teloSit("nacistPodkladyOdkazu");
  const spravaKontaktu = [
    "nacistSpolupraciProSpravu",
    "ulozitPripravenyKontaktProSpravu",
    "ulozitKontaktProSpravu",
    "vytvoritIdentifikatorProSpravu",
    "zneplatnitIdentifikatorProSpravu",
  ].map(teloSit);
  if (
    !sitSpoluprace.includes("jenProSpravce") ||
    !sitSpoluprace.includes("jeNaKoleTestovaciBeh()") ||
    !sitSpoluprace.includes("prostrediNaKole()") ||
    branaSit.indexOf("jenProSpravce(") < 0 ||
    branaSit.indexOf("jenProSpravce(") > branaSit.indexOf("prostrediNaKole()") ||
    sitSpoluprace.includes("volbySoukromehoUlozisteNaKole") ||
    sitSpoluprace.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
    sitSpoluprace.includes("NA_KOLE_PROD_") ||
    sitSpoluprace.includes("BLOB_READ_WRITE_TOKEN") ||
    sitSpoluprace.includes("zaznamenatNaKoleHistoriiProSpravu") ||
    sitSpoluprace.includes("ulozitNaKolePrikazProSpravu") ||
    sitSpoluprace.includes("nacistDokumentMistProSpravu") ||
    !podklady.includes("vytvoritBlobSpolupraceProSpravu()") ||
    !podklady.includes("nacistDokumentMistProVerejneCteni()") ||
    podklady.includes("vytvoritBlobSpoluprace()") ||
    podklady.includes("nacistUlozenyNaKoleDokument") ||
    podklady.includes("ulozit") ||
    podklady.includes("put(") ||
    podklady.includes("NA_KOLE_PROD_") ||
    podklady.includes("volbySoukromehoUlozisteNaKole") ||
    spravaKontaktu.some((telo) => !telo.includes("vPovolenemBehu")) ||
    spravaKontaktu.some((telo) => !telo.includes("vytvoritBlobSpolupraceProSpravu")) ||
    !teloSit("ulozitPripravenyKontaktProSpravu").includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    !teloSit("ulozitKontaktProSpravu").includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    !teloSit("vytvoritIdentifikatorProSpravu").includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    teloSit("zneplatnitIdentifikatorProSpravu").includes("vytvoritBlobUlozisteNaKoleProSpravu")
  ) {
    chyba("správa spolupráce otevírá uzavřenou cestu");
  }
  const blobUpozorneni = fs.readFileSync("src/lib/na-kole/upozorneni/blob.ts", "utf8");
  const sitUpozorneni = fs.readFileSync("src/lib/na-kole/upozorneni/sit.ts", "utf8");
  const souhrnUpozorneni = fs.readFileSync("src/lib/na-kole/upozorneni/souhrn.ts", "utf8");
  const rezUpozorneni = blobUpozorneni.indexOf("/** Správa podle společných voleb. */");
  const starsiUpozorneni = blobUpozorneni.slice(0, rezUpozorneni);
  const spravaUpozorneni = blobUpozorneni.slice(rezUpozorneni);
  const branaUpozorneni = sitUpozorneni.slice(
    sitUpozorneni.indexOf("async function vPovolenemBehu"),
    sitUpozorneni.indexOf("export async function nacistUpozorneniProSpravu"),
  );
  if (
    rezUpozorneni < 0 ||
    !starsiUpozorneni.includes("export function vytvoritBlobUpozorneni()") ||
    starsiUpozorneni.includes("volbySoukromehoUlozisteNaKole()") ||
    !spravaUpozorneni.includes("export function vytvoritBlobUpozorneniProSpravu(") ||
    spravaUpozorneni.indexOf("volbySoukromehoUlozisteNaKole()") < 0 ||
    spravaUpozorneni.indexOf("volbySoukromehoUlozisteNaKole()") >
      spravaUpozorneni.indexOf("put(") ||
    blobUpozorneni.includes("vytvoritBlobUlozisteNaKoleProSpravu") ||
    blobUpozorneni.includes("nacistDokumentMistProSpravu") ||
    !sitUpozorneni.includes("jenProSpravce") ||
    !sitUpozorneni.includes("jeNaKoleTestovaciBeh()") ||
    branaUpozorneni.indexOf("jenProSpravce(") < 0 ||
    branaUpozorneni.indexOf("jenProSpravce(") > branaUpozorneni.indexOf("prostrediNaKole()") ||
    !sitUpozorneni.includes("vytvoritBlobUpozorneniProSpravu()") ||
    sitUpozorneni.includes("vytvoritBlobUpozorneni()") ||
    sitUpozorneni.includes("vyhodnotitSouhrn") ||
    souhrnUpozorneni.includes("vytvoritBlobUpozorneniProSpravu") ||
    souhrnUpozorneni.includes("volbySoukromehoUlozisteNaKole") ||
    blobUpozorneni.includes("volbyVerejnehoUlozisteFacebookNaKole") ||
    blobUpozorneni.includes("NA_KOLE_PROD_") ||
    blobUpozorneni.includes("BLOB_READ_WRITE_TOKEN")
  ) {
    chyba("správa termínu otevírá uzavřenou cestu");
  }
  hotovo("volající dál odmítají zápis mimo testovací běh");

  const koren = path.join(process.cwd(), "src");
  const soubory: string[] = [];
  const projit = (adresar: string) => {
    for (const nazev of fs.readdirSync(adresar)) {
      const plna = path.join(adresar, nazev);
      if (fs.statSync(plna).isDirectory()) projit(plna);
      else if (nazev.endsWith(".ts") || nazev.endsWith(".tsx")) soubory.push(plna);
    }
  };
  projit(koren);
  const prime = soubory.filter((soubor) =>
    fs.readFileSync(soubor, "utf8").includes('from "@vercel/blob"'),
  );
  const povolene = path.join(koren, "lib", "blob-sit.ts");
  if (prime.length !== 1 || path.resolve(prime[0]) !== path.resolve(povolene)) {
    chyba(`přímý Blob import mimo pojistku: ${prime.join(", ")}`);
  }
  const sit = fs.readFileSync(povolene, "utf8");
  for (const funkce of ["put", "get", "head", "del", "list"]) {
    if (!sit.includes(`export function ${funkce}(`) || !sit.includes("vykonatAzPoPojistce")) {
      chyba(`síťová funkce ${funkce} nejde přes pojistku`);
    }
  }
  for (const soubor of [
    "src/lib/env-blob.ts",
    "src/lib/brana/admin/env-blob-brana-admin.ts",
    "src/lib/trebon-spravce-upozorneni-uloziste.ts",
  ]) {
    if (!fs.readFileSync(soubor, "utf8").includes("pojistka-blob")) {
      chyba(`${soubor} nevolá pojistku`);
    }
  }
  hotovo("všechny cesty ze src jdou přes jedinou síťovou pojistku");
} finally {
  obnovitBeh();
}

console.log(`Všechny kontroly prošly: ${ok}`);
