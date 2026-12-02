/**
 * Pojistka Blobu bez síťového volání a bez skutečných tokenů.
 * Spuštění: npx tsx scripts/verify-na-kole-pojistka-blob.ts
 */
import fs from "fs";
import path from "path";
import {
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  PojistkaBlobChyba,
  identitaTokenu,
  jeNaKoleTestovaciBeh,
  rozhodnoutKontroluUloziste,
  vykonatAzPoPojistce,
  vysledekCteniSeznamu,
} from "../src/lib/na-kole/pojistka-blob";

const VYCHOZI_ENV = process.env.VERCEL_ENV;
const VYCHOZI_VETEV = process.env.VERCEL_GIT_COMMIT_REF;

function nastavitBeh(prostredi: string | undefined, vetev: string | undefined) {
  if (prostredi === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = prostredi;
  if (vetev === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
  else process.env.VERCEL_GIT_COMMIT_REF = vetev;
}

function obnovitBeh() {
  nastavitBeh(VYCHOZI_ENV, VYCHOZI_VETEV);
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
  if (!jeNaKoleTestovaciBeh()) chyba("beh se nezapnul");
  hotovo("pojistka je zapnutá jen na preview této větve");

  const testovaci = token(NA_KOLE_TESTOVACI_ULOZISTE);
  let predane: { token?: string; oidcToken?: string } | undefined;
  vykonatAzPoPojistce(
    { token: testovaci, oidcToken: "oidc-nemá-jít-dál", access: "private" },
    (volby) => {
      predane = volby as { token?: string; oidcToken?: string };
    },
  );
  if (predane?.token !== testovaci || predane.oidcToken !== undefined) {
    chyba("testovací token nepustil čisté volby");
  }
  hotovo("testovací token projde a OIDC se zahodí");

  for (const [nazev, uloziste] of [
    ["galerie", "8l4CDeJsxUEt11AJ"],
    ["brána", "QTIHSBhMOXkQ9oKw"],
    ["správce", "MjJTCsYS7B9tujNN"],
  ] as const) {
    ocekavatZastaveni(`produkční token ${nazev}`, {
      token: token(uloziste),
      oidcToken: "oidc",
    });
    if (identitaTokenu(token(uloziste)) !== "produkce") {
      chyba(`identita produkce ${nazev}`);
    }
  }
  hotovo("tři produkční tokeny zastaví síť");

  ocekavatZastaveni("nerozpoznaný token", { token: "abc" });
  ocekavatZastaveni("cizí úložiště", { token: token("jineUloziste123") });
  ocekavatZastaveni("chybějící token", {});
  ocekavatZastaveni("prázdný token", { token: "   " });
  ocekavatZastaveni("podpis místo tokenu", {
    token: testovaci,
    presignedUrlPayload: { delegationToken: "x" },
  });
  hotovo("chybný, cizí, prázdný a podepsaný vstup zastaví síť");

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
  const neplatne = vysledekCteniSeznamu(null);
  const cteniJson = JSON.stringify({ prazdne, neco, neplatne });
  if (
    prazdne.stav !== "platny" ||
    prazdne.pocet !== 0 ||
    neco.stav !== "platny" ||
    neco.pocet < 1 ||
    neplatne.stav !== "neplatny" ||
    neplatne.pocet !== 0 ||
    cteniJson.includes("http") ||
    cteniJson.includes(testovaci)
  ) {
    chyba("čtecí výsledek pouští adresu nebo špatný počet");
  }
  hotovo("čtecí výsledek má jen platnost a počet");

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
    !diagnostika.includes("if (rozhodnuti.status !== 200)") ||
    diagnostika.includes("pathname") ||
    diagnostika.includes("downloadUrl") ||
    diagnostika.includes("console.")
  ) {
    chyba("diagnostika nečte přes pojistku nebo pouští soubory");
  }
  const vyskytu = diagnostika.split("cistJednimTokenem(").length - 1;
  if (vyskytu !== 4) chyba("diagnostika nečte každý token samostatně");
  hotovo("diagnostika čte tři tokeny přes pojistku a bez adres");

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
