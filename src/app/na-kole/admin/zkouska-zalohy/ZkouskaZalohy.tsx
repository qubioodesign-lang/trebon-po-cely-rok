"use client";

import { useRef, useState } from "react";
import type { VysledekZkouskyZalohyNaKole } from "@/lib/na-kole/zaloha/zkouska";
import { spustitZkouskuZalohyAkce } from "./actions";

const POPISY = {
  prosel: "Prošel",
  selhaniPredZapisem: "Selhání před zápisem",
  nepotvrzeno: "Nepotvrzený výsledek",
  neshoda: "Ověření nesedí",
  zastaveno: "Zastaveno",
} as const;

export function ZkouskaZalohy() {
  const bezi = useRef(false);
  const [probiha, setProbiha] = useState(false);
  const [uzBehlo, setUzBehlo] = useState(false);
  const [vysledek, setVysledek] = useState<VysledekZkouskyZalohyNaKole | null>(null);
  const [chyba, setChyba] = useState("");

  const spustit = async () => {
    if (bezi.current || uzBehlo) return;
    bezi.current = true;
    setChyba("");
    setProbiha(true);
    try {
      setVysledek(await spustitZkouskuZalohyAkce());
      setUzBehlo(true);
    } catch {
      setChyba(
        "Zkouška se nedokončila a výsledek není jasný. Stránku nenačítejte znovu a zkoušku nespouštějte. Pošlete mi tuto hlášku.",
      );
      setUzBehlo(true);
    } finally {
      setProbiha(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-6 py-10">
      <h1 className="text-lg font-light text-text">Zkouška zálohování</h1>
      <p className="text-sm leading-6 text-text">
        Založí se dvě fiktivní místa, uloží se jejich záloha, soubor se stáhne a znovu
        načte, část údajů se změní a původní záloha se obnoví. Bezpečnostní záloha vznikne
        sama při obnově. Na konci se zkušební místa a zálohy uklidí. Když už dokument
        nějaké místo obsahuje, zkouška nic nezapíše.
      </p>
      <button
        type="button"
        className="tlacitko-klidne"
        disabled={probiha || uzBehlo}
        onClick={spustit}
      >
        {probiha ? "Zkouška probíhá…" : "Spustit zkoušku"}
      </button>
      {chyba ? <p className="text-sm text-text">{chyba}</p> : null}
      {vysledek ? (
        <div className="space-y-3 text-sm leading-6 text-text">
          <p>{vysledek.zaver}</p>
          <p>{vysledek.skutecnyStav}</p>
          {vysledek.vysledek === "nepotvrzeno" ? (
            <p>Stránku znovu nenačítejte a zkoušku nespouštějte. Pošlete mi celý výsledek.</p>
          ) : null}
          {vysledek.kroky.length > 0 ? (
            <ol className="list-decimal space-y-2 pl-5">
              {vysledek.kroky.map((krok, index) => (
                <li key={`${krok.nazev}-${index}`}>
                  {krok.nazev}: {POPISY[krok.stav]}. {krok.poznamka}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
