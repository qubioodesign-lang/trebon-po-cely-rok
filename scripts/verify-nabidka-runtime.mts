/**
 * Běh skutečné komponenty prolnutí: časná nabídka, replay a výměna položky.
 * Spuštění z kořene projektu, happy-dom je mimo repozitář:
 * $env:NODE_PATH = "$env:TEMP\trebon-happy-dom\node_modules"
 * npx tsx scripts/verify-nabidka-runtime.mts
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const happyDomCesta = process.env.HAPPY_DOM_PATH;
if (!happyDomCesta) {
  throw new Error("Chybí HAPPY_DOM_PATH");
}
const { Window } = require(happyDomCesta) as typeof import("happy-dom");
import React, { createElement, useState } from "react";

(globalThis as { React?: typeof React }).React = React;
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ZobrazeniProlnuti } from "../src/components/ZobrazeniProlnuti";
import type { ProlnutiOvladani } from "../src/components/SipkaPrehratProlnuti";
import type { PolozkaVerejna, ProlnutiCasovaniNastaveni } from "../src/types";

const DELKA_MS = 2_020;
const CEKANI_MS = 20;
const casovani: ProlnutiCasovaniNastaveni = {
  cekaniPredStartemMs: CEKANI_MS,
  delkaProlnutiMs: DELKA_MS,
  prekrytiProlnutiMs: 0,
  nastupPoslednihoSnimkuMs: 1_500,
  prodlevaPredPoslednimKrokemMs: 1_500,
  replayZpozdeniMs: 1,
  replayFadeMs: 800,
};
const PRODLEVA_MS = Math.max(80, DELKA_MS + 80);
const NABIDKA_MS = PRODLEVA_MS - 2_000;

function chyba(text: string): never {
  throw new Error(text);
}

function cekat(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function polozka(id: string): PolozkaVerejna {
  return {
    id,
    typ: "prolnuti",
    popis: "zkouška",
    urls: ["https://example.test/a.jpg", "https://example.test/b.jpg"],
  };
}

function Obal({
  id,
  onOvladani,
}: {
  id: string;
  onOvladani: (ovladani: ProlnutiOvladani | null) => void;
}) {
  const [aktualniId, setAktualniId] = useState(id);
  return createElement(
    "div",
    null,
    createElement(ZobrazeniProlnuti, {
      polozka: polozka(aktualniId),
      jeAktivni: true,
      casovani,
      onProlnutiOvladani: onOvladani,
    }),
    createElement("button", {
      id: "dalsi",
      onClick: () => setAktualniId("dalsi-polozka"),
    })
  );
}

async function namontovat(reducedMotion: boolean): Promise<{
  window: Window;
  root: Root;
  ovladani: () => ProlnutiOvladani | null;
  odpojit: () => Promise<void>;
}> {
  const okno = new Window({ url: "http://localhost/zkouska" });
  const proto = okno.HTMLImageElement.prototype;
  Object.defineProperty(proto, "complete", { configurable: true, get: () => true });
  Object.defineProperty(proto, "naturalWidth", { configurable: true, get: () => 40 });
  Object.defineProperty(proto, "offsetHeight", { configurable: true, get: () => 20 });
  okno.matchMedia = ((query: string) => ({
    matches: reducedMotion && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
    onchange: null,
  })) as typeof window.matchMedia;

  const g = globalThis as typeof globalThis & {
    window: Window;
    document: Document;
    HTMLElement: typeof HTMLElement;
    HTMLImageElement: typeof HTMLImageElement;
    Node: typeof Node;
    navigator: Navigator;
    requestAnimationFrame: typeof requestAnimationFrame;
    cancelAnimationFrame: typeof cancelAnimationFrame;
    getComputedStyle: typeof getComputedStyle;
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };
  g.window = okno;
  g.document = okno.document as unknown as Document;
  g.HTMLElement = okno.HTMLElement as unknown as typeof HTMLElement;
  g.HTMLImageElement = okno.HTMLImageElement as unknown as typeof HTMLImageElement;
  g.Node = okno.Node as unknown as typeof Node;
  g.requestAnimationFrame = okno.requestAnimationFrame.bind(okno);
  g.cancelAnimationFrame = okno.cancelAnimationFrame.bind(okno);
  g.getComputedStyle = okno.getComputedStyle.bind(okno) as typeof getComputedStyle;
  g.IS_REACT_ACT_ENVIRONMENT = true;

  let posledni: ProlnutiOvladani | null = null;
  const host = okno.document.createElement("div");
  okno.document.body.appendChild(host);
  const root = createRoot(host as unknown as HTMLElement);
  await act(async () => {
    root.render(
      createElement(Obal, {
        id: "prvni",
        onOvladani: (dalsi) => {
          posledni = dalsi;
        },
      })
    );
  });

  return {
    window: okno,
    root,
    ovladani: () => posledni,
    odpojit: async () => {
      await act(async () => {
        root.unmount();
      });
      await okno.happyDOM.abort();
      okno.close();
    },
  };
}

const beh = await namontovat(false);
try {
  await cekat(CEKANI_MS + NABIDKA_MS + 40);
  const poNabidce = beh.ovladani();
  if (!poNabidce?.nabidkaCasna || poNabidce.faze !== "prolinuti") {
    chyba(
      `po ${CEKANI_MS + NABIDKA_MS} ms má být časná nabídka ve fázi prolinani, je ${JSON.stringify(poNabidce && { nabidka: poNabidce.nabidkaCasna, faze: poNabidce.faze })}`
    );
  }
  const skryte = [...beh.window.document.querySelectorAll("img")].filter(
    (img) => (img as HTMLImageElement).style.visibility === "hidden"
  );
  if (skryte.length > 0) {
    chyba("časná nabídka nesmí skrýt odcházející snímek");
  }

  await act(async () => {
    poNabidce.prehratZnovu();
  });
  await cekat(10);
  const poReplay = beh.ovladani();
  if (poReplay?.nabidkaCasna || poReplay?.zobrazitSipku || poReplay?.faze === "dokonceno") {
    chyba("předčasný replay musí hned skrýt nabídku a šipku");
  }

  await cekat(CEKANI_MS + NABIDKA_MS + 40);
  const druhe = beh.ovladani();
  if (!druhe?.nabidkaCasna || druhe.faze !== "prolinuti") {
    chyba("opakovaný replay má znovu ukázat nabídku ještě před dokončením");
  }

  await act(async () => {
    beh.window.document.getElementById("dalsi")?.dispatchEvent(new beh.window.MouseEvent("click", { bubbles: true }));
  });
  await cekat(10);
  const poPrechodu = beh.ovladani();
  if (poPrechodu?.nabidkaCasna || poPrechodu?.faze === "dokonceno") {
    chyba("přechod na další položku musí časnou nabídku hned zrušit");
  }

  await cekat(CEKANI_MS + NABIDKA_MS + 50);
  const novaNabidka = beh.ovladani();
  if (!novaNabidka?.nabidkaCasna || novaNabidka.faze !== "prolinuti") {
    chyba("nová položka má vlastní časnou nabídku a prolnutí ještě běží");
  }

  await cekat(PRODLEVA_MS - NABIDKA_MS + 60);
  const novaKonec = beh.ovladani();
  if (novaKonec?.faze !== "dokonceno") {
    chyba("nová položka má doběhnout vlastním časem dokončení");
  }
  const skryto = [...beh.window.document.querySelectorAll("img")].some(
    (img) => (img as HTMLImageElement).style.visibility === "hidden"
  );
  if (!skryto) {
    chyba("dokončení nové položky má skrýt odcházející snímek");
  }
} finally {
  await beh.odpojit();
}

const omezeny = await namontovat(true);
try {
  await cekat(40);
  const stav = omezeny.ovladani();
  if (stav?.nabidkaCasna) {
    chyba("omezený pohyb nesmí zapnout časnou nabídku");
  }
  if (stav?.faze !== "dokonceno") {
    chyba("omezený pohyb má hned fázi dokonceno");
  }
} finally {
  await omezeny.odpojit();
}

console.log("OK: komponenta drží nabídku 2000 ms před dokončením");
console.log("  předčasný replay, druhé přehrání i výměna položky ruší staré časovače");
console.log("  omezený pohyb časnou nabídku nezapíná");
