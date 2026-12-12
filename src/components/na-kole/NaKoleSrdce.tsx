"use client";

import { useCallback, useEffect, useRef, useState, type AnimationEvent } from "react";
import { formatovatPocetSrdciNaKole } from "@/lib/na-kole/spolecne-udaje";
import {
  pocetPoChybeZapisuSrdce,
  rozhodnoutKlepnutiSrdce,
} from "@/lib/na-kole/srdce-klepnuti";

/** Záloha, kdyby animationend nepřišel. Stejná délka jako u kulturního srdíčka. */
const NA_KOLE_SRDCE_ZAMEK_MS = 1100;

export function NaKoleSrdce({ pocet }: { pocet: number | null }) {
  const srdceRef = useRef<SVGSVGElement>(null);
  const beziRef = useRef(false);
  const casovacRef = useRef<number | null>(null);
  const zapocitanoRef = useRef(false);
  const zivyRef = useRef(true);
  const [zobrazenyPocet, setZobrazenyPocet] = useState(pocet);

  const uvolnitPulz = useCallback(() => {
    if (casovacRef.current !== null) {
      window.clearTimeout(casovacRef.current);
      casovacRef.current = null;
    }
    srdceRef.current?.classList.remove("na-kole-srdce-pulz");
    beziRef.current = false;
  }, []);

  useEffect(
    () => () => {
      zivyRef.current = false;
      uvolnitPulz();
    },
    [uvolnitPulz],
  );

  const spustitPulz = () => {
    const srdce = srdceRef.current;
    if (!srdce || beziRef.current) return;
    beziRef.current = true;
    srdce.classList.add("na-kole-srdce-pulz");
    casovacRef.current = window.setTimeout(uvolnitPulz, NA_KOLE_SRDCE_ZAMEK_MS);
  };

  const poAnimaci = (event: AnimationEvent<SVGSVGElement>) => {
    if (
      event.animationName !== "na-kole-srdce-pulz" &&
      event.animationName !== "na-kole-srdce-barva"
    ) {
      return;
    }
    if (event.target !== srdceRef.current?.querySelector("path")) return;
    uvolnitPulz();
  };

  const priKliknuti = () => {
    spustitPulz();
    const rozhodnuti = rozhodnoutKlepnutiSrdce(zobrazenyPocet, zapocitanoRef.current);
    if (!rozhodnuti.zapis) return;

    zapocitanoRef.current = true;
    setZobrazenyPocet(rozhodnuti.zobrazeny);

    void fetch("/api/brana/vztah", { method: "POST" })
      .then((odpoved) => {
        if (!odpoved.ok) throw new Error("zapis");
      })
      .catch(() => {
        if (zivyRef.current) {
          setZobrazenyPocet(pocetPoChybeZapisuSrdce(rozhodnuti.pred));
        }
      });
  };

  return (
    <span className="na-kole-orientace-vztah">
      <button
        type="button"
        className="na-kole-orientace-srdce-tlacitko"
        aria-label="Třeboň v srdci"
        onClick={priKliknuti}
      >
        <span className="na-kole-orientace-vztah-text">Třeboň v</span>
        <svg
          ref={srdceRef}
          className="na-kole-orientace-srdce"
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
          onAnimationEnd={poAnimaci}
        >
          <path
            d="M12 19.6s-6.6-4.1-6.6-8.2C5.4 8.6 7.2 7 9.1 7c1.2 0 2.2.6 2.9 1.6.7-1 1.7-1.6 2.9-1.6 1.9 0 3.7 1.6 3.7 4.4 0 4.1-6.6 8.2-6.6 8.2z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.253"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {zobrazenyPocet === null ? null : (
        <span className="na-kole-orientace-pocet">
          {formatovatPocetSrdciNaKole(zobrazenyPocet)}
        </span>
      )}
    </span>
  );
}
