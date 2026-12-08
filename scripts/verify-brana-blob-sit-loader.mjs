import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { register } from "node:module";
import { isMainThread } from "node:worker_threads";
import { fileURLToPath, pathToFileURL } from "node:url";

const koren = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const napodobenina = pathToFileURL(
  path.join(koren, "scripts", "verify-brana-blob-sit-napodobenina.mjs"),
).href;

function jeBlob(specifier) {
  if (specifier === "@vercel/blob") return true;
  const text = specifier.replaceAll("\\", "/");
  if (!text.includes("/node_modules/@vercel/blob/")) return false;
  return !text.includes("/node_modules/@vercel/blob/dist/index.js");
}

function jeUndici(specifier) {
  return specifier === "undici" || specifier.startsWith("undici/");
}

function doplnTypescript(specifier, context) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) return null;
  if (path.extname(specifier)) return null;
  if (!context.parentURL) return null;
  let rodic;
  try {
    rodic = fileURLToPath(context.parentURL);
  } catch {
    return null;
  }
  const zaklad = path.resolve(path.dirname(rodic), specifier);
  for (const pripona of [".ts", ".tsx"]) {
    const soubor = zaklad + pripona;
    if (fs.existsSync(soubor)) return pathToFileURL(soubor).href;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (jeBlob(specifier) || jeUndici(specifier)) {
    return {
      format: "module",
      shortCircuit: true,
      url: napodobenina,
    };
  }
  if (specifier.startsWith("@/")) {
    const relativni = specifier.slice(2);
    const soubor = path.join(koren, "src", relativni.endsWith(".ts") ? relativni : relativni + ".ts");
    return {
      format: "module",
      shortCircuit: true,
      url: pathToFileURL(soubor).href,
    };
  }
  const typescript = doplnTypescript(specifier, context);
  if (typescript) {
    return {
      format: "module",
      shortCircuit: true,
      url: typescript,
    };
  }
  return nextResolve(specifier, context);
}

function nainstalujSocket() {
  let pocet = 0;
  const zablokuj = () => {
    pocet += 1;
    throw new Error("SIT-SOCKET");
  };
  const connect = function connect() {
    zablokuj();
  };
  net.Socket.prototype.connect = connect;
  net.connect = zablokuj;
  net.createConnection = zablokuj;
  tls.connect = zablokuj;
  dns.lookup = (...args) => {
    pocet += 1;
    const cb = args.find((polozka) => typeof polozka === "function");
    const chyba = new Error("SIT-SOCKET");
    if (typeof cb === "function") {
      cb(chyba);
      return;
    }
    throw chyba;
  };
  http.request = zablokuj;
  http.get = zablokuj;
  https.request = zablokuj;
  https.get = zablokuj;
  return {
    connect,
    pocet: () => pocet,
  };
}

function jePuvodniVstup() {
  const vstup = (process.argv[1] ?? "").replaceAll("\\", "/");
  return vstup.endsWith("/scripts/verify-na-kole-pojistka-blob.ts");
}

if (isMainThread && jePuvodniVstup()) {
  const pojistka = nainstalujSocket();
  if (net.Socket.prototype.connect !== pojistka.connect) {
    console.log("BEZPECNOST-NEOVERENA socket-identita");
    process.exit(2);
  }
  const socket = new net.Socket();
  try {
    if (socket.connect !== pojistka.connect) {
      console.log("BEZPECNOST-NEOVERENA socket-instance");
      process.exit(2);
    }
    socket.connect(9, "0.0.0.0");
    console.log("BEZPECNOST-NEOVERENA socket-nevyhodil");
    process.exit(2);
  } catch (chyba) {
    if (!(chyba instanceof Error) || chyba.message !== "SIT-SOCKET") {
      console.log("BEZPECNOST-NEOVERENA socket-jina");
      process.exit(2);
    }
  } finally {
    socket.destroy();
  }
  if (pojistka.pocet() !== 1) {
    console.log("BEZPECNOST-NEOVERENA socket-pocet");
    process.exit(2);
  }
  console.log("POJISTKA-SOCKET=1");
  process.on("beforeExit", (kod) => {
    const navic = pojistka.pocet() - 1;
    console.log("SOCKET-NEOCEKAVANE=" + String(navic));
    if (navic !== 0 && kod === 0) process.exitCode = 1;
  });
  await register(import.meta.url, import.meta.url);
}
