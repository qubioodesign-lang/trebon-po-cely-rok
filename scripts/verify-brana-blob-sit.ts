import { spawn } from "node:child_process";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import { register } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

type PojistkaModul = typeof import("../src/lib/na-kole/pojistka-blob");

let PojistkaBlobChyba: PojistkaModul["PojistkaBlobChyba"] | undefined;
let prostrediNaKole: PojistkaModul["prostrediNaKole"];
let volbySoukromehoUlozisteNaKole: PojistkaModul["volbySoukromehoUlozisteNaKole"];
let volbyVerejnehoUlozisteFacebookNaKole: PojistkaModul["volbyVerejnehoUlozisteFacebookNaKole"];
let PROD_STORE: string;
let PROD_FB: string;

const PRISTUPOVE = [
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
  "BLOB_BRANA_ADMIN_READ_WRITE_TOKEN",
  "BLOB_BRANA_ADMIN_STORE_ID",
  "TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN",
  "TREBON_SPRAVCE_BLOB_STORE_ID",
  "VERCEL_OIDC_TOKEN",
  "VERCEL_TOKEN",
  "VERCEL_ACCESS_TOKEN",
  "NOW_TOKEN",
  "VERCEL_ORG_ID",
  "VERCEL_PROJECT_ID",
  "VERCEL_BLOB_API_URL",
  "NEXT_PUBLIC_VERCEL_BLOB_API_URL",
  "NA_KOLE_FACEBOOK_TEST_STORE_ID",
  "NA_KOLE_PROD_STORE_ID",
  "NA_KOLE_PROD_READ_WRITE_TOKEN",
  "NA_KOLE_FACEBOOK_PROD_STORE_ID",
  "NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN",
];

const TOKEN = "vercel_blob_rw_8l4CDeJsxUEt11AJ_napodobenina";
const STORE = "8l4CDeJsxUEt11AJ";
const TEST_STORE = "aNXcTSnOsEWevAfz";
const FB_STORE = "rCL560uhXrerQtte";
const TOKEN_PROD = "vercel_blob_rw_MsIyrK94snfpwwMl_napodobenina";
const TOKEN_FB = "vercel_blob_rw_F18ecwq6QfxVTXm5_napodobenina";
const OIDC = "oidc-napodobenina";
const KARTA = "na-kole-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg";
const KULTURNI = [
  "data/brana-zdroje.json",
  "uploads/01234567-89ab-cdef-0123-456789abcdef.jpg",
  "brana-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg",
  "data/uloziste.json",
] as const;

type Sdk = {
  jeNapodobenina: boolean;
  nastav: (navrat: unknown, chyba: unknown) => void;
  vycisti: () => void;
  precti: () => { nazev: string; args: unknown[] }[];
  fetch: (vstup?: unknown) => Promise<unknown>;
};

type Sit = {
  put: (cesta: string, telo: unknown, volby?: unknown) => unknown;
  get: (cesta: string, volby?: unknown) => unknown;
  head: (cesta: string, volby?: unknown) => unknown;
  del: (cesta: string | string[], volby?: unknown) => unknown;
  list: (volby?: unknown) => unknown;
};

const svet = globalThis as typeof globalThis & {
  __BRANA_SIT_POCET?: number;
  __BRANA_TEST_POVOLEN?: boolean;
  __BRANA_PRED_TESTEM?: number;
};

const selhani: string[] = [];
let kontroly = 0;

function smazPristupy(): void {
  for (const klic of PRISTUPOVE) delete process.env[klic];
  for (const klic of Object.keys(process.env)) {
    const hodnota = process.env[klic];
    if (typeof hodnota === "string" && hodnota.includes("vercel_blob_rw_")) delete process.env[klic];
  }
}

function najdiPristup(): string | null {
  for (const klic of PRISTUPOVE) {
    const hodnota = process.env[klic];
    if (typeof hodnota === "string" && hodnota.length > 0) return klic;
  }
  for (const klic of Object.keys(process.env)) {
    const hodnota = process.env[klic] ?? "";
    if (hodnota.includes("vercel_blob_rw_")) return klic;
  }
  return null;
}

function jeObjekt(hodnota: unknown): hodnota is object {
  return typeof hodnota === "object" && hodnota !== null;
}

function jePojistkaModul(hodnota: object): hodnota is PojistkaModul {
  return (
    "PojistkaBlobChyba" in hodnota &&
    typeof hodnota.PojistkaBlobChyba === "function" &&
    "prostrediNaKole" in hodnota &&
    typeof hodnota.prostrediNaKole === "function" &&
    "volbySoukromehoUlozisteNaKole" in hodnota &&
    typeof hodnota.volbySoukromehoUlozisteNaKole === "function" &&
    "volbyVerejnehoUlozisteFacebookNaKole" in hodnota &&
    typeof hodnota.volbyVerejnehoUlozisteFacebookNaKole === "function" &&
    "NA_KOLE_PRODUKCNI_ULOZISTE" in hodnota &&
    typeof hodnota.NA_KOLE_PRODUKCNI_ULOZISTE === "string" &&
    "NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE" in hodnota &&
    typeof hodnota.NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE === "string"
  );
}

