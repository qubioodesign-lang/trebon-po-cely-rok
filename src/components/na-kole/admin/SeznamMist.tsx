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

const TLACITKO =
  "inline-flex min-h-11 items-center rounded-sm border border-text-velmiJemny/30 px-3 text-sm text-text-jemny";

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
    <section className="min-w-0" aria-labelledby="na-kole-admin-mista">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="na-kole-admin-mista" className="brana-nadpis-sekce">
          Místa
          <span className="ml-2 font-light text-text-jemny">{mista.length}</span>
        </h2>
        <Link href={noveHref} className={TLACITKO}>
          Přidat místo
        </Link>
      </div>

      {hlaska ? <p className="mt-1 text-sm text-text">{hlaska}</p> : null}

      <input
        type="search"
        value={hledani}
        aria-label="Hledat podle názvu nebo místopisu"
        placeholder="Název nebo místopis"
        onChange={(udalost) => setHledani(udalost.target.value)}
        className="mt-2 min-h-11 w-full border border-text-velmiJemny/25 bg-transparent px-2 text-base text-text outline-none focus:border-text-jemny/50"
      />

      {zobrazena.length === 0 ? (
        <p className="mt-3 text-sm text-text-jemny">
          {mista.length === 0 ? "Zatím tu není žádné místo." : "Nic nevyhovuje hledání."}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-text-velmiJemny/15">
          {zobrazena.map((misto) => (
            <li key={misto.id} id={`misto-${misto.id}`} className="scroll-mt-28">
              <Link
                href={adresaMista(misto.id, hledani)}
                className={`flex min-h-11 min-w-0 items-center gap-2 py-1 ${
                  misto.verejne ? "" : "text-text-jemny"
                }`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: BARVY[misto.kategorieNarocnosti] }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${misto.verejne ? "text-text" : "text-text-jemny"}`}>
                    {misto.vyber.zarazeno ? (
                      <span aria-label="ve Výběru" className="mr-1">
                        ★
                      </span>
                    ) : null}
                    {misto.nazev}
                    {misto.mistopis ? (
                      <span className="font-light text-text-jemny"> · {misto.mistopis}</span>
                    ) : null}
                    <span className="sr-only">
                      {`, náročnost ${misto.kategorieNarocnosti}, ${NAROCNOST[misto.kategorieNarocnosti]}`}
                    </span>
                  </span>
                </span>
                {misto.verejne ? null : (
                  <span className="shrink-0 text-sm text-text-jemny">Skryté</span>
                )}
                <span className="shrink-0 text-sm text-text-velmiJemny" aria-hidden>
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
