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
import {
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  PojistkaBlobChyba,
  duvodCteniZChyby,
  identitaTokenu,
  jeNaKoleTestovaciBeh,
  rozhodnoutKontroluUloziste,
  vykonatAzPoPojistce,
  vysledekCteniSeznamu,
} from "../src/lib/na-kole/pojistka-blob";
import {
  NA_KOLE_ZKOUSKA_CESTA,
  NA_KOLE_ZKOUSKA_OBSAH,
  provestZkouskuUloziste,
  vyhodnotitZkousku,
} from "../src/lib/na-kole/zkouska-uloziste";

const VYCHOZI_ENV = process.env.VERCEL_ENV;
const VYCHOZI_VETEV = process.env.VERCEL_GIT_COMMIT_REF;
const VYCHOZI_OIDC = process.env.VERCEL_OIDC_TOKEN;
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

async function spustit() {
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
    !diagnostika.includes('get("zkouska") === "zapis"') ||
    !diagnostika.includes("provestZkouskuUloziste") ||
    diagnostika.includes("downloadUrl")
  ) {
    chyba("zkouška zápisu není za stejným přihlášením");
  }
  hotovo("diagnostika čte tři tokeny přes pojistku a bez adres");

  const cestaZkousky = path.join(process.cwd(), "src", "lib", "na-kole", "zkouska-uloziste.ts");
  const zkouskaZdroj = fs.readFileSync(cestaZkousky, "utf8");
  if (
    zkouskaZdroj.includes('from "@vercel/blob"') ||
    !zkouskaZdroj.includes('from "@/lib/blob-sit"') ||
    !zkouskaZdroj.includes("NA_KOLE_ZKOUSKA_CESTA") ||
    !zkouskaZdroj.includes('access: "private"') ||
    !zkouskaZdroj.includes("addRandomSuffix: false") ||
    !zkouskaZdroj.includes("allowOverwrite: false") ||
    zkouskaZdroj.includes("downloadUrl") ||
    zkouskaZdroj.includes("token:") ||
    zkouskaZdroj.includes("console.")
  ) {
    chyba("zkouška obchází pojistku nebo pouští adresu");
  }
  hotovo("zkouška používá put, get, del a list jen přes pojistku");

  const pamet = new Map<string, string>();
  const uspesna = await vyhodnotitZkousku({
    seznam: async () => ({ pocet: pamet.size, dalsi: false }),
    zapis: async (cesta, obsah) => {
      pamet.set(cesta, obsah);
      return { cesta };
    },
    cist: async (cesta) => {
      const text = pamet.get(cesta);
      if (text === undefined) throw new Error("chybi");
      return text;
    },
    smazat: async (cesta) => {
      if (!pamet.delete(cesta)) throw new Error("chybi");
    },
  });
  if (
    uspesna.zapis !== "ok" ||
    uspesna.cteni !== "shoda" ||
    uspesna.smazani !== "ok" ||
    uspesna.prazdne !== "ano" ||
    pamet.size !== 0 ||
    uspesna.duvod
  ) {
    chyba("úspěšná zkouška nenechala úložiště prázdné");
  }
  hotovo("zkouška zapíše, ověří obsah, smaže jen svůj soubor a skončí prázdná");

  let zapisVolan = false;
  const obsazeno = await vyhodnotitZkousku({
    seznam: async () => ({ pocet: 1, dalsi: false }),
    zapis: async () => {
      zapisVolan = true;
      return { cesta: NA_KOLE_ZKOUSKA_CESTA };
    },
    cist: async () => NA_KOLE_ZKOUSKA_OBSAH,
    smazat: async () => undefined,
  });
  if (obsazeno.zapis !== "stop" || obsazeno.duvod !== "obsazeno" || zapisVolan) {
    chyba("obsazené úložiště zkouška přesto zapisuje");
  }
  hotovo("zkouška do neprázdného úložiště nezapíše");

  let smazaniVolano = false;
  const neshoda = await vyhodnotitZkousku({
    seznam: async () => ({ pocet: 0, dalsi: false }),
    zapis: async (cesta) => ({ cesta }),
    cist: async () => "jiny obsah",
    smazat: async () => {
      smazaniVolano = true;
    },
  });
  if (neshoda.zapis !== "ok" || neshoda.cteni !== "neshoda" || neshoda.duvod !== "neshoda" || smazaniVolano) {
    chyba("při neshodě obsahu zkouška maže");
  }
  hotovo("neshoda obsahu zkoušku zastaví před smazáním");

  nastavitBeh("preview", NA_KOLE_TESTOVACI_VETEV);
  nastavitOidc(undefined);
  nastavitKontext(undefined);
  const bezOidc = await provestZkouskuUloziste();
  if (
    bezOidc.zapis !== "stop" ||
    bezOidc.duvod !== "pojistka" ||
    bezOidc.cteni !== "neprovedeno" ||
    bezOidc.smazani !== "neprovedeno"
  ) {
    chyba("bez OIDC zkouška neskončila před sítí");
  }
  hotovo("bez OIDC zkouška síť nezavolá");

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
}

spustit().catch((chybaBeh) => {
  console.error(chybaBeh instanceof Error ? chybaBeh.message : "zkouška selhala");
  process.exit(1);
});
