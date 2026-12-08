/**
 * Ověření facebookové karty NA KOLE bez zápisu do úložiště.
 * Spuštění: npx tsx scripts/verify-na-kole-facebook.ts
 */
import { readFileSync } from "fs";
import { createRequire } from "module";
import { join } from "path";

const nodeRequire = createRequire(__filename);
const Module = nodeRequire("module") as {
  prototype: { require: (id: string) => unknown };
};
const puvodniRequire = Module.prototype.require;

type ZaznamVolby = {
  access?: string;
  token?: string;
  storeId?: string;
  oidcToken?: string;
  allowOverwrite?: boolean;
  addRandomSuffix?: boolean;
  contentType?: string;
  prefix?: string;
};

const zaznam = {
  put: [] as { cesta: string; volby: ZaznamVolby }[],
  del: [] as { url: string; volby: ZaznamVolby }[],
  list: [] as ZaznamVolby[],
};

const rezim: {
  url?: string;
  pathname?: string;
  vyjimka: boolean;
  blobs: { pathname: string; url: string }[];
  verejneSelze: boolean;
} = { vyjimka: false, blobs: [], verejneSelze: false };

function vynulovatSit() {
  zaznam.put.length = 0;
  zaznam.del.length = 0;
  zaznam.list.length = 0;
  delete rezim.url;
  delete rezim.pathname;
  rezim.vyjimka = false;
  rezim.blobs = [];
  rezim.verejneSelze = false;
}

Module.prototype.require = function (id: string) {
  if (id === "server-only") return {};
  if (id === "next/headers") {
    return {
      cookies: async () => ({
        get() {
          return undefined;
        },
      }),
      headers: async () => ({
        get() {
          return null;
        },
      }),
    };
  }
  if (id === "@vercel/blob") {
    return {
      BlobNotFoundError: class BlobNotFoundError extends Error {},
      BlobPreconditionFailedError: class BlobPreconditionFailedError extends Error {},
      put: async (cesta: string, _telo: unknown, volby: ZaznamVolby) => {
        zaznam.put.push({ cesta, volby });
        if (rezim.vyjimka) throw new Error("put-selhalo");
        const store = String(volby.storeId ?? "");
        return {
          pathname: rezim.pathname ?? cesta,
          url: rezim.url ?? `https://${store.toLowerCase()}.public.blob.vercel-storage.com/${cesta}`,
        };
      },
      del: async (url: string, volby: ZaznamVolby) => {
        zaznam.del.push({ url, volby });
      },
      list: async (volby: ZaznamVolby) => {
        zaznam.list.push(volby);
        return { blobs: rezim.blobs };
      },
      get: async () => {
        throw new Error("get-se-nevola");
      },
      head: async () => {
        throw new Error("head-se-nevola");
      },
    };
  }
  const normalizovane = id.replace(/\\/g, "/");
  if (normalizovane.toLowerCase().includes("lib/soubory")) {
    return {
      overitSouborVerejne: async () => {
        if (rezim.verejneSelze) throw new Error("neni verejne");
      },
    };
  }
  return puvodniRequire.apply(this, [id]);
};

const root = join(__dirname, "..");
let selhani = 0;

function overit(nazev: string, plati: boolean): void {
  if (!plati) {
    selhani += 1;
    console.error(`CHYBA  ${nazev}`);
    return;
  }
  console.log(`OK  ${nazev}`);
}

const puvodniToken = process.env.BLOB_READ_WRITE_TOKEN;
const puvodniStore = process.env.BLOB_STORE_ID;
process.env.BLOB_READ_WRITE_TOKEN = "test-bez-site";
delete process.env.BLOB_STORE_ID;

