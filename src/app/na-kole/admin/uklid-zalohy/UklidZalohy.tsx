"use client";

import { useRef, useState } from "react";
import { ID_BEZPECNOSTNI_ZALOHY_UKLIDU } from "@/lib/na-kole/zaloha/obalka";
import type { VysledekUkliduZalohy } from "@/lib/na-kole/zaloha/uklid";
import { spustitUklidZalohyAkce } from "./actions";

const POPISY = {
  prosel: "Prošel",
  selhaniPredZapisem: "Smazání neproběhlo",
  nepotvrzeno: "Nepotvrzený výsledek",
  neshoda: "Ověření nesedí",
  zastaveno: "Zastaveno",
} as const;

export function UklidZalohy() {
  const bezi = useRef(false);
  const [probiha, setProbiha] = useState(false);
  const [uzBehlo, setUzBehlo] = useState(false);
  const [vysledek, setVysledek] = useState<VysledekUkliduZalohy | null>(null);
  const [chyba, setChyba] = useState("");

  const spustit = async () => {
    if (bezi.current || uzBehlo) return;
    bezi.current = true;
    setChyba("");
    setProbiha(true);
    try {
      setVysledek(await spustitUklidZalohyAkce());
      setUzBehlo(true);
    } catch {
      setChyba(
        "Úklid se nedokončil a výsledek není jasný. Stránku nenačítejte znovu a tlačítko nespouštějte. Pošlete mi tuto hlášku.",
      );
      setUzBehlo(true);
    } finally {
      setProbiha(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-6 py-10">
      <h1 className="text-lg font-light text-text">Úklid zkušební zálohy</h1>
      <p className="text-sm leading-6 text-text">
        Odstraní se jen záloha {ID_BEZPECNOSTNI_ZALOHY_UKLIDU}. Nejdřív se znovu ověří její
        obsah: má v ní být jen změněný rybník a hájenka v ní být nemá. Živý dokument se
        nemění. Jiná záloha se nesmaže.
      </p>
      <button
        type="button"
        className="tlacitko-klidne"
        disabled={probiha || uzBehlo}
        onClick={spustit}
      >
        {probiha ? "Úklid probíhá…" : "Odstranit zkušební zálohu"}
      </button>
      {chyba ? <p className="text-sm text-text">{chyba}</p> : null}
      {vysledek ? (
        <div className="space-y-3 text-sm leading-6 text-text">
          <p>{vysledek.zaver}</p>
          <p>{vysledek.skutecnyStav}</p>
          {vysledek.vysledek === "nepotvrzeno" ? (
            <p>Stránku znovu nenačítejte a tlačítko nespouštějte. Pošlete mi celý výsledek.</p>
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
