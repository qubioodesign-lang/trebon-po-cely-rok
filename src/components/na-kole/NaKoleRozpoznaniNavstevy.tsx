"use client";

import { useEffect } from "react";
import type { NaKolePohled } from "@/lib/na-kole/pohledy";

/**
 * Po vykreslení stránky. Nic nevykresluje a na obsah nečeká.
 * Mimo testovací náhled se komponenta vůbec nepřidá.
 */
export function NaKoleRozpoznaniNavstevy({ pohled }: { pohled: NaKolePohled }) {
  useEffect(() => {
    let zrusit = false;
    let uklid = () => {};

    void import("@/lib/na-kole/analytika/mereni").then((modul) => {
      if (zrusit) return;
      uklid = modul.spustitMereniNaKole(pohled);
    });

    return () => {
      zrusit = true;
      uklid();
    };
  }, [pohled]);

  return null;
}