void (async () => {
  const {
    jeNaKoleFacebookFbk,
    NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD,
    najitNaKoleFacebookNahled,
    sestavitNaKoleFacebookOdkaz,
    ulozitNaKoleFacebookNahled,
  } = await import("../src/lib/na-kole/facebook-nahled");

  const id = "01234567-89ab-cdef-0123-456789abcdef";
  const odkaz = sestavitNaKoleFacebookOdkaz(id.toUpperCase());
  overit(
    "odkaz vede na dnešní NA KOLE",
    odkaz === `${NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD}?fbk=${id}` &&
      odkaz.startsWith("https://brana.trebonpocelyrok.cz/na-kole?fbk=") &&
      !odkaz.includes("www.trebonpocelyrok.cz") &&
      !odkaz.includes("/brana?") &&
      !odkaz.includes("/brana/"),
  );
  overit(
    "přijme jen úplné id karty",
    jeNaKoleFacebookFbk(id) && !jeNaKoleFacebookFbk("brana") && !jeNaKoleFacebookFbk(`${id}.jpg`),
  );

  async function odmitnout(
    nazev: string,
    soubor: File,
    konec: string,
  ): Promise<void> {
    try {
      await ulozitNaKoleFacebookNahled(soubor);
      overit(nazev, false);
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      overit(nazev, text.endsWith(konec) && text.includes("Odkaz nebyl vytvořen."));
    }
  }

  const prazdny = new File([new Uint8Array(8)], "prazdny.png", { type: "image/png" });
  const velky = new File([new Uint8Array(16)], "velky.jpg", { type: "image/jpeg" });
  Object.defineProperty(velky, "size", { value: 8 * 1024 * 1024 + 1 });

  await odmitnout("neúplný soubor odkaz nevytvoří", prazdny, "Odkaz nebyl vytvořen.");
  await odmitnout("soubor nad 8 MB odkaz nevytvoří", velky, "Odkaz nebyl vytvořen.");

  const logika = readFileSync(join(root, "src/lib/na-kole/facebook-nahled.ts"), "utf8");
  const stranka = readFileSync(join(root, "src/app/na-kole/(verejne)/page.tsx"), "utf8");
  const rozlozeni = readFileSync(join(root, "src/app/na-kole/layout.tsx"), "utf8");
  const plan = readFileSync(join(root, "docs/na-kole-realizacni-plan.md"), "utf8");
  const kulturni = readFileSync(join(root, "src/lib/brana/facebook-nahled.ts"), "utf8");
  const akce = readFileSync(join(root, "src/app/na-kole/admin/sprava/facebook/actions.ts"), "utf8");
  const odmítnutaAdresa = logika.slice(
    logika.indexOf("blob.pathname !== cesta"),
    logika.indexOf("await overitSouborVerejne"),
  );
  overit(
    "zdroj ukládá jen JPEG kartu přes schválené veřejné volby",
    logika.includes("volbyVerejnehoUlozisteFacebookNaKole()") &&
      logika.includes("jePresnaAdresaKarty") &&
      logika.includes('contentType: "image/jpeg"') &&
      logika.includes("allowOverwrite: false") &&
      logika.includes("addRandomSuffix: false") &&
      logika.includes("overitSouborVerejne") &&
      logika.includes("na-kole-facebook/") &&
      logika.includes("const KARTA_SIRKA = 1200") &&
      logika.includes("const KARTA_VYSKA = 630") &&
      logika.includes("const MAX_BAJTU = 8 * 1024 * 1024") &&
      !odmítnutaAdresa.includes("del(") &&
      !logika.includes("ziskatVolbyBlobAsync") &&
      !logika.includes("brana-facebook/") &&
      !logika.includes("ulozitBranaFacebookNahled") &&
      !logika.includes("na-kole/dokument.json") &&
      !logika.includes("na-kole/historie.json") &&
      !logika.includes("na-kole/zalohy"),
  );
  overit(
    "zdroj přihlášení správce je před vytvořením obrázku",
    akce.indexOf("jeAdminPrihlasen") < akce.indexOf("ulozitNaKoleFacebookNahled"),
  );
  overit(
    "fbk mění jen náhled a stránka zůstává Dnes",
    stranka.includes("najitNaKoleFacebookNahled") &&
      stranka.includes('pohled="dnes"') &&
      !stranka.includes("analytika") &&
      rozlozeni.includes("index: false"),
  );
  overit(
    "plán vyžaduje praktické ověření před veřejným spuštěním",
    plan.includes(
      "Praktické ověření zápisu, veřejné dostupnosti obrázku a celého facebookového mechanismu je povinnou součástí závěrečné integrace před veřejným spuštěním.",
    ),
  );
  overit(
    "zdroj kulturního Facebooku zůstává na vlastní cestě",
    kulturni.includes("brana-facebook/") &&
      kulturni.includes("ziskatVolbyBlobAsync") &&
      kulturni.includes("allowOverwrite: false") &&
      kulturni.includes("https://www.trebonpocelyrok.cz/brana") &&
      !kulturni.includes("volbyVerejnehoUlozisteFacebookNaKole") &&
      !kulturni.includes("F18ecwq6QfxVTXm5") &&
      !kulturni.includes("rCL560uhXrerQtte"),
  );

  const sharp = nodeRequire("sharp") as (vstup: {
    create: { width: number; height: number; channels: number; background: { r: number; g: number; b: number } };
  }) => { jpeg: () => { toBuffer: () => Promise<Buffer> } };
  const jpeg = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .jpeg()
    .toBuffer();
  const snimek = () => new File([new Uint8Array(jpeg)], "karta.jpg", { type: "image/jpeg" });
  const PRODUKCE = "F18ecwq6QfxVTXm5";
  const NAHLED = "rCL560uhXrerQtte";
  const KULTURNI = "8l4CDeJsxUEt11AJ";
  const tokenUloziste = (id: string) => `vercel_blob_rw_${id}_pouzeProTest`;
  const puvodniProstredi = new Map<string, string | undefined>();
  const klice = [
    "VERCEL_ENV",
    "VERCEL_GIT_COMMIT_REF",
    "VERCEL_OIDC_TOKEN",
    "NA_KOLE_FACEBOOK_PROD_STORE_ID",
    "NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN",
    "NA_KOLE_FACEBOOK_TEST_STORE_ID",
    "BLOB_READ_WRITE_TOKEN",
    "BLOB_STORE_ID",
  ] as const;
  for (const klic of klice) puvodniProstredi.set(klic, process.env[klic]);
  const smazatProstredi = () => {
    for (const klic of klice) delete process.env[klic];
  };
  const produkcniBeh = () => {
    smazatProstredi();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = PRODUKCE;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenUloziste(PRODUKCE);
    process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NAHLED;
    process.env.BLOB_READ_WRITE_TOKEN = tokenUloziste(KULTURNI);
    process.env.BLOB_STORE_ID = KULTURNI;
  };
  const cestaZPutu = () => zaznam.put[0]?.cesta ?? "";
  const idZCesty = (cesta: string) => cesta.slice("na-kole-facebook/".length, -".jpg".length);

  try {
    produkcniBeh();
    vynulovatSit();
    const ulozeno = await ulozitNaKoleFacebookNahled(snimek());
    const cesta = cestaZPutu();
    const id = idZCesty(cesta);
    const volby = zaznam.put[0]?.volby;
    overit(
      "produkční karta zůstane ve svém úložišti a nesmaže se",
      zaznam.put.length === 1 &&
        zaznam.del.length === 0 &&
        /^na-kole-facebook\/[0-9a-f-]{36}\.jpg$/.test(cesta) &&
        volby?.storeId === PRODUKCE &&
        volby.token === tokenUloziste(PRODUKCE) &&
        volby.access === "public" &&
        volby.allowOverwrite === false &&
        volby.addRandomSuffix === false &&
        volby.contentType === "image/jpeg" &&
        volby.oidcToken === undefined &&
        !JSON.stringify(volby).includes(KULTURNI) &&
        !JSON.stringify(volby).includes(NAHLED) &&
        ulozeno.id === id &&
        ulozeno.odkaz === `${NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD}?fbk=${id}` &&
        ulozeno.nahledUrl === `https://${PRODUKCE.toLowerCase()}.public.blob.vercel-storage.com/${cesta}`,
    );

    const host = `${PRODUKCE.toLowerCase()}.public.blob.vercel-storage.com`;
    const ciziAdresy = [
      `https://evil.example/${host}/${cesta}`,
      `https://${host}.evil.example/${cesta}`,
      `http://${host}/${cesta}`,
      `https://user@${host}/${cesta}`,
      `https://${host}/${cesta}?x=1`,
      `https://${host}/na-kole-facebook/00000000-0000-4000-8000-000000000001.jpg`,
      `https://${NAHLED.toLowerCase()}.public.blob.vercel-storage.com/${cesta}`,
    ];
    for (const url of ciziAdresy) {
      vynulovatSit();
      produkcniBeh();
      rezim.url = url;
      let selhalo = false;
      try {
        await ulozitNaKoleFacebookNahled(snimek());
      } catch (error) {
        selhalo = error instanceof Error && error.message.endsWith("Odkaz nebyl vytvořen.");
      }
      overit(
        `cizí adresa se nemaže: ${url.slice(0, 48)}`,
        selhalo && zaznam.put.length === 1 && zaznam.del.length === 0,
      );
    }

    vynulovatSit();
    produkcniBeh();
    rezim.verejneSelze = true;
    let overeniSelhalo = false;
    try {
      await ulozitNaKoleFacebookNahled(snimek());
    } catch (error) {
      overeniSelhalo = error instanceof Error && error.message === "Obrázek zatím není veřejně dostupný. Odkaz nebyl vytvořen.";
    }
    const vlastni = cestaZPutu();
    overit(
      "neúspěšné veřejné ověření uklidí jen novou vlastní kartu",
      overeniSelhalo &&
        zaznam.put.length === 1 &&
        zaznam.del.length === 1 &&
        zaznam.del[0]?.url === `https://${host}/${vlastni}` &&
        zaznam.del[0]?.volby.storeId === PRODUKCE &&
        zaznam.del[0]?.volby.token === tokenUloziste(PRODUKCE) &&
        !JSON.stringify(zaznam.del[0]?.volby).includes(NAHLED),
    );

    vynulovatSit();
    produkcniBeh();
    rezim.vyjimka = true;
    let putSelhal = false;
    try {
      await ulozitNaKoleFacebookNahled(snimek());
    } catch {
      putSelhal = true;
    }
    overit("selhání put mazání nezavolá", putSelhal && zaznam.put.length === 1 && zaznam.del.length === 0);

    const hledane = "01234567-89ab-cdef-0123-456789abcdef";
    vynulovatSit();
    produkcniBeh();
    rezim.blobs = [];
    const prazdne = await najitNaKoleFacebookNahled(hledane);
    overit(
      "prázdné hledání nezapisuje ani nemaže",
      prazdne === null && zaznam.put.length === 0 && zaznam.del.length === 0 && zaznam.list.length === 1,
    );
    vynulovatSit();
    produkcniBeh();
    const cestaHledani = `na-kole-facebook/${hledane}.jpg`;
    rezim.blobs = [
      { pathname: cestaHledani, url: `https://${host}/${cestaHledani}` },
      { pathname: cestaHledani, url: `https://${host}/${cestaHledani}` },
    ];
    const nejednoznacne = await najitNaKoleFacebookNahled(hledane);
    overit(
      "nejednoznačné hledání nezapisuje ani nemaže",
      nejednoznacne === null && zaznam.put.length === 0 && zaznam.del.length === 0 && zaznam.list.length === 1,
    );

    smazatProstredi();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = PRODUKCE;
    vynulovatSit();
    let bezTokenu = false;
    try {
      await ulozitNaKoleFacebookNahled(snimek());
    } catch (error) {
      bezTokenu = error instanceof Error && error.message === "Obrázek nelze uložit. Odkaz nebyl vytvořen.";
    }
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenUloziste(KULTURNI);
    let kulturniToken = false;
    try {
      await ulozitNaKoleFacebookNahled(snimek());
    } catch (error) {
      kulturniToken = error instanceof Error && error.message === "Obrázek nelze uložit. Odkaz nebyl vytvořen.";
    }
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenUloziste("MsIyrK94snfpwwMl");
    let soukromyToken = false;
    try {
      await ulozitNaKoleFacebookNahled(snimek());
    } catch (error) {
      soukromyToken = error instanceof Error && error.message === "Obrázek nelze uložit. Odkaz nebyl vytvořen.";
    }
    overit(
      "chybějící, kulturní a soukromý token kartu nezapíšou",
      bezTokenu && kulturniToken && soukromyToken && zaznam.put.length === 0 && zaznam.del.length === 0,
    );

    smazatProstredi();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = "na-kole-etapa-1";
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = NAHLED;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenUloziste(PRODUKCE);
    process.env.BLOB_READ_WRITE_TOKEN = tokenUloziste(KULTURNI);
    vynulovatSit();
    const nahled = await ulozitNaKoleFacebookNahled(snimek());
    const nahledCesta = cestaZPutu();
    overit(
      "náhledová karta zůstane v testovacím veřejném úložišti",
      zaznam.del.length === 0 &&
        zaznam.put[0]?.volby.storeId === NAHLED &&
        zaznam.put[0]?.volby.token === undefined &&
        zaznam.put[0]?.volby.access === "public" &&
        zaznam.put[0]?.volby.allowOverwrite === false &&
        !JSON.stringify(zaznam.put[0]?.volby).includes(PRODUKCE) &&
        !JSON.stringify(zaznam.put[0]?.volby).includes(KULTURNI) &&
        nahled.nahledUrl === `https://${NAHLED.toLowerCase()}.public.blob.vercel-storage.com/${nahledCesta}`,
    );

    const { nahratNaKoleFacebookNahledAkce } = await import(
      "../src/app/na-kole/admin/sprava/facebook/actions"
    );
    produkcniBeh();
    vynulovatSit();
    const neprihlaseny = await nahratNaKoleFacebookNahledAkce(snimek());
    overit(
      "nepřihlášený správce obrázek nevytvoří",
      neprihlaseny.uspech === false &&
        neprihlaseny.chyba === "Nejste přihlášeni." &&
        zaznam.put.length === 0 &&
        zaznam.del.length === 0,
    );

    const { ulozitBranaFacebookNahled } = await import("../src/lib/brana/facebook-nahled");
    smazatProstredi();
    process.env.VERCEL_ENV = "production";
    process.env.BLOB_READ_WRITE_TOKEN = tokenUloziste(KULTURNI);
    process.env.BLOB_STORE_ID = KULTURNI;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = PRODUKCE;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = tokenUloziste(PRODUKCE);
    vynulovatSit();
    const kulturniUlozeni = await ulozitBranaFacebookNahled(snimek());
    overit(
      "kulturní Facebook zapisuje dál do vlastní cesty a vlastního úložiště",
      zaznam.del.length === 0 &&
        zaznam.put.length === 1 &&
        zaznam.put[0]?.cesta.startsWith("brana-facebook/") &&
        zaznam.put[0]?.cesta.endsWith(".jpg") &&
        zaznam.put[0]?.volby.storeId === KULTURNI &&
        zaznam.put[0]?.volby.token === tokenUloziste(KULTURNI) &&
        zaznam.put[0]?.volby.allowOverwrite === false &&
        zaznam.put[0]?.volby.contentType === "image/jpeg" &&
        !JSON.stringify(zaznam.put[0]?.volby).includes(PRODUKCE) &&
        !JSON.stringify(zaznam.put[0]?.volby).includes(NAHLED) &&
        kulturniUlozeni.odkaz.startsWith("https://www.trebonpocelyrok.cz/brana"),
    );
  } finally {
    for (const [klic, hodnota] of puvodniProstredi) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
  }

  if (puvodniToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = puvodniToken;
  if (puvodniStore === undefined) delete process.env.BLOB_STORE_ID;
  else process.env.BLOB_STORE_ID = puvodniStore;

  if (selhani > 0) {
    console.error(`Ověření Facebooku selhalo: ${selhani}`);
    process.exit(1);
  }
  console.log("Všechna ověření Facebooku prošla.");
})();