function jeNapodobeninaSdk(hodnota: object): hodnota is Sdk {
  return (
    "jeNapodobenina" in hodnota &&
    hodnota.jeNapodobenina === true &&
    "nastav" in hodnota &&
    typeof hodnota.nastav === "function" &&
    "vycisti" in hodnota &&
    typeof hodnota.vycisti === "function" &&
    "precti" in hodnota &&
    typeof hodnota.precti === "function" &&
    "fetch" in hodnota &&
    typeof hodnota.fetch === "function"
  );
}

function jeSit(hodnota: object): hodnota is Sit {
  return (
    "put" in hodnota &&
    typeof hodnota.put === "function" &&
    "get" in hodnota &&
    typeof hodnota.get === "function" &&
    "head" in hodnota &&
    typeof hodnota.head === "function" &&
    "del" in hodnota &&
    typeof hodnota.del === "function" &&
    "list" in hodnota &&
    typeof hodnota.list === "function"
  );
}

function bezpecnost(duvod: string): never {
  console.log("BEZPECNOST-NEOVERENA " + duvod);
  process.exit(2);
}

function nainstalujSocket(): { connect: typeof net.Socket.prototype.connect; pocet: () => number } {
  let pocet = 0;
  const zablokuj = (): never => {
    pocet += 1;
    throw new Error("SIT-SOCKET");
  };
  const connect: typeof net.Socket.prototype.connect = function connect(this: net.Socket): never {
    return zablokuj();
  };
  net.Socket.prototype.connect = connect;
  net.connect = zablokuj as typeof net.connect;
  net.createConnection = zablokuj as typeof net.createConnection;
  tls.connect = zablokuj as typeof tls.connect;
  dns.lookup = ((...args: unknown[]) => {
    pocet += 1;
    const cb = args.find((polozka) => typeof polozka === "function") as ((chyba: Error) => void) | undefined;
    const chyba = new Error("SIT-SOCKET");
    if (cb) {
      cb(chyba);
      return;
    }
    throw chyba;
  }) as typeof dns.lookup;
  http.request = zablokuj as typeof http.request;
  http.get = zablokuj as typeof http.get;
  https.request = zablokuj as typeof https.request;
  https.get = zablokuj as typeof https.get;
  return { connect, pocet: () => pocet };
}

function overSocket(pojistka: { connect: typeof net.Socket.prototype.connect; pocet: () => number }): void {
  if (net.Socket.prototype.connect !== pojistka.connect) bezpecnost("socket-identita");
  const socket = new net.Socket();
  try {
    if (socket.connect !== pojistka.connect) bezpecnost("socket-instance");
    socket.connect(9, "0.0.0.0");
    bezpecnost("socket-nevyhodil");
  } catch (chyba) {
    if (!(chyba instanceof Error) || chyba.message !== "SIT-SOCKET") bezpecnost("socket-jina");
  } finally {
    socket.destroy();
  }
  if (pojistka.pocet() !== 1) bezpecnost("socket-pocet");
  console.log("POJISTKA-SOCKET=1");
}

function over(podminka: boolean, nazev: string): void {
  kontroly += 1;
  if (!podminka) selhani.push(nazev);
}

function smazKontext(): void {
  const klic = Symbol.for("@vercel/request-context");
  delete (globalThis as typeof globalThis & { [klic]?: unknown })[klic];
}

function nastavBeh(beh: "produkce" | "jina" | "bez" | "test"): void {
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_GIT_COMMIT_REF;
  delete process.env.VERCEL_OIDC_TOKEN;
  delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
  delete process.env.NA_KOLE_PROD_STORE_ID;
  delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
  delete process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID;
  delete process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN;
  smazKontext();
  if (beh === "produkce") {
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_GIT_COMMIT_REF = "main";
  } else if (beh === "jina") {
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = "jina-vetev";
  } else if (beh === "test") {
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = "na-kole-etapa-1";
    process.env.VERCEL_OIDC_TOKEN = OIDC;
  }
}

function prefixKulturni(cesta: string): string {
  if (cesta.startsWith("uploads/")) return "uploads/";
  if (cesta.startsWith("brana-facebook/")) return "brana-facebook/";
  if (cesta.startsWith("data/brana-")) return "data/brana-";
  return "data/uloziste.json";
}

function ocekavejPojistku(nazev: string, akce: () => unknown, sdk: Sdk): void {
  if (!PojistkaBlobChyba) bezpecnost("pojistka-nenactena");
  sdk.vycisti();
  try {
    akce();
    over(false, nazev + " se nezastavila");
  } catch (chyba) {
    over(chyba instanceof PojistkaBlobChyba, nazev + " neni PojistkaBlobChyba");
  }
  over(sdk.precti().length === 0, nazev + " zavolala napodobeninu");
}

