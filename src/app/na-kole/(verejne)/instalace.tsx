"use client";

import { useEffect, useState } from "react";
import { BranaFacebookInstalacniVrstva } from "@/components/brana/BranaFacebookInstalacniVrstva";
import { BranaIosInstalacniVrstva } from "@/components/brana/BranaIosInstalacniVrstva";
import { BranaRegistracePWA } from "@/components/brana/BranaRegistracePWA";
import { BranaVyzvaPlocha } from "@/components/brana/BranaVyzvaPlocha";
import {
  dalsiZmenaDenniDobyVPraze,
  jeNocniRezimVPraze,
} from "@/lib/brana/cas";
import { BRANA_PWA_DEN_BARVA, BRANA_PWA_NOC_BARVA } from "@/lib/brana/konstanty";

const THEME_COLOR = "#FAF8F5";

/**
 * Existující instalace BRÁNY na veřejném NA KOLE.
 * Jen když ji vykreslí layout produkční subdomény.
 * Stav nabídky zůstává ve společném modulu, tahle vrstva ho neresetuje.
 */
export function VerejnaInstalaceNaKole() {
  const [nocRezim, setNocRezim] = useState(() => jeNocniRezimVPraze());

  useEffect(() => {
    const beh = { casovac: 0 };
    const naplanuj = () => {
      const dalsi = dalsiZmenaDenniDobyVPraze();
      const prodleva = Math.max(dalsi.getTime() - Date.now(), 0) + 50;
      beh.casovac = window.setTimeout(() => {
        setNocRezim(jeNocniRezimVPraze());
        naplanuj();
      }, prodleva);
    };

    naplanuj();
    return () => {
      window.clearTimeout(beh.casovac);
    };
  }, []);

  useEffect(() => {
    const podklad = nocRezim ? BRANA_PWA_NOC_BARVA : BRANA_PWA_DEN_BARVA;
    const html = document.documentElement;
    const body = document.body;
    const puvodniHtml = html.style.backgroundColor;
    const puvodniBody = body.style.backgroundColor;
    html.style.backgroundColor = podklad;
    body.style.backgroundColor = podklad;

    const meta = document.querySelector('meta[name="theme-color"]');
    const puvodniTheme = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", THEME_COLOR);

    return () => {
      html.style.backgroundColor = puvodniHtml;
      body.style.backgroundColor = puvodniBody;
      if (meta && puvodniTheme !== null) {
        meta.setAttribute("content", puvodniTheme);
      }
    };
  }, [nocRezim]);

  const podklad = nocRezim ? BRANA_PWA_NOC_BARVA : BRANA_PWA_DEN_BARVA;

  return (
    <>
      <div
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "env(safe-area-inset-top, 0px)",
          backgroundColor: podklad,
          zIndex: 2,
          pointerEvents: "none",
        }}
      />
      <BranaRegistracePWA />
      <BranaVyzvaPlocha nocRezim={nocRezim} />
      <BranaIosInstalacniVrstva nocRezim={nocRezim} />
      <BranaFacebookInstalacniVrstva nocRezim={nocRezim} />
    </>
  );
}
