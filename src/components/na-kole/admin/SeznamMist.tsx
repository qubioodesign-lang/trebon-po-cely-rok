"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { BranaDatum } from "@/lib/brana/cas";
import { UpozorneniHistorie } from "@/components/na-kole/admin/UpozorneniHistorie";
import {
  filtrovatMista,
  odkazZdrojeKOtevreni,
  seraditMistaAbecedne,
} from "@/lib/na-kole/admin/mista";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import { NA_KOLE_POHLEDY, type NaKolePohled } from "@/lib/na-kole/pohledy";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import { pocetNezjistenoDnes } from "@/lib/na-kole/pozornost/vypocet";
import { radkyPohledu } from "@/lib/na-kole/vyhodnoceni";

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
  pohled: NaKolePohled;
  dnes: BranaDatum;
  hlaska: string | null;
  upozorneni?: string | null;
};

function parametryNavratu(hledani: string, pohled: NaKolePohled): URLSearchParams {
  const parametry = new URLSearchParams();
  if (hledani.trim() !== "") parametry.set("q", hledani.trim());
  parametry.set("pohled", pohled);
  return parametry;
}

function adresaPohledu(pohled: NaKolePohled, hledani: string): string {
  return `${naKoleAdminCesta("sprava/mista")}?${parametryNavratu(hledani, pohled).toString()}`;
}

function adresaMista(id: string, hledani: string, pohled: NaKolePohled): string {
  return `${naKoleAdminCesta(`sprava/mista/${id}`)}?${parametryNavratu(hledani, pohled).toString()}`;
}

function otevreneZdroje(misto: NaKoleMisto): { id: string; nazev: string; odkaz: string }[] {
  const vysledek: { id: string; nazev: string; odkaz: string }[] = [];
  for (const zdroj of misto.zdroje) {
    if (zdroj.odkaz === null) continue;
    const odkaz = odkazZdrojeKOtevreni(zdroj.odkaz);
    if (odkaz === null) continue;
    const nazev = zdroj.nazev.trim();
    if (nazev === "") continue;
    vysledek.push({ id: zdroj.id, nazev, odkaz });
  }
  return vysledek;
}

export function SeznamMist({
  mista,
  pocatecniHledani,
  pohled,
  dnes,
  hlaska,
  upozorneni = null,
}: SeznamMistProps) {
  const [hledani, setHledani] = useState(pocatecniHledani);
  const serazena = useMemo(() => seraditMistaAbecedne(mista), [mista]);
  const zobrazena = useMemo(
    () => filtrovatMista(serazena, hledani),
    [serazena, hledani],
  );
  const noveHref = `${naKoleAdminCesta("sprava/mista/nove")}?${parametryNavratu(hledani, pohled).toString()}`;
  const nezjisteno = pocetNezjistenoDnes(mista, dnes);

  return (
    <section className="min-w-0" aria-labelledby="na-kole-admin-mista">
      <div className="nk-nadpis-radek">
        <h2 id="na-kole-admin-mista" className="brana-nadpis-sekce">
          Místa
          <span className="ml-2 font-light text-text-jemny">{mista.length}</span>
          <span className="ml-3 text-xs font-normal text-text-velmiJemny">Nezjištěno {nezjisteno}</span>
        </h2>
        <Link href={noveHref} className="nk-tlacitko">
          Přidat místo
        </Link>
      </div>

      {hlaska ? <p className="mt-1 text-sm text-text">{hlaska}</p> : null}
      <UpozorneniHistorie text={upozorneni} />

      <nav className="nk-volby" aria-label="Časový pohled">
        {NA_KOLE_POHLEDY.map((polozka) => (
          <Link
            key={polozka.id}
            href={adresaPohledu(polozka.id, hledani)}
            className={polozka.id === pohled ? "nk-volba font-medium" : "nk-volba text-text-jemny"}
            aria-current={polozka.id === pohled ? "page" : undefined}
          >
            {polozka.label}
          </Link>
        ))}
      </nav>

      <input
        type="search"
        value={hledani}
        aria-label="Hledat podle názvu nebo místopisu"
        placeholder="Název nebo místopis"
        onChange={(udalost) => setHledani(udalost.target.value)}
        className="nk-pole mt-2"
      />

      {zobrazena.length === 0 ? (
        <p className="mt-3 text-sm text-text-jemny">
          {mista.length === 0 ? "Zatím tu není žádné místo." : "Nic nevyhovuje hledání."}
        </p>
      ) : (
        <ul className="mt-2 w-full min-w-0 max-w-[600px] divide-y divide-text-velmiJemny/15">
          {zobrazena.map((misto) => {
            const zdroje = otevreneZdroje(misto);
            return (
              <li key={misto.id} id={`misto-${misto.id}`} className="scroll-mt-28">
                <Link
                  href={adresaMista(misto.id, hledani, pohled)}
                  className={`flex min-h-11 min-w-0 items-center gap-2 py-1 ${
                    misto.verejne ? "" : "text-text-jemny nk-misto-skryte"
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
                      {misto.interniLokalita ? (
                        <span className="font-light text-text-jemny"> · {misto.interniLokalita}</span>
                      ) : null}
                      <span className="sr-only">
                        {`, náročnost ${misto.kategorieNarocnosti}, ${NAROCNOST[misto.kategorieNarocnosti]}`}
                      </span>
                    </span>
                    <span className="block text-sm text-text-jemny">
                      {radkyPohledu(misto, pohled, dnes).join(" · ")}
                    </span>
                  </span>
                  {misto.verejne ? null : (
                    <span className="shrink-0 text-sm text-text-jemny">Skryté</span>
                  )}
                  <span className="shrink-0 text-sm text-text-velmiJemny" aria-hidden>
                    ›
                  </span>
                </Link>
                {zdroje.length === 0 ? null : (
                  <div
                    className={
                      misto.verejne ? "nk-misto-zdroje" : "nk-misto-zdroje nk-misto-skryte"
                    }
                  >
                    {zdroje.map((zdroj) => (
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
            );
          })}
        </ul>
      )}
    </section>
  );
}
