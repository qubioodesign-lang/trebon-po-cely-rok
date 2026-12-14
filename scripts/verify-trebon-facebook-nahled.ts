/**
 * Ověření vlastní facebookové karty Třeboně bez zápisu do úložiště.
 * Spuštění: npx tsx scripts/verify-trebon-facebook-nahled.ts
 */
import { execSync } from "child_process";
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
  put: [] as { cesta: string; telo: Buffer; volby: ZaznamVolby }[],
  del: [] as string[],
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
      put: async (cesta: string, telo: Buffer, volby: ZaznamVolby) => {
        zaznam.put.push({ cesta, telo: Buffer.from(telo), volby });
        if (rezim.vyjimka) throw new Error("put-selhalo");
        return {
          pathname: rezim.pathname ?? cesta,
          url:
            rezim.url ??
            `https://trebonfbtest01.public.blob.vercel-storage.com/${cesta}`,
        };
      },
      del: async (url: string) => {
        zaznam.del.push(url);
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
    const skutecny = puvodniRequire.apply(this, [id]) as Record<string, unknown>;
    return {
      ...skutecny,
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

const puvodniProstredi = new Map<string, string | undefined>();
const klice = [
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_GIT_COMMIT_REF",
  "VERCEL_OIDC_TOKEN",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
] as const;

for (const klic of klice) puvodniProstredi.set(klic, process.env[klic]);
for (const klic of klice) delete process.env[klic];

function obnovitProstredi(): void {
  for (const [klic, hodnota] of puvodniProstredi) {
    if (hodnota === undefined) delete process.env[klic];
    else process.env[klic] = hodnota;
  }
}
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_trebonfbtest01_pouzeProTest";
process.env.BLOB_STORE_ID = "trebonfbtest01";

type SharpObrazek = {
  removeAlpha: () => SharpObrazek;
  raw: () => SharpObrazek;
  png: () => SharpObrazek;
  jpeg: () => SharpObrazek;
  webp: () => SharpObrazek;
  metadata: () => Promise<{
    width?: number;
    height?: number;
    format?: string;
    chromaSubsampling?: string;
  }>;
  toBuffer: (
    volby?: { resolveWithObject: true },
  ) => Promise<
    | Buffer
    | { data: Buffer; info: { width: number; height: number; channels: number } }
  >;
};

const sharp = nodeRequire("sharp") as (vstup: unknown, volby?: unknown) => SharpObrazek;

function jeKrem(bod: number[]): boolean {
  return (
    Math.abs(bod[0] - 0xfa) <= 4 &&
    Math.abs(bod[1] - 0xf8) <= 4 &&
    Math.abs(bod[2] - 0xf5) <= 4
  );
}

function jeBlizko(bod: number[], barva: number[]): boolean {
  return bod.every((slozka, index) => Math.abs(slozka - barva[index]) <= 18);
}

async function surovy(buffer: Buffer) {
  const vysledek = await sharp(buffer).removeAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
  return vysledek as {
    data: Buffer;
    info: { width: number; height: number; channels: number };
  };
}

function bodNa(
  data: Buffer,
  sirka: number,
  kanaly: number,
  x: number,
  y: number,
): number[] {
  const i = (y * sirka + x) * kanaly;
  return [data[i], data[i + 1], data[i + 2]];
}

async function obrazek(
  sirka: number,
  vyska: number,
  malba: (x: number, y: number) => [number, number, number],
  format: "png" | "jpeg",
): Promise<Buffer> {
  const data = Buffer.alloc(sirka * vyska * 3);
  for (let y = 0; y < vyska; y += 1) {
    for (let x = 0; x < sirka; x += 1) {
      const barva = malba(x, y);
      const i = (y * sirka + x) * 3;
      data[i] = barva[0];
      data[i + 1] = barva[1];
      data[i + 2] = barva[2];
    }
  }
  const zdroj = sharp(data, { raw: { width: sirka, height: vyska, channels: 3 } });
  const telo = format === "png" ? await zdroj.png().toBuffer() : await zdroj.jpeg().toBuffer();
  return telo as Buffer;
}

void (async () => {
  const {
    cestaTrebonFacebookNahledu,
    jeTrebonFacebookVlastni,
    najitTrebonFacebookNahled,
    sestavitMetadataVlastnihoFacebookNahledu,
    sestavitTrebonFacebookOdkaz,
    slozitTrebonFacebookKartu,
    TREBON_FACEBOOK_NAHLED_PREFIX,
    TREBON_FACEBOOK_ODKAZ_ZAKLAD,
    TREBON_FACEBOOK_PARAM,
    ulozitTrebonFacebookNahled,
  } = await import("../src/lib/trebon-facebook-nahled");
  const { sestavitOdkazFacebookKarty } = await import("../src/lib/facebook-karta");

  const id = "01234567-89ab-cdef-0123-456789abcdef";
  const odkaz = sestavitTrebonFacebookOdkaz(id.toUpperCase());
  const adresa = new URL(odkaz);
  overit(
    "odkaz vede na veřejnou galerii vlastním parametrem",
    odkaz === `${TREBON_FACEBOOK_ODKAZ_ZAKLAD}/?${TREBON_FACEBOOK_PARAM}=${id}` &&
      adresa.origin + adresa.pathname === "https://www.trebonpocelyrok.cz/" &&
      adresa.searchParams.get(TREBON_FACEBOOK_PARAM) === id &&
      adresa.searchParams.get("fbk") === null &&
      adresa.searchParams.get("s") === null &&
      adresa.searchParams.get("v") === null &&
      adresa.searchParams.get("polozka") === null &&
      adresa.searchParams.get("z") === null &&
      adresa.searchParams.get("nahled") === null &&
      !odkaz.includes("/brana") &&
      !odkaz.includes("na-kole"),
  );
  overit(
    "přijme jen úplné id karty",
    jeTrebonFacebookVlastni(id) &&
      !jeTrebonFacebookVlastni("brana") &&
      !jeTrebonFacebookVlastni(`${id}.jpg`),
  );

  const cervena: [number, number, number] = [220, 20, 20];
  const zelena: [number, number, number] = [20, 180, 40];
  const siroky = await obrazek(
    600,
    300,
    (x) => (x < 300 ? cervena : zelena),
    "png",
  );
  const sirokaKarta = await slozitTrebonFacebookKartu(siroky);
  const sirokaMeta = await sharp(sirokaKarta).metadata();
  const sirokyRaw = await surovy(sirokaKarta);
  const levy = bodNa(sirokyRaw.data, sirokyRaw.info.width, sirokyRaw.info.channels, 200, 315);
  const pravy = bodNa(sirokyRaw.data, sirokyRaw.info.width, sirokyRaw.info.channels, 1000, 315);
  const horniRoh = bodNa(sirokyRaw.data, sirokyRaw.info.width, sirokyRaw.info.channels, 0, 0);
  overit(
    "široký snímek zůstane celý, bez ořezu a deformace",
    sirokaMeta.width === 1200 &&
      sirokaMeta.height === 630 &&
      sirokaMeta.format === "jpeg" &&
      sirokaMeta.chromaSubsampling === "4:4:4" &&
      jeKrem(horniRoh) &&
      jeBlizko(levy, cervena) &&
      jeBlizko(pravy, zelena),
  );

  const vysoky = await obrazek(
    200,
    400,
    (_x, y) => (y < 200 ? cervena : zelena),
    "jpeg",
  );
  const vysokaKarta = await slozitTrebonFacebookKartu(vysoky);
  const vysokyRaw = await surovy(vysokaKarta);
  const nahore = bodNa(vysokyRaw.data, vysokyRaw.info.width, vysokyRaw.info.channels, 600, 40);
  const dole = bodNa(vysokyRaw.data, vysokyRaw.info.width, vysokyRaw.info.channels, 600, 590);
  const levyRoh = bodNa(vysokyRaw.data, vysokyRaw.info.width, vysokyRaw.info.channels, 0, 315);
  overit(
    "vysoký snímek zůstane celý na krémovém plátně",
    jeKrem(levyRoh) && jeBlizko(nahore, cervena) && jeBlizko(dole, zelena),
  );

  const presny = await obrazek(1200, 630, () => cervena, "jpeg");
  const presnaKarta = await slozitTrebonFacebookKartu(presny);
  const presnyRaw = await surovy(presnaKarta);
  const presnyRoh = bodNa(presnyRaw.data, presnyRaw.info.width, presnyRaw.info.channels, 0, 0);
  overit(
    "snímek 1200×630 vyplní kartu bez přidaného ořezu",
    presnyRaw.info.width === 1200 &&
      presnyRaw.info.height === 630 &&
      jeBlizko(presnyRoh, cervena) &&
      !jeKrem(presnyRoh),
  );

  async function odmitnout(nazev: string, soubor: File): Promise<void> {
    vynulovatSit();
    try {
      await ulozitTrebonFacebookNahled(soubor);
      overit(nazev, false);
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      overit(
        nazev,
        text.endsWith("Odkaz nebyl vytvořen.") &&
          zaznam.put.length === 0 &&
          zaznam.del.length === 0,
      );
    }
  }

  const prazdny = new File([new Uint8Array(8)], "prazdny.png", { type: "image/png" });
  const velky = new File([new Uint8Array(16)], "velky.jpg", { type: "image/jpeg" });
  Object.defineProperty(velky, "size", { value: 8 * 1024 * 1024 + 1 });
  const webpTelo = (await sharp({
    create: { width: 8, height: 8, channels: 3, background: cervena },
  })
    .webp()
    .toBuffer()) as Buffer;
  const webp = new File([new Uint8Array(webpTelo)], "web.webp", { type: "image/webp" });
  const pngJakoJpeg = new File([new Uint8Array(siroky)], "spatne.jpg", {
    type: "image/jpeg",
  });

  await odmitnout("neúplný soubor odkaz nevytvoří", prazdny);
  await odmitnout("soubor nad 8 MB odkaz nevytvoří", velky);
  await odmitnout("webp odkaz nevytvoří", webp);
  await odmitnout("nesedící typ odkaz nevytvoří", pngJakoJpeg);

  const logika = readFileSync(join(root, "src/lib/trebon-facebook-nahled.ts"), "utf8");
  const kulturni = readFileSync(join(root, "src/lib/brana/facebook-nahled.ts"), "utf8");
  const naKole = readFileSync(join(root, "src/lib/na-kole/facebook-nahled.ts"), "utf8");
  const karta = readFileSync(join(root, "src/lib/facebook-karta.ts"), "utf8");
  const skladani = readFileSync(join(root, "src/lib/facebook-karta-obrazek.ts"), "utf8");
  const dilna = readFileSync(join(root, "src/components/admin/dilna/AdminDilna.tsx"), "utf8");
  const stranka = readFileSync(join(root, "src/app/page.tsx"), "utf8");
  const akce = readFileSync(join(root, "src/app/admin/actions.ts"), "utf8");
  const panel = readFileSync(join(root, "src/components/AdminPanel.tsx"), "utf8");
  const metadata = readFileSync(join(root, "src/lib/og-metadata.ts"), "utf8");
  const zdroj = readFileSync(join(root, "src/lib/zdroj-navstev.ts"), "utf8");
  const novaAkce = akce.slice(akce.indexOf("function nahratTrebonFacebookNahledAkce"));
  const telaStranky = stranka.slice(stranka.indexOf("export default async function HlavniStranka"));

  overit(
    "uložení je nový soubor bez mazání a bez cizí předpony",
    logika.includes('TREBON_FACEBOOK_NAHLED_PREFIX = "trebon-facebook/"') &&
      logika.includes("allowOverwrite: false") &&
      logika.includes("addRandomSuffix: false") &&
      logika.includes('contentType: "image/jpeg"') &&
      logika.includes("quality: 90") &&
      logika.includes('chromaSubsampling: "4:4:4"') &&
      logika.includes('fit: "inside"') &&
      logika.includes("withoutEnlargement: false") &&
      !logika.includes("del(") &&
      !logika.includes("brana-facebook/") &&
      !logika.includes("na-kole-facebook/") &&
      !logika.includes("@/lib/brana/") &&
      !logika.includes("@/lib/na-kole/") &&
      !logika.includes("smazat"),
  );
  overit(
    "přihlášení je před vytvořením obrázku",
    novaAkce.indexOf("jeAdminPrihlasen") >= 0 &&
      novaAkce.indexOf("jeAdminPrihlasen") < novaAkce.indexOf("ulozitTrebonFacebookNahled"),
  );
  overit(
    "galerie dál začíná jen podle položky",
    telaStranky.includes("searchParams: Promise<{ polozka?: string }>") &&
      telaStranky.includes("ziskatPocatecniIndexServer(polozky, pocatecniPolozkaId)") &&
      !telaStranky.includes("vlastni"),
  );
  overit(
    "vlastní náhled je až za sdílením, náhledem, testem a kartou 1, 2, 3",
    metadata.indexOf("if (polozkaId)") < metadata.indexOf("metadataVlastnihoNahledu") &&
      metadata.indexOf("metadataNahleduProlnuti") < metadata.indexOf("metadataVlastnihoNahledu") &&
      metadata.indexOf("metadataFacebookTestu") < metadata.indexOf("metadataVlastnihoNahledu") &&
      metadata.indexOf("metadataFacebookKarty") < metadata.indexOf("metadataVlastnihoNahledu"),
  );
  overit(
    "výběr 1, 2, 3 a Dílna zůstávají na svém místě",
    panel.includes("volbaFacebook") &&
      panel.includes("<AdminDilna />") &&
      panel.includes("<TrebonAdminFacebook />") &&
      dilna.includes("trebon-dilna.jpg") &&
      !dilna.includes("TrebonAdminFacebook") &&
      karta.includes("fbk") &&
      !karta.includes("trebon-facebook/") &&
      skladani.includes("quality: 90") &&
      !skladani.includes("trebon-facebook"),
  );
  overit(
    "analytika vlastní parametr nezná",
    !zdroj.includes("vlastni") &&
      zdroj.includes('params.get("polozka")') &&
      zdroj.includes('params.get("z")'),
  );
  overit(
    "BRÁNA a NA KOLE zůstávají na vlastních cestách",
    kulturni.includes("brana-facebook/") &&
      !kulturni.includes("trebon-facebook/") &&
      naKole.includes("na-kole-facebook/") &&
      !naKole.includes("trebon-facebook/"),
  );

  const verze = "abcdefab-cdef-1234-5678-abcdefabcdef";
  const odkazKarty = sestavitOdkazFacebookKarty(
    {
      id,
      typ: "prolnuti",
      soubor: "",
      soubory: [`${verze}.jpg`, `${verze}.jpg`, `${verze}.jpg`],
    },
    2,
  );
  overit(
    "odkaz fotografie 1, 2, 3 se nezměnil",
    odkazKarty ===
      `https://www.trebonpocelyrok.cz/?fbk=${id}&s=2&v=${verze}`,
  );

  const meta = sestavitMetadataVlastnihoFacebookNahledu(
    id,
    "https://trebonfbtest01.public.blob.vercel-storage.com/trebon-facebook/karta.jpg",
  );
  const obrazekMeta = meta.openGraph?.images;
  const prvniObrazek = Array.isArray(obrazekMeta) ? obrazekMeta[0] : obrazekMeta;
  overit(
    "metadata vlastní karty nemění adresu galerie na cizí web",
    typeof prvniObrazek === "object" &&
      prvniObrazek !== null &&
      "width" in prvniObrazek &&
      prvniObrazek.width === 1200 &&
      prvniObrazek.height === 630 &&
      prvniObrazek.type === "image/jpeg" &&
      meta.openGraph?.url === odkaz,
  );

  const pngSoubor = () =>
    new File([new Uint8Array(siroky)], "karta.png", { type: "image/png" });
  const jpegSoubor = () =>
    new File([new Uint8Array(vysoky)], "karta.jpg", { type: "image/jpeg" });

  vynulovatSit();
  const prvni = await ulozitTrebonFacebookNahled(pngSoubor());
  const druha = await ulozitTrebonFacebookNahled(jpegSoubor());
  const prvniTelo = zaznam.put[0]?.telo;
  const prvniMeta = prvniTelo ? await sharp(prvniTelo).metadata() : undefined;
  overit(
    "každý upload je nový JPEG a starší se nepřepisuje",
    zaznam.del.length === 0 &&
      zaznam.put.length === 2 &&
      prvni.id !== druha.id &&
      prvni.odkaz !== druha.odkaz &&
      zaznam.put[0]?.cesta === cestaTrebonFacebookNahledu(prvni.id) &&
      zaznam.put[1]?.cesta === cestaTrebonFacebookNahledu(druha.id) &&
      zaznam.put[0]?.cesta.startsWith(TREBON_FACEBOOK_NAHLED_PREFIX) &&
      zaznam.put[0]?.volby.allowOverwrite === false &&
      zaznam.put[0]?.volby.addRandomSuffix === false &&
      zaznam.put[0]?.volby.access === "public" &&
      zaznam.put[0]?.volby.contentType === "image/jpeg" &&
      zaznam.put[0]?.volby.storeId === "trebonfbtest01" &&
      zaznam.put[0]?.volby.token === "vercel_blob_rw_trebonfbtest01_pouzeProTest" &&
      prvniMeta?.width === 1200 &&
      prvniMeta?.height === 630 &&
      prvniMeta?.format === "jpeg" &&
      prvni.odkaz.includes(`?${TREBON_FACEBOOK_PARAM}=`) &&
      !prvni.odkaz.includes("fbk=") &&
      !JSON.stringify(zaznam.put[0]?.volby).includes("F18ecwq6QfxVTXm5") &&
      !JSON.stringify(zaznam.put[0]?.volby).includes("rCL560uhXrerQtte") &&
      !JSON.stringify(zaznam.put[0]?.volby).includes("8l4CDeJsxUEt11AJ"),
  );

  const prazdnyTyp = new File([new Uint8Array(vysoky)], "telefon.jpg", { type: "" });
  vynulovatSit();
  const zTelefonu = await ulozitTrebonFacebookNahled(prazdnyTyp);
  overit(
    "JPEG bez uvedeného typu se uloží jako nová karta",
    zaznam.del.length === 0 &&
      zaznam.put.length === 1 &&
      zTelefonu.odkaz.includes(zTelefonu.id),
  );

  vynulovatSit();
  rezim.verejneSelze = true;
  let overeniSelhalo = false;
  try {
    await ulozitTrebonFacebookNahled(jpegSoubor());
  } catch (error) {
    overeniSelhalo =
      error instanceof Error &&
      error.message === "Obrázek zatím není veřejně dostupný. Odkaz nebyl vytvořen.";
  }
  overit(
    "neověřený soubor odkaz nevydá a nic nemaže",
    overeniSelhalo && zaznam.put.length === 1 && zaznam.del.length === 0,
  );

  vynulovatSit();
  rezim.pathname = "uploads/cizi.jpg";
  let ciziCesta = false;
  try {
    await ulozitTrebonFacebookNahled(jpegSoubor());
  } catch (error) {
    ciziCesta =
      error instanceof Error &&
      error.message === "Obrázek se nepodařilo uložit. Odkaz nebyl vytvořen.";
  }
  overit(
    "cizí cesta odkaz nevydá a nic nemaže",
    ciziCesta && zaznam.put.length === 1 && zaznam.del.length === 0,
  );

  vynulovatSit();
  rezim.vyjimka = true;
  let putSelhal = false;
  try {
    await ulozitTrebonFacebookNahled(jpegSoubor());
  } catch {
    putSelhal = true;
  }
  overit(
    "selhání uložení nic nemaže",
    putSelhal && zaznam.put.length === 1 && zaznam.del.length === 0,
  );

  const hledane = "01234567-89ab-cdef-0123-456789abcdef";
  vynulovatSit();
  const prazdneHledani = await najitTrebonFacebookNahled(hledane);
  overit(
    "prázdné hledání nezapisuje ani nemaže",
    prazdneHledani === null &&
      zaznam.put.length === 0 &&
      zaznam.del.length === 0 &&
      zaznam.list.length === 1 &&
      zaznam.list[0]?.prefix === `${TREBON_FACEBOOK_NAHLED_PREFIX}${hledane}.`,
  );

  vynulovatSit();
  const cestaHledani = cestaTrebonFacebookNahledu(hledane);
  rezim.blobs = [
    {
      pathname: cestaHledani,
      url: `https://trebonfbtest01.public.blob.vercel-storage.com/${cestaHledani}`,
    },
    {
      pathname: "uploads/jina.jpg",
      url: "https://trebonfbtest01.public.blob.vercel-storage.com/uploads/jina.jpg",
    },
  ];
  const nalezene = await najitTrebonFacebookNahled(hledane);
  overit(
    "hledání vezme jen vlastní kartu a do galerie nezapisuje",
    nalezene?.url.endsWith(cestaHledani) === true &&
      zaznam.put.length === 0 &&
      zaznam.del.length === 0,
  );

  vynulovatSit();
  rezim.blobs = [
    { pathname: `brana-facebook/${hledane}.jpg`, url: "https://example.invalid/brana.jpg" },
    { pathname: `na-kole-facebook/${hledane}.jpg`, url: "https://example.invalid/kolo.jpg" },
  ];
  const cizi = await najitTrebonFacebookNahled(hledane);
  overit(
    "hledání ignoruje karty BRÁNY a NA KOLE",
    cizi === null && zaznam.put.length === 0 && zaznam.del.length === 0,
  );

  const { nahratTrebonFacebookNahledAkce } = await import("../src/app/admin/actions");
  vynulovatSit();
  const neprihlaseny = await nahratTrebonFacebookNahledAkce(jpegSoubor());
  overit(
    "nepřihlášený správce obrázek nevytvoří",
    neprihlaseny.uspech === false &&
      neprihlaseny.chyba === "Nejste přihlášeni." &&
      zaznam.put.length === 0 &&
      zaznam.del.length === 0,
  );

  const stav = execSync("git diff --name-only HEAD", {
    cwd: root,
    encoding: "utf8",
  });
  const zmenene = stav
    .split(/\r?\n/)
    .map((radek) => radek.trim())
    .filter(Boolean);
  const povolene = new Set([
    "src/app/admin/actions.ts",
    "src/app/page.tsx",
    "src/components/AdminPanel.tsx",
    "src/lib/og-metadata.ts",
  ]);
  const chranene = [
    "src/lib/brana/",
    "src/components/brana/",
    "src/app/brana/",
    "src/lib/na-kole/",
    "src/components/na-kole/",
    "src/app/na-kole/",
    "src/lib/facebook-karta.ts",
    "src/lib/facebook-karta-obrazek.ts",
    "src/app/fb-karta/",
    "src/components/admin/dilna/",
    "src/lib/rotace-prolnuti.ts",
    "src/lib/zdroj-navstev.ts",
    "src/lib/metriky-vylouceni.ts",
    "public/brana/",
    "src/components/ObrazovkaChciSeVracet.tsx",
  ];
  overit(
    "diff se nedotýká chráněných cest",
    zmenene.every((cesta) => povolene.has(cesta)) &&
      chranene.every((predpona) => zmenene.every((cesta) => !cesta.startsWith(predpona) && cesta !== predpona)),
  );

  obnovitProstredi();

  if (selhani > 0) {
    console.error(`Ověření vlastního facebookového náhledu selhalo: ${selhani}`);
    process.exit(1);
  }
  console.log("Všechna ověření vlastního facebookového náhledu prošla.");
})().catch((error: unknown) => {
  obnovitProstredi();
  console.error(error);
  process.exit(1);
});
