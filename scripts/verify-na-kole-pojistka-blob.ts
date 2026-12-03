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
  NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  PojistkaBlobChyba,
  duvodCteniZChyby,
  identitaTokenu,
  jeNaKoleTestovaciBeh,
  rozhodnoutKontroluUloziste,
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
