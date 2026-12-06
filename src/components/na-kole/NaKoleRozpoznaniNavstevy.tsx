"use client";

import { useEffect } from "react";

/**
 * Po vykreslení stránky. Nic nevykresluje a na obsah nečeká.
 * Mimo testovací náhled se komponenta vůbec nepřidá.
 */
export function NaKoleRozpoznaniNavstevy() {
  useEffect(() => {
    let zrusit = false;
    let uklid = () => {};

    void import("@/lib/na-kole/analytika/odeslani").then((modul) => {
      if (zrusit) return;
      uklid = modul.spustitMereniNavstevyNaKole();
    });

    return () => {
      zrusit = true;
      uklid();
    };
  }, []);

  return null;
}
