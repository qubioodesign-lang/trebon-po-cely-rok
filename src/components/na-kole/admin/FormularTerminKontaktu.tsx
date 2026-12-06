"use client";

import React, { useRef, useState } from "react";
import { ulozitTerminKontaktuAkce } from "@/app/na-kole/admin/sprava/upozorneni/actions";
import { useOznaceniHodnoty } from "@/components/na-kole/admin/TydenniProvoz";
import { MESICE_KONTAKTU } from "@/lib/na-kole/upozorneni/typy";

export function FormularTerminKontaktu({
  den,
  mesic,
  etag,
}: {
  den: number;
  mesic: number;
  etag: string | null;
}) {
  const [denText, setDenText] = useState(String(den));
  const [mesicText, setMesicText] = useState(String(mesic));
  const [znacka, setZnacka] = useState(etag);
  const [hlaseni, setHlaseni] = useState<string | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [probiha, setProbiha] = useState(false);
  const bezi = useRef(false);
  const oznaceniDne = useOznaceniHodnoty();

  async function ulozit() {
    if (bezi.current) return;
    bezi.current = true;
    setProbiha(true);
    setChyba(null);
    setHlaseni(null);
    try {
      const vysledek = await ulozitTerminKontaktuAkce(denText, mesicText, znacka);
      if (vysledek.stav !== "ulozeno") {
        setChyba(vysledek.hlaska);
        return;
      }
      setDenText(String(vysledek.den));
      setMesicText(String(vysledek.mesic));
      setZnacka(vysledek.etag);
      setHlaseni(vysledek.hlaska);
    } catch {
      setChyba("Údaje se nepodařilo uložit. Nic nebylo přepsáno.");
    } finally {
      bezi.current = false;
      setProbiha(false);
    }
  }

  return (
    <form
      className="nk-skupina"
      onSubmit={(udalost) => {
        udalost.preventDefault();
        void ulozit();
      }}
    >
      <fieldset className="nk-pole-obal">
        <legend>Každoroční kontrola kontaktů</legend>
        <div className="nk-termin-rada">
          <label className="nk-pole-obal nk-termin-den">
            Den
            <input
              className="nk-pole"
              inputMode="numeric"
              autoComplete="off"
              value={denText}
              disabled={probiha}
              onChange={(udalost) => setDenText(udalost.target.value)}
              onFocus={oznaceniDne.onFocus}
              onMouseUp={oznaceniDne.onMouseUp}
              onBlur={oznaceniDne.onBlur}
            />
          </label>
          <label className="nk-pole-obal nk-termin-mesic">
            Měsíc
            <select
              className="nk-pole"
              value={mesicText}
              disabled={probiha}
              onChange={(udalost) => setMesicText(udalost.target.value)}
            >
              {MESICE_KONTAKTU.map((polozka) => (
                <option key={polozka.mesic} value={polozka.mesic}>
                  {polozka.nazev}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
      <button className="nk-tlacitko" type="submit" disabled={probiha}>
        Uložit
      </button>
      {hlaseni ? (
        <p className="text-sm text-text" role="status">
          {hlaseni}
        </p>
      ) : null}
      {chyba ? (
        <p className="nk-chyba" role="alert">
          {chyba}
        </p>
      ) : null}
    </form>
  );
}
