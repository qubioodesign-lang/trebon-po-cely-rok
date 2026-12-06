import React from "react";
import Link from "next/link";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import type { RadekPozornosti } from "@/lib/na-kole/pozornost/zobrazeni";

const BARVY = {
  1: "#3f7d4e",
  2: "#c4922a",
  3: "#cf9168",
} as const;

function adresaDetailu(id: string): string {
  return `${naKoleAdminCesta(`sprava/mista/${id}`)}?navrat=pozornost`;
}

export function SeznamPozornosti({ radky }: { radky: readonly RadekPozornosti[] }) {
  return (
    <section className="min-w-0" aria-labelledby="na-kole-admin-pozornost">
      <h2 id="na-kole-admin-pozornost" className="brana-nadpis-sekce">
        Pozornost
        <span className="ml-2 font-light text-text-jemny">{radky.length}</span>
      </h2>

      {radky.length === 0 ? (
        <p className="mt-3 text-sm text-text-jemny">Nic nevyžaduje pozornost.</p>
      ) : (
        <ul className="mt-2 w-full min-w-0 max-w-[600px] divide-y divide-text-velmiJemny/15">
          {radky.map((radek) => (
            <li key={radek.id} id={`misto-${radek.id}`} className="scroll-mt-28">
              <Link
                href={adresaDetailu(radek.id)}
                className={`flex min-h-11 min-w-0 items-start gap-2 py-1 ${
                  radek.verejne ? "" : "text-text-jemny nk-misto-skryte"
                }`}
              >
                <span
                  className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: BARVY[radek.kategorieNarocnosti] }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate text-sm ${radek.verejne ? "text-text" : "text-text-jemny"}`}
                  >
                    {radek.veVyberu ? (
                      <span aria-label="ve Výběru" className="mr-1">
                        ★
                      </span>
                    ) : null}
                    {radek.nazev}
                    {radek.interniLokalita ? (
                      <span className="font-light text-text-jemny"> · {radek.interniLokalita}</span>
                    ) : null}
                  </span>
                  {radek.duvody.map((duvod, index) => (
                    <span
                      key={`${index}-${duvod}`}
                      className="block min-w-0 text-sm text-text-jemny [overflow-wrap:anywhere]"
                    >
                      {duvod}
                    </span>
                  ))}
                </span>
                {radek.verejne ? null : (
                  <span className="mt-0.5 shrink-0 text-sm text-text-jemny">Skryté</span>
                )}
                <span className="mt-0.5 shrink-0 text-sm text-text-velmiJemny" aria-hidden>
                  ›
                </span>
              </Link>
              {radek.zdroje.length === 0 ? null : (
                <div className={radek.verejne ? "nk-misto-zdroje" : "nk-misto-zdroje nk-misto-skryte"}>
                  {radek.zdroje.map((zdroj) => (
                    <a
                      key={zdroj.id}
                      href={zdroj.odkaz}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nk-misto-zdroj"
                    >
                      {zdroj.nazev}
                    </a>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