function pruchod(sit: Sit, sdk: Sdk, cesta: string): void {
  const telo = new Uint8Array([9, 8, 7]);
  const volby = {
    access: "private" as const,
    token: TOKEN,
    storeId: STORE,
    contentType: "application/json",
  };
  const navratPut = Promise.resolve({ operace: "put", cesta });
  const chybaPut = new Error("napodobenina-put");
  sdk.nastav(navratPut, null);
  sdk.vycisti();
  over(sit.put(cesta, telo, volby) === navratPut, "put navrat " + cesta);
  const putVolani = sdk.precti();
  over(putVolani.length === 1 && putVolani[0].nazev === "put", "put nazev " + cesta);
  over(putVolani[0]?.args[0] === cesta && putVolani[0]?.args[1] === telo && putVolani[0]?.args[2] === volby, "put argumenty " + cesta);
  sdk.nastav(null, chybaPut);
  try {
    sit.put(cesta, telo, volby);
    over(false, "put chyba " + cesta);
  } catch (chyba) {
    over(chyba === chybaPut, "put identita chyby " + cesta);
  }

  const navratGet = Promise.resolve({ operace: "get", cesta });
  const chybaGet = new Error("napodobenina-get");
  sdk.nastav(navratGet, null);
  sdk.vycisti();
  over(sit.get(cesta, volby) === navratGet, "get navrat " + cesta);
  const getVolani = sdk.precti();
  over(getVolani[0]?.nazev === "get" && getVolani[0]?.args[0] === cesta && getVolani[0]?.args[1] === volby, "get argumenty " + cesta);
  sdk.nastav(null, chybaGet);
  try {
    sit.get(cesta, volby);
    over(false, "get chyba " + cesta);
  } catch (chyba) {
    over(chyba === chybaGet, "get identita chyby " + cesta);
  }

  const navratHead = Promise.resolve({ operace: "head", cesta });
  const chybaHead = new Error("napodobenina-head");
  sdk.nastav(navratHead, null);
  sdk.vycisti();
  over(sit.head(cesta, volby) === navratHead, "head navrat " + cesta);
  const headVolani = sdk.precti();
  over(headVolani[0]?.nazev === "head" && headVolani[0]?.args[0] === cesta && headVolani[0]?.args[1] === volby, "head argumenty " + cesta);
  sdk.nastav(null, chybaHead);
  try {
    sit.head(cesta, volby);
    over(false, "head chyba " + cesta);
  } catch (chyba) {
    over(chyba === chybaHead, "head identita chyby " + cesta);
  }

  const navratDel = Promise.resolve({ operace: "del", cesta });
  const chybaDel = new Error("napodobenina-del");
  sdk.nastav(navratDel, null);
  sdk.vycisti();
  over(sit.del(cesta, volby) === navratDel, "del navrat " + cesta);
  const delVolani = sdk.precti();
  over(delVolani[0]?.nazev === "del" && delVolani[0]?.args[0] === cesta && delVolani[0]?.args[1] === volby, "del argumenty " + cesta);
  sdk.nastav(null, chybaDel);
  try {
    sit.del(cesta, volby);
    over(false, "del chyba " + cesta);
  } catch (chyba) {
    over(chyba === chybaDel, "del identita chyby " + cesta);
  }

  const volbySeznamu = { ...volby, prefix: prefixKulturni(cesta) };
  const navratList = Promise.resolve({ operace: "list", cesta });
  const chybaList = new Error("napodobenina-list");
  sdk.nastav(navratList, null);
  sdk.vycisti();
  over(sit.list(volbySeznamu) === navratList, "list navrat " + cesta);
  const listVolani = sdk.precti();
  over(listVolani[0]?.nazev === "list" && listVolani[0]?.args[0] === volbySeznamu, "list argumenty " + cesta);
  sdk.nastav(null, chybaList);
  try {
    sit.list(volbySeznamu);
    over(false, "list chyba " + cesta);
  } catch (chyba) {
    over(chyba === chybaList, "list identita chyby " + cesta);
  }
}

function testovaciKulturni(sit: Sit, sdk: Sdk, cesta: string): void {
  const telo = "telo-kulturni";
  const volby = {
    access: "private" as const,
    token: TOKEN,
    storeId: STORE,
    contentType: "application/json",
    oidcToken: "cizi-oidc",
  };
  const volbySeznamu = { ...volby, prefix: prefixKulturni(cesta) };
  const akce: [string, () => unknown, (args: unknown[]) => boolean, number][] = [
    ["put", () => sit.put(cesta, telo, volby), (args) => args[0] === cesta && args[1] === telo, 2],
    ["get", () => sit.get(cesta, volby), (args) => args[0] === cesta, 1],
    ["head", () => sit.head(cesta, volby), (args) => args[0] === cesta, 1],
    ["del", () => sit.del(cesta, volby), (args) => args[0] === cesta, 1],
    ["list", () => sit.list(volbySeznamu), (args) => (args[0] as { prefix?: string }).prefix === prefixKulturni(cesta), 0],
  ];
  for (const [nazev, spust, argumenty, indexVolby] of akce) {
    const navrat = Promise.resolve({ operace: nazev, cesta });
    sdk.nastav(navrat, null);
    sdk.vycisti();
    over(spust() === navrat, "test navrat " + nazev + " " + cesta);
    const zaznam = sdk.precti()[0];
    const predane = (zaznam?.args[indexVolby] ?? {}) as {
      token?: string;
      storeId?: string;
      oidcToken?: string;
    };
    const text = JSON.stringify(predane);
    over(zaznam?.nazev === nazev && argumenty(zaznam.args), "test argumenty " + nazev + " " + cesta);
    over(predane.token === undefined && predane.storeId === TEST_STORE && predane.oidcToken === OIDC, "test uloziste " + nazev + " " + cesta);
    over(!text.includes(TOKEN) && !text.includes(STORE) && !text.includes("cizi-oidc"), "test token " + nazev + " " + cesta);
  }
}

