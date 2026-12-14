"use client";

import { useState } from "react";
import { nahratTrebonFacebookNahledAkce } from "@/app/admin/actions";

type HotovyOdkaz = {
  odkaz: string;
  nahledUrl: string;
};

/** Samostatné nahrání vlastní facebookové karty. Dílna ani galerie se nemění. */
export function TrebonAdminFacebook() {
  const [soubor, setSoubor] = useState<File | null>(null);
  const [probiha, setProbiha] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  const [hotovo, setHotovo] = useState<HotovyOdkaz | null>(null);
  const [hlaska, setHlaska] = useState<string | null>(null);

  const nahrat = async () => {
    if (!soubor || probiha) return;

    setProbiha(true);
    setChyba(null);
    setHotovo(null);
    setHlaska(null);

    try {
      const vysledek = await nahratTrebonFacebookNahledAkce(soubor);
      if (!vysledek.uspech) {
        setChyba(vysledek.chyba);
        return;
      }
      setHotovo({
        odkaz: vysledek.odkaz,
        nahledUrl: vysledek.nahledUrl,
      });
    } catch {
      setChyba("Obrázek se nepodařilo nahrát. Odkaz nebyl vytvořen.");
    } finally {
      setProbiha(false);
    }
  };

  const kopirovat = async () => {
    if (!hotovo) return;
    setHlaska(null);
    try {
      await navigator.clipboard.writeText(hotovo.odkaz);
      setHlaska("Odkaz zkopírován");
    } catch {
      setHlaska("Odkaz se nepodařilo zkopírovat do schránky.");
    }
  };

  return (
    <section className="space-y-4 border border-text-velmiJemny/20 p-4">
      <h2 className="text-sm font-light text-text-jemny">Facebook</h2>
      <p className="text-xs font-light text-text-velmiJemny">Nahrát obrázek</p>

      <div className="space-y-2">
        <label className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center border border-text-velmiJemny/30 px-3 text-sm text-text sm:w-auto">
          Vybrat soubor
          <input
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            disabled={probiha}
            className="sr-only"
            onChange={(udalost) => {
              setSoubor(udalost.target.files?.[0] ?? null);
              setHotovo(null);
              setChyba(null);
              setHlaska(null);
            }}
          />
        </label>
        {soubor ? (
          <p className="break-all text-xs text-text-velmiJemny">{soubor.name}</p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => void nahrat()}
        disabled={!soubor || probiha}
        className="tlacitko-klidne min-h-11 w-full disabled:opacity-30 sm:w-auto"
      >
        {probiha ? "Nahrávám…" : "Nahrát obrázek"}
      </button>

      {chyba ? (
        <p className="text-xs text-red-400" role="alert">
          {chyba}
        </p>
      ) : null}

      {hotovo ? (
        <div className="space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={hotovo.nahledUrl}
            alt="Náhled nahraného obrázku pro Facebook"
            className="h-auto w-full max-w-full object-contain"
          />
          <p className="break-all text-xs text-text-velmiJemny">{hotovo.odkaz}</p>
          <button
            type="button"
            onClick={() => void kopirovat()}
            className="tlacitko-klidne min-h-11 w-full sm:w-auto"
          >
            Odkaz pro Facebook
          </button>
          {hlaska ? <p className="text-xs font-light text-text-jemny">{hlaska}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
