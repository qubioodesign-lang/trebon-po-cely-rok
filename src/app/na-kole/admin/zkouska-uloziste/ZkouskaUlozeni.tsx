"use client";

import { useState } from "react";
import { spustitZkouskuUlozeniAkce } from "./actions";
import type { VysledekZkouskyUlozeniNaKole } from "@/lib/na-kole/uloziste/zkouska";

export function ZkouskaUlozeni() {
  const [probiha, setProbiha] = useState(false);
  const [vysledek, setVysledek] = useState<VysledekZkouskyUlozeniNaKole | null>(null);
  const [chyba, setChyba] = useState("");

  const spustit = async () => {
    if (probiha) return;
    setChyba("");
    setProbiha(true);
    try {
      setVysledek(await spustitZkouskuUlozeniAkce());
    } catch {
      setChyba("Zkouška se nepodařila dokončit. Další pokus nespouštějte a pošlete mi tuto hlášku.");
    } finally {
      setProbiha(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-6 py-10">
      <h1 className="text-lg font-light text-text">Zkouška ukládání</h1>
      <p className="text-sm leading-6 text-text">
        Založí se fiktivní hájenka, ověří se, změní se jí sobotní provoz a pak se
        odstraní. Když už dokument nějaké místo obsahuje, zkouška nic nezapíše.
      </p>
      <button type="button" className="tlacitko-klidne" disabled={probiha} onClick={spustit}>
        {probiha ? "Zkouška probíhá…" : "Spustit zkoušku"}
      </button>
      {chyba ? <p className="text-sm text-text">{chyba}</p> : null}
      {vysledek ? (
        <div className="space-y-3 text-sm leading-6 text-text">
          <p>{vysledek.zaver}</p>
          <p>{vysledek.skutecnyStav}</p>
          {vysledek.kroky.length > 0 ? (
            <ol className="list-decimal space-y-2 pl-5">
              {vysledek.kroky.map((krok) => (
                <li key={krok.nazev}>
                  {krok.nazev}: {krok.poznamka}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
