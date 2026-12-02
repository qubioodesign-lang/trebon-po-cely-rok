"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { filtrovatMista, seraditMistaAbecedne } from "@/lib/na-kole/admin/mista";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import type { NaKoleMisto } from "@/lib/na-kole/model";

const BARVY = {
  1: "#3f7d4e",
  2: "#c4922a",
  3: "#cf9168",
} as const;

const NAROCNOST = {
  1: "spolehlivý zdroj",
  2: "nepravidelný zdroj",
  3: "vlastní zjišťování",
} as const;

type SeznamMistProps = {
  mista: readonly NaKoleMisto[];
  pocatecniHledani: string;
  hlaska: string | null;
};

function adresaMista(id: string, hledani: string): string {
  const zaklad = naKoleAdminCesta(`sprava/mista/${id}`);
  const dotaz = hledani.trim();
  return dotaz === "" ? zaklad : `${zaklad}?q=${encodeURIComponent(dotaz)}`;
}

export function SeznamMist({ mista, pocatecniHledani, hlaska }: SeznamMistProps) {
  const [hledani, setHledani] = useState(pocatecniHledani);
  const serazena = useMemo(() => seraditMistaAbecedne(mista), [mista]);
  const zobrazena = useMemo(
    () => filtrovatMista(serazena, hledani),
    [serazena, hledani],
  );
  const dotaz = hledani.trim();
  const noveHref =
    dotaz === ""
      ? naKoleAdminCesta("sprava/mista/nove")
      : `${naKoleAdminCesta("sprava/mista/nove")}?q=${encodeURIComponent(dotaz)}`;

  return (
    <section className="min-w-0 space-y-6" aria-labelledby="na-kole-admin-mista">
      <header className="space-y-3">
        <h2 id="na-kole-admin-mista" className="brana-nadpis-sekce">
          Místa
        </h2>
        <p className="brana-text-jemny">Evidovaná místa: {mista.length}</p>
        {hlaska ? <p className="text-sm text-text">{hlaska}</p> : null}
        <Link href={noveHref} className="tlacitko-klidne">
          Přidat místo
        </Link>
      </header>

      <label className="block space-y-2 text-sm text-text">
        <span>Hledat podle názvu nebo místopisu</span>
        <input
          type="search"
          value={hledani}
          onChange={(udalost) => setHledani(udalost.target.value)}
          className="min-h-11 w-full border border-text-velmiJemny/25 bg-transparent px-3 text-base text-text outline-none focus:border-text-jemny/50"
        />
      </label>

      <p className="brana-text-velmi-jemny">
        Náročnost správy: 1 {NAROCNOST[1]}, 2 {NAROCNOST[2]}, 3 {NAROCNOST[3]}.
      </p>

      {zobrazena.length === 0 ? (
        <p className="brana-text-jemny">
          {mista.length === 0 ? "Zatím tu není žádné místo." : "Nic nevyhovuje hledání."}
        </p>
      ) : (
        <ul className="divide-y divide-text-velmiJemny/15 border-y border-text-velmiJemny/15">
          {zobrazena.map((misto) => (
            <li key={misto.id} id={`misto-${misto.id}`} className="scroll-mt-40">
              <Link
                href={adresaMista(misto.id, hledani)}
                className="flex min-h-11 min-w-0 items-start gap-3 py-3"
              >
                <span
                  className="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: BARVY[misto.kategorieNarocnosti] }}
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-text">
                    {misto.nazev}
                    <span className="sr-only">
                      {`, náročnost ${misto.kategorieNarocnosti}, ${NAROCNOST[misto.kategorieNarocnosti]}`}
                    </span>
                  </span>
                  {misto.mistopis ? (
                    <span className="block text-sm font-light text-text-jemny">
                      {misto.mistopis}
                    </span>
                  ) : null}
                  <span className="mt-1 block text-sm font-light text-text-jemny">
                    {misto.vyber.zarazeno ? "ve Výběru" : "mimo Výběr"}
                    {misto.verejne ? "" : " · skryté"}
                  </span>
                  <span className="mt-2 block text-sm font-light text-text-velmiJemny">
                    Provoz
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