function chybejiciKonfigurace(sit: Sit, sdk: Sdk): void {
  nastavBeh("produkce");
  const navrat = Promise.resolve({ prazdne: true });
  sdk.nastav(navrat, null);
  sdk.vycisti();
  over(sit.put("data/uloziste.json", "x", undefined) === navrat, "prazdne put navrat");
  over(sdk.precti()[0]?.args[2] === undefined, "prazdne put volby");
  sdk.vycisti();
  over(sit.get("data/brana-zdroje.json", undefined) === navrat, "prazdne get navrat");
  over(sdk.precti()[0]?.args[1] === undefined, "prazdne get volby");
  sdk.vycisti();
  over(sit.head("uploads/01234567-89ab-cdef-0123-456789abcdef.jpg", undefined) === navrat, "prazdne head navrat");
  over(sdk.precti()[0]?.args[1] === undefined, "prazdne head volby");
  sdk.vycisti();
  over(sit.del("brana-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg", undefined) === navrat, "prazdne del navrat");
  over(sdk.precti()[0]?.args[1] === undefined, "prazdne del volby");
  sdk.vycisti();
  over(sit.list(undefined) === navrat, "prazdne list navrat");
  over(sdk.precti()[0]?.args[0] === undefined, "prazdne list volby");
}

function zastavFacebook(sit: Sit, sdk: Sdk, nazev: string, akce: () => unknown): void {
  ocekavejPojistku(nazev, akce, sdk);
}

function korenRepo(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
}

function cisteProstredi(): NodeJS.ProcessEnv {
  const prostredi: NodeJS.ProcessEnv = { ...process.env };
  for (const klic of PRISTUPOVE) delete prostredi[klic];
  for (const klic of Object.keys(prostredi)) {
    if ((prostredi[klic] ?? "").includes("vercel_blob_rw_")) delete prostredi[klic];
  }
  delete prostredi.VERCEL_ENV;
  delete prostredi.VERCEL_GIT_COMMIT_REF;
  return prostredi;
}

