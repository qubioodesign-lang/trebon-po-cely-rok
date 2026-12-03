"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { zmenitVyberAkce } from "@/app/na-kole/admin/sprava/vyber/actions";
import { UpozorneniHistorie } from "@/components/na-kole/admin/UpozorneniHistorie";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { seraditOstatni, seraditVyber, type NaKoleAkceVyberu } from "@/lib/na-kole/vyber";

type VyberMistProps = {
  mista: readonly NaKoleMisto[];
};

function RadekMista({
  misto,
  ceka,
  children,
}: {
  misto: NaKoleMisto;
  ceka: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex min-h-11 min-w-0 flex-wrap items-center gap-2 py-1">
      <span
        className={`min-w-0 flex-1 truncate text-sm ${misto.verejne ? "text-text" : "text-text-jemny"}`}
      >
        {misto.nazev}
        {misto.mistopis ? <span className="font-light"> · {misto.mistopis}</span> : null}
        {misto.verejne ? null : <span className="ml-2">Skryté</span>}
      </span>
      <span className={`nk-akce ${ceka ? "opacity-60" : ""}`}>{children}</span>
    </li>
  );
}

export function VyberMist({ mista }: VyberMistProps) {
  const router = useRouter();
  const chybaRef = useRef<HTMLParagraphElement>(null);
  const [ceka, spustit] = useTransition();
  const [hlaska, setHlaska] = useState<string | null>(null);
  const [upozorneni, setUpozorneni] = useState<string | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const vyber = seraditVyber(mista);
  const ostatni = seraditOstatni(mista);

  function zmenit(id: string, akce: NaKoleAkceVyberu) {
    spustit(async () => {
      const vysledek = await zmenitVyberAkce(id, akce);
      if (vysledek.stav === "ulozeno") {
        setChyba(null);
        setHlaska(vysledek.hlaska);
        setUpozorneni(vysledek.upozorneni);
        router.refresh();
        return;
      }
      setHlaska(null);
      setUpozorneni(null);
      setChyba(vysledek.hlaska);
      chybaRef.current?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <div className="min-w-0">
      {hlaska ? <p className="text-sm text-text">{hlaska}</p> : null}
      <UpozorneniHistorie text={upozorneni} />
      {chyba ? (
        <p ref={chybaRef} className="nk-chyba mt-2" role="alert">
          {chyba}
        </p>
      ) : null}

      <section className="mt-2" aria-labelledby="na-kole-admin-vyber">
        <h2 id="na-kole-admin-vyber" className="brana-nadpis-sekce">
          Výběr
          <span className="ml-2 font-light text-text-jemny">{vyber.length}</span>
        </h2>
        {vyber.length === 0 ? (
          <p className="mt-2 text-sm text-text-jemny">Ve Výběru zatím není žádné místo.</p>
        ) : (
          <ul className="mt-1 divide-y divide-text-velmiJemny/15">
            {vyber.map((misto, index) => (
              <RadekMista key={misto.id} misto={misto} ceka={ceka}>
                <button
                  type="button"
                  className="nk-tlacitko"
                  disabled={ceka || index === 0}
                  aria-label={`Posunout ${misto.nazev} nahoru`}
                  onClick={() => zmenit(misto.id, "nahoru")}
                >
                  Nahoru
                </button>
                <button
                  type="button"
                  className="nk-tlacitko"
                  disabled={ceka || index === vyber.length - 1}
                  aria-label={`Posunout ${misto.nazev} dolů`}
                  onClick={() => zmenit(misto.id, "dolu")}
                >
                  Dolů
                </button>
                <button
                  type="button"
                  className="nk-tlacitko"
                  disabled={ceka}
                  aria-label={`Odebrat ${misto.nazev} z Výběru`}
                  onClick={() => zmenit(misto.id, "odebrat")}
                >
                  Odebrat
                </button>
              </RadekMista>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-4" aria-labelledby="na-kole-admin-ostatni">
        <h2 id="na-kole-admin-ostatni" className="brana-nadpis-sekce">
          Ostatní místa
        </h2>
        {ostatni.length === 0 ? (
          <p className="mt-2 text-sm text-text-jemny">
            {mista.length === 0
              ? "Zatím tu není žádné místo."
              : "Všechna uložená místa jsou ve Výběru."}
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-text-velmiJemny/15">
            {ostatni.map((misto) => (
              <RadekMista key={misto.id} misto={misto} ceka={ceka}>
                <button
                  type="button"
                  className="nk-tlacitko"
                  disabled={ceka}
                  aria-label={`Zařadit ${misto.nazev} do Výběru`}
                  onClick={() => zmenit(misto.id, "zaradit")}
                >
                  Zařadit
                </button>
              </RadekMista>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