function spustPuvodni(): Promise<{ kod: number; vystup: string; chyba: string }> {
  const tsx = "C:\\Users\\Standard\\AppData\\Local\\Temp\\cursor-sandbox-cache\\19b492c966cafb910cbdb6cb1f28b96f\\npm\\_npx\\fd45a72a545557e9\\node_modules\\tsx\\dist\\cli.mjs";
  const pojistka = Buffer.from(`import net from "node:net";
net.Socket.prototype.connect = function connect() { throw new Error("SIT-SOCKET"); };
const socket = new net.Socket();
try { socket.connect(9, "0.0.0.0"); } catch (chyba) {
  if (!(chyba instanceof Error) || chyba.message !== "SIT-SOCKET") process.exit(2);
} finally { socket.destroy(); }
console.log("POJISTKA-SOCKET=1");
`).toString("base64");
  return new Promise((resolve, reject) => {
    const dite = spawn(process.execPath, [
      "--import",
      `data:text/javascript;base64,${pojistka}`,
      tsx,
      "scripts/verify-na-kole-pojistka-blob.ts",
    ], {
      cwd: korenRepo(),
      env: cisteProstredi(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let vystup = "";
    let chyba = "";
    dite.stdout.on("data", (kus: Buffer) => {
      vystup += kus.toString("utf8");
    });
    dite.stderr.on("data", (kus: Buffer) => {
      chyba += kus.toString("utf8");
    });
    dite.on("error", reject);
    dite.on("close", (kod) => {
      resolve({ kod: kod ?? 1, vystup, chyba });
    });
  });
}

async function hlavni(): Promise<void> {
  smazPristupy();
  const pristup = najdiPristup();
  if (pristup) bezpecnost("pristup");

  const socketPojistka = nainstalujSocket();
  overSocket(socketPojistka);

  await register(new URL("./verify-brana-blob-sit-loader.mjs", import.meta.url).href, import.meta.url);

  const nactenaPojistka: unknown = await import(
    pathToFileURL(path.join(korenRepo(), "src", "lib", "na-kole", "pojistka-blob.ts")).href
  );
  if (!jeObjekt(nactenaPojistka) || !jePojistkaModul(nactenaPojistka)) bezpecnost("pojistka-tvar");
  const pojistka = nactenaPojistka;
  PojistkaBlobChyba = pojistka.PojistkaBlobChyba;
  prostrediNaKole = pojistka.prostrediNaKole;
  volbySoukromehoUlozisteNaKole = pojistka.volbySoukromehoUlozisteNaKole;
  volbyVerejnehoUlozisteFacebookNaKole = pojistka.volbyVerejnehoUlozisteFacebookNaKole;
  PROD_STORE = pojistka.NA_KOLE_PRODUKCNI_ULOZISTE;
  PROD_FB = pojistka.NA_KOLE_FACEBOOK_PRODUKCNI_ULOZISTE;

  const nacteneSdk: unknown = await import("@vercel/blob");
  if (!jeObjekt(nacteneSdk) || !jeNapodobeninaSdk(nacteneSdk)) bezpecnost("napodobenina");
  const sdk = nacteneSdk;
  if ((svet.__BRANA_PRED_TESTEM ?? 0) !== 0) bezpecnost("volani-pred-testem");

  try {
    await sdk.fetch("https://example.blob.vercel-storage.com/zakaz");
    bezpecnost("sit-nevyhodila");
  } catch (chyba) {
    if (!(chyba instanceof Error) || chyba.message !== "SIT-ZAKAZANA") bezpecnost("sit-jina-chyba");
  }
  if ((svet.__BRANA_SIT_POCET ?? 0) !== 1) bezpecnost("sit-pocet");
  console.log("POJISTKA-ZAMERNA=1");
  console.log("POJISTKA-CHYBA=SIT-ZAKAZANA");

  const undici = (await import("undici")) as { jeNapodobenina?: boolean };
  if (undici.jeNapodobenina !== true) bezpecnost("undici");
  if (net.Socket.prototype.connect !== socketPojistka.connect) {
    bezpecnost("socket-obnoven");
  }

  const sdkSoubor = pathToFileURL(path.join(korenRepo(), "node_modules", "@vercel", "blob", "dist", "index.js")).href;
  const skutecne = (await import(sdkSoubor)) as {
    get: (cesta: string, volby: unknown) => Promise<unknown>;
  };
  const socketPred = socketPojistka.pocet();
  const sitPred = svet.__BRANA_SIT_POCET ?? 0;
  try {
    await skutecne.get("data/uloziste.json", {
      access: "private",
      oidcToken: OIDC,
      storeId: TEST_STORE,
    });
    bezpecnost("undici-nevyhodila");
  } catch (chyba) {
    if (!(chyba instanceof Error) || chyba.message !== "SIT-ZAKAZANA") bezpecnost("undici-jina-chyba");
  }
  if ((svet.__BRANA_SIT_POCET ?? 0) !== sitPred + 1) bezpecnost("undici-pocet");
  if (socketPojistka.pocet() !== socketPred) bezpecnost("undici-socket");
  console.log("POJISTKA-UNDICI=1");

  const nactenaSit: unknown = await import(
    pathToFileURL(path.join(korenRepo(), "src", "lib", "blob-sit.ts")).href
  );
  if (!jeObjekt(nactenaSit) || !jeSit(nactenaSit)) bezpecnost("sit-tvar");
  const sit = nactenaSit;
  if (najdiPristup()) bezpecnost("pristup-po-nacteni");
  svet.__BRANA_TEST_POVOLEN = true;

  try {
  for (const beh of ["produkce", "jina", "bez"] as const) {
    nastavBeh(beh);
    for (const cesta of KULTURNI) pruchod(sit, sdk, cesta);
    const seznam = ["data/brana-zdroje.json", "data/uloziste.json"];
    const volby = { access: "private" as const, token: TOKEN, storeId: STORE };
    const navrat = Promise.resolve({ operace: "del-seznam" });
    sdk.nastav(navrat, null);
    sdk.vycisti();
    over(sit.del(seznam, volby) === navrat, "del seznam " + beh);
    over(sdk.precti()[0]?.args[0] === seznam, "del seznam argument " + beh);
  }

  nastavBeh("test");
  for (const cesta of KULTURNI) testovaciKulturni(sit, sdk, cesta);

  for (const priprava of [() => delete process.env.VERCEL_OIDC_TOKEN, () => (process.env.VERCEL_OIDC_TOKEN = ""), () => (process.env.VERCEL_OIDC_TOKEN = "   ")]) {
    nastavBeh("test");
    priprava();
    for (const cesta of KULTURNI) {
      ocekavejPojistku("oidc put " + cesta, () => sit.put(cesta, "x", { token: TOKEN, storeId: STORE }), sdk);
      ocekavejPojistku("oidc get " + cesta, () => sit.get(cesta, { token: TOKEN }), sdk);
      ocekavejPojistku("oidc head " + cesta, () => sit.head(cesta, { token: TOKEN }), sdk);
      ocekavejPojistku("oidc del " + cesta, () => sit.del(cesta, { token: TOKEN }), sdk);
      ocekavejPojistku("oidc list " + cesta, () => sit.list({ token: TOKEN, prefix: prefixKulturni(cesta) }), sdk);
    }
  }

  nastavBeh("test");
  ocekavejPojistku("podpis", () => sit.put(KULTURNI[0], "x", { presignedUrlPayload: { delegationToken: "x" } }), sdk);

  chybejiciKonfigurace(sit, sdk);

  const volbyKarty = {
    access: "public" as const,
    contentType: "image/jpeg",
    allowOverwrite: false as const,
    storeId: FB_STORE,
    token: TOKEN,
  };
  for (const beh of ["produkce", "jina", "bez"] as const) {
    nastavBeh(beh);
    zastavFacebook(sit, sdk, beh + " put karta", () => sit.put(KARTA, "jpeg", volbyKarty));
    zastavFacebook(sit, sdk, beh + " get karta", () => sit.get(KARTA, volbyKarty));
    zastavFacebook(sit, sdk, beh + " head karta", () => sit.head(KARTA, volbyKarty));
    zastavFacebook(sit, sdk, beh + " del karta", () => sit.del(KARTA, volbyKarty));
    zastavFacebook(sit, sdk, beh + " list karta", () => sit.list({ ...volbyKarty, prefix: KARTA }));
  }

  nastavBeh("test");
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = FB_STORE;
  process.env.VERCEL_OIDC_TOKEN = OIDC;
  const teloKarty = new Uint8Array([255, 216, 255]);
  const navratKarty = Promise.resolve({ karta: true });
  sdk.nastav(navratKarty, null);
  sdk.vycisti();
  over(sit.put(KARTA, teloKarty, volbyKarty) === navratKarty, "karta put navrat");
  const putKarty = sdk.precti()[0];
  const volbyPut = putKarty?.args[2] as { token?: string; storeId?: string; oidcToken?: string; access?: string; contentType?: string; allowOverwrite?: boolean };
  over(putKarty?.args[0] === KARTA && putKarty?.args[1] === teloKarty, "karta put telo");
  over(volbyPut?.token === undefined && volbyPut?.storeId === FB_STORE && volbyPut?.oidcToken === OIDC, "karta put uloziste");
  over(volbyPut?.access === "public" && volbyPut?.contentType === "image/jpeg" && volbyPut?.allowOverwrite === false, "karta put verejne");
  over(!JSON.stringify(volbyPut).includes(TOKEN), "karta put token");

  sdk.vycisti();
  over(sit.get(KARTA, { access: "public", storeId: "store_" + FB_STORE }) === navratKarty, "karta get");
  over((sdk.precti()[0]?.args[1] as { storeId?: string }).storeId === FB_STORE, "karta get store");
  sdk.vycisti();
  over(sit.head(KARTA, { access: "public", storeId: FB_STORE }) === navratKarty, "karta head");
  const adresa = "https://" + FB_STORE.toLowerCase() + ".public.blob.vercel-storage.com/" + KARTA;
  sdk.vycisti();
  over(sit.del(adresa, { access: "public", storeId: FB_STORE }) === navratKarty, "karta del");
  over(sdk.precti()[0]?.args[0] === adresa, "karta del adresa");
  sdk.vycisti();
  const puvodniStore = "store_" + FB_STORE;
  const volbyListu = { access: "public" as const, storeId: puvodniStore, prefix: KARTA, token: TOKEN };
  over(sit.list(volbyListu) === navratKarty, "karta list");
  const prijate = sdk.precti()[0]?.args[0] as Record<string, unknown> | undefined;
  const ocekavane = { access: "public", prefix: KARTA, oidcToken: OIDC, storeId: FB_STORE };
  const textListu = JSON.stringify(prijate ?? null);
  over(prijate !== volbyListu, "karta list jiny objekt");
  over(textListu === JSON.stringify(ocekavane), "karta list volby");
  over(!("token" in (prijate ?? {})), "karta list token");
  over(!textListu.includes(TOKEN) && !textListu.includes(puvodniStore) && !textListu.includes(STORE), "karta list puvodni pristup");

  zastavFacebook(sit, sdk, "list slozka", () => sit.list({ access: "public", storeId: FB_STORE, prefix: "na-kole-facebook/" }));
  zastavFacebook(sit, sdk, "put pripona", () => sit.put("na-kole-facebook/ne.jpg", teloKarty, volbyKarty));
  zastavFacebook(sit, sdk, "put soukrome", () => sit.put(KARTA, teloKarty, { ...volbyKarty, access: "private" }));
  zastavFacebook(sit, sdk, "put prepis", () => sit.put(KARTA, teloKarty, { ...volbyKarty, allowOverwrite: true }));
  zastavFacebook(sit, sdk, "put typ", () => sit.put(KARTA, teloKarty, { ...volbyKarty, contentType: "application/json" }));
  delete process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID;
  zastavFacebook(sit, sdk, "put bez identifikatoru", () => sit.put(KARTA, teloKarty, volbyKarty));
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = STORE;
  zastavFacebook(sit, sdk, "put vymeneny identifikator", () => sit.put(KARTA, teloKarty, volbyKarty));
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = FB_STORE;
  zastavFacebook(sit, sdk, "kulturni do facebooku", () =>
    sit.put("data/brana-zdroje.json", "x", { access: "public", storeId: FB_STORE, contentType: "application/json", allowOverwrite: false }),
  );

  function produkcniVolby() {
    process.env.NA_KOLE_PROD_STORE_ID = PROD_STORE;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = PROD_FB;
  }
  nastavBeh("produkce");
  produkcniVolby();
  const soukrome = { access: "private" as const, token: TOKEN_PROD, storeId: PROD_STORE };
  const navratProd = Promise.resolve({ produkce: true });
  const operaceProd: [string, () => unknown, number][] = [
    ["put", () => sit.put("na-kole/dokument.json", "x", soukrome), 2],
    ["get", () => sit.get("na-kole/dokument.json", soukrome), 1],
    ["head", () => sit.head("na-kole/dokument.json", soukrome), 1],
    ["del", () => sit.del("na-kole/dokument.json", soukrome), 1],
    ["list", () => sit.list({ ...soukrome, prefix: "na-kole/" }), 0],
  ];
  for (const [nazev, spust, index] of operaceProd) {
    sdk.nastav(navratProd, null);
    sdk.vycisti();
    over(spust() === navratProd, "prod navrat " + nazev);
    const predane = sdk.precti()[0]?.args[index] as { token?: string; storeId?: string; oidcToken?: string };
    const text = JSON.stringify(predane);
    over(predane?.token === TOKEN_PROD && predane.storeId === PROD_STORE && predane.oidcToken === undefined, "prod uloziste " + nazev);
    over(!text.includes(TOKEN) && !text.includes(STORE) && !text.includes(TEST_STORE) && !text.includes(FB_STORE), "prod cizi " + nazev);
  }
  delete process.env.NA_KOLE_PROD_STORE_ID;
  ocekavejPojistku("prod bez identifikatoru", () => sit.put("na-kole/dokument.json", "x", soukrome), sdk);
  produkcniVolby();
  ocekavejPojistku("prod prohozeny token", () => sit.put("na-kole/dokument.json", "x", { ...soukrome, token: TOKEN_FB }), sdk);
  ocekavejPojistku("prod testovaci uloziste", () => sit.put("na-kole/dokument.json", "x", { access: "private", token: "vercel_blob_rw_aNXcTSnOsEWevAfz_napodobenina", storeId: TEST_STORE }), sdk);
  const kulturni = { access: "private" as const, token: TOKEN, storeId: STORE };
  sdk.nastav(navratProd, null);
  sdk.vycisti();
  over(sit.put("data/brana-zdroje.json", "x", kulturni) === navratProd, "prod kulturni navrat");
  over(sdk.precti()[0]?.args[2] === kulturni, "prod kulturni stejny objekt");

  nastavBeh("test");
  ocekavejPojistku("nahled produkcni uloziste", () => sit.put("data/brana-zdroje.json", "x", soukrome), sdk);
  for (const beh of ["jina", "bez"] as const) {
    nastavBeh(beh);
    ocekavejPojistku(beh + " produkcni uloziste", () => sit.get("na-kole/dokument.json", soukrome), sdk);
    const stejne = { access: "private" as const, token: TOKEN, storeId: STORE };
    sdk.nastav(navratProd, null);
    sdk.vycisti();
    over(sit.get("data/uloziste.json", stejne) === navratProd, beh + " kulturni navrat");
    over(sdk.precti()[0]?.args[1] === stejne, beh + " kulturni stejny objekt");
  }

  nastavBeh("produkce");
  produkcniVolby();
  const kartaProd = "na-kole-facebook/01234567-89ab-cdef-0123-456789abcdef.jpg";
  const volbyKartyProd = {
    access: "public" as const,
    contentType: "image/jpeg",
    allowOverwrite: false as const,
    token: TOKEN_FB,
    storeId: PROD_FB,
  };
  const karty: [string, () => unknown, number][] = [
    ["put", () => sit.put(kartaProd, teloKarty, volbyKartyProd), 2],
    ["get", () => sit.get(kartaProd, volbyKartyProd), 1],
    ["head", () => sit.head(kartaProd, volbyKartyProd), 1],
    ["del", () => sit.del("https://" + PROD_FB.toLowerCase() + ".public.blob.vercel-storage.com/" + kartaProd, volbyKartyProd), 1],
    ["list", () => sit.list({ ...volbyKartyProd, prefix: kartaProd }), 0],
  ];
  for (const [nazev, spust, index] of karty) {
    sdk.nastav(navratProd, null);
    sdk.vycisti();
    over(spust() === navratProd, "prod karta " + nazev);
    const predane = sdk.precti()[0]?.args[index] as { token?: string; storeId?: string; oidcToken?: string };
    over(predane?.token === TOKEN_FB && predane.storeId === PROD_FB && predane.oidcToken === undefined, "prod karta uloziste " + nazev);
  }
  zastavFacebook(sit, sdk, "prod karta soukromy dokument", () =>
    sit.put("na-kole/dokument.json", "x", { ...volbyKartyProd, access: "private", contentType: "application/json" }),
  );

  function zastavVyber(nazev: string, akce: () => void): void {
    if (!PojistkaBlobChyba) bezpecnost("pojistka-nenactena");
    sdk.vycisti();
    let padlo = false;
    try {
      akce();
    } catch (chyba) {
      padlo = chyba instanceof PojistkaBlobChyba;
    }
    over(padlo && sdk.precti().length === 0, nazev);
  }
  function nastavitVlastniTokeny() {
    process.env.NA_KOLE_PROD_STORE_ID = PROD_STORE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PROD;
    process.env.NA_KOLE_FACEBOOK_PROD_STORE_ID = PROD_FB;
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = TOKEN_FB;
    process.env.BLOB_READ_WRITE_TOKEN = TOKEN;
  }
  nastavBeh("produkce");
  nastavitVlastniTokeny();
  over(prostrediNaKole() === "produkce", "prostredi produkce");
  const vybraneSoukrome = volbySoukromehoUlozisteNaKole();
  const vybraneVerejne = volbyVerejnehoUlozisteFacebookNaKole();
  over(
    vybraneSoukrome.token === TOKEN_PROD &&
      vybraneSoukrome.storeId === PROD_STORE &&
      !JSON.stringify(vybraneSoukrome).includes(TOKEN) &&
      vybraneVerejne.token === TOKEN_FB &&
      vybraneVerejne.storeId === PROD_FB,
    "vyber vlastnich ulozist",
  );
  sdk.nastav(navratProd, null);
  sdk.vycisti();
  over(
    sit.put("na-kole/dokument.json", "x", vybraneSoukrome) === navratProd,
    "vyber soukromy navrat",
  );
  const poVyberu = sdk.precti()[0]?.args[2] as { token?: string; storeId?: string };
  over(
    poVyberu?.token === TOKEN_PROD && poVyberu.storeId === PROD_STORE && !JSON.stringify(poVyberu).includes(STORE),
    "vyber soukromy nedosahl kulturniho uloziste",
  );
  sdk.nastav(navratProd, null);
  sdk.vycisti();
  over(
    sit.put(kartaProd, teloKarty, {
      ...vybraneVerejne,
      contentType: "image/jpeg",
      allowOverwrite: false,
    }) === navratProd,
    "vyber verejny navrat",
  );
  const poKarte = sdk.precti()[0]?.args[2] as { token?: string; storeId?: string };
  over(poKarte?.token === TOKEN_FB && poKarte.storeId === PROD_FB, "vyber verejny drzi sve uloziste");
  zastavVyber("vyber kulturni token", () => {
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN;
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniTokeny();
  zastavVyber("vyber prohozeny soukromy token", () => {
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_FB;
    volbySoukromehoUlozisteNaKole();
  });
  nastavitVlastniTokeny();
  zastavVyber("vyber prohozeny verejny token", () => {
    process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN = TOKEN_PROD;
    volbyVerejnehoUlozisteFacebookNaKole();
  });
  nastavitVlastniTokeny();
  zastavVyber("vyber chybejici hodnota", () => {
    delete process.env.NA_KOLE_PROD_STORE_ID;
    delete process.env.NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN;
    volbySoukromehoUlozisteNaKole();
  });
  for (const beh of ["jina", "bez"] as const) {
    nastavBeh(beh);
    nastavitVlastniTokeny();
    over(prostrediNaKole() === "ostatni", "prostredi " + beh);
    zastavVyber(beh + " vyber soukromy", () => {
      volbySoukromehoUlozisteNaKole();
    });
    zastavVyber(beh + " vyber verejny", () => {
      volbyVerejnehoUlozisteFacebookNaKole();
    });
  }
  nastavBeh("test");
  process.env.NA_KOLE_FACEBOOK_TEST_STORE_ID = FB_STORE;
  process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PROD;
  process.env.BLOB_READ_WRITE_TOKEN = TOKEN;
  const nahledSoukrome = volbySoukromehoUlozisteNaKole();
  const nahledVerejne = volbyVerejnehoUlozisteFacebookNaKole();
  over(
    nahledSoukrome.token === undefined &&
      nahledSoukrome.storeId === undefined &&
      nahledVerejne.token === undefined &&
      nahledVerejne.storeId === FB_STORE &&
      !JSON.stringify({ nahledSoukrome, nahledVerejne }).includes(TOKEN_PROD),
    "nahled bez tokenu",
  );
  sdk.nastav(navratProd, null);
  sdk.vycisti();
  over(sit.put("na-kole/dokument.json", "x", nahledSoukrome) === navratProd, "nahled soukromy navrat");
  const poNahledu = sdk.precti()[0]?.args[2] as { token?: string; storeId?: string; oidcToken?: string };
  over(
    poNahledu?.token === undefined && poNahledu?.storeId === TEST_STORE && poNahledu?.oidcToken === OIDC,
    "nahled doplni testovaci uloziste",
  );
  delete process.env.BLOB_READ_WRITE_TOKEN;
  } catch (chyba) {
    const text = chyba instanceof Error ? chyba.message : "neznama";
    selhani.push("vyjimka " + text);
  } finally {
    smazPristupy();
  }

  const neocekavane = (svet.__BRANA_SIT_POCET ?? 0) - 2;
  const socketNavic = socketPojistka.pocet() - 1;
  console.log("SIT-NEOCEKAVANE=" + String(neocekavane));
  console.log("SOCKET-NEOCEKAVANE=" + String(socketNavic));
  console.log("KONTROLY=" + String(kontroly));
  if (neocekavane !== 0) selhani.push("neocekavana sit");
  if (socketNavic !== 0) selhani.push("neocekavany socket");
  if (najdiPristup()) selhani.push("pristup na konci");

  const puvodni = await spustPuvodni();
  const puvodniOk = puvodni.vystup.split(/\r?\n/).filter((radek) => radek.startsWith("OK ")).length;
  console.log("PUVODNI-EXIT=" + String(puvodni.kod));
  console.log("PUVODNI-OK=" + String(puvodniOk));
  const zaver = puvodni.vystup.split(/\r?\n/).find((radek) => radek.startsWith("Všechny kontroly prošly"));
  if (zaver) console.log("PUVODNI-" + zaver);
  if (puvodni.kod !== 0) {
    selhani.push("puvodni test");
    if (puvodni.vystup.trim()) console.log(puvodni.vystup.trim());
    if (puvodni.chyba.trim()) console.log(puvodni.chyba.trim());
  }

  if (selhani.length > 0) {
    for (const polozka of selhani) console.log("SELHALO " + polozka);
    process.exit(1);
  }
  console.log("VSECHNY KONTROLY PROSLY");
}

await hlavni();
