"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PoleData } from "@/components/na-kole/admin/TydenniProvoz";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import type { BranaDatum } from "@/lib/brana/cas";
import type { NaKoleMisto } from "@/lib/na-kole/model";
import type { RadekPozornosti } from "@/lib/na-kole/pozornost/zobrazeni";
import {
  pripravitOdklad,
  pripravitOvereni,
  vyzadujeDatumOvereni,
  type VysledekRychleKontroly,
} from "@/lib/na-kole/pozornost/ukony";

const BARVY = {
  1: "#3f7d4e",
  2: "#c4922a",
  3: "#cf9168",
} as const;

const KLIC_POSUNU = "nk-pozornost-scroll";

type Zadani = null | { id: string; druh: "overeni" | "odklad"; text: string };

function adresaDetailu(id: string, cast?: "provoz" | "spoluprace"): string {
  const parametry = new URLSearchParams();
  parametry.set("navrat", "pozornost");
  if (cast) parametry.set("cast", cast);
  return `${naKoleAdminCesta(`sprava/mista/${id}`)}?${parametry.toString()}`;
}

function adresaPoUlozeni(id: string, upozorneni: string | null): string {
  const parametry = new URLSearchParams();
  parametry.set("ulozeno", "1");
  if (upozorneni) parametry.set("historie", "selhala");
  return `${naKoleAdminCesta("sprava/pozornost")}?${parametry.toString()}#misto-${id}`;
}

export function SeznamPozornosti({
  radky,
  dnes,
  overit,
  odlozit,
  ulozeno = false,
}: {
  radky: readonly RadekPozornosti[];
  dnes: BranaDatum;
  overit: (misto: NaKoleMisto, datum: string | null) => Promise<VysledekRychleKontroly>;
  odlozit: (misto: NaKoleMisto, datum: string) => Promise<VysledekRychleKontroly>;
  ulozeno?: boolean;
}) {
  const [zadani, setZadani] = useState<Zadani>(null);
  const [chyba, setChyba] = useState<{ id: string; text: string } | null>(null);
  const [probiha, setProbiha] = useState(false);
  const bezi = useRef(false);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#misto-")) return;
    if (document.getElementById(hash.slice(1))) return;
    const y = window.sessionStorage.getItem(KLIC_POSUNU);
    if (y) window.scrollTo(0, Number(y));
  }, [radky]);

  async function zapsat(
    misto: NaKoleMisto,
    priprava: Promise<VysledekRychleKontroly>,
  ) {
    if (bezi.current) return;
    bezi.current = true;
    setProbiha(true);
    setChyba(null);
    try {
      const vysledek = await priprava;
      if (vysledek.stav !== "ulozeno") {
        setChyba({ id: misto.id, text: vysledek.hlaska });
        return;
      }
      window.sessionStorage.setItem(KLIC_POSUNU, String(window.scrollY));
      window.location.assign(adresaPoUlozeni(misto.id, vysledek.upozorneni));
    } catch {
      setChyba({ id: misto.id, text: "Údaje se nepodařilo uložit. Nic nebylo přepsáno." });
    } finally {
      bezi.current = false;
      setProbiha(false);
    }
  }

  function zrusit() {
    if (probiha) return;
    setZadani(null);
    setChyba(null);
  }

  function spustitOvereni(radek: RadekPozornosti) {
    if (bezi.current) return;
    setChyba(null);
    if (vyzadujeDatumOvereni(radek.misto)) {
      setZadani({ id: radek.id, druh: "overeni", text: "" });
      return;
    }
    const priprava = pripravitOvereni(radek.misto, dnes, null);
    if (priprava.stav !== "hotovo") return;
    void zapsat(radek.misto, overit(radek.misto, null));
  }

  function spustitOdklad(radek: RadekPozornosti) {
    if (bezi.current) return;
    setChyba(null);
    setZadani({ id: radek.id, druh: "odklad", text: "" });
  }

  function potvrditDatum(radek: RadekPozornosti) {
    if (bezi.current || !zadani || zadani.id !== radek.id) return;
    const priprava =
      zadani.druh === "overeni"
        ? pripravitOvereni(radek.misto, dnes, zadani.text)
        : pripravitOdklad(radek.misto, dnes, zadani.text);
    if (priprava.stav === "chce-datum" || priprava.stav === "neplatne") {
      setChyba({
        id: radek.id,
        text: priprava.stav === "neplatne" ? priprava.hlaska : "Zadejte datum další kontroly.",
      });
      return;
    }
    const text = zadani.text;
    const druh = zadani.druh;
    void zapsat(
      radek.misto,
      druh === "overeni" ? overit(radek.misto, text) : odlozit(radek.misto, text),
    );
  }

  return (
    <section className="min-w-0" aria-labelledby="na-kole-admin-pozornost">
      <h2 id="na-kole-admin-pozornost" className="brana-nadpis-sekce">
        Pozornost
        <span className="ml-2 font-light text-text-jemny">{radky.length}</span>
      </h2>
      {ulozeno ? <p className="mt-1 text-sm text-text">Uloženo.</p> : null}

      {radky.length === 0 ? (
        <p className="mt-3 text-sm text-text-jemny">Nic nevyžaduje pozornost.</p>
      ) : (
        <ul className="mt-2 w-full min-w-0 max-w-[600px] divide-y divide-text-velmiJemny/15">
          {radky.map((radek) => {
            const kontrola = radek.typy.includes("kontrola");
            const platnost = radek.typy.includes("platnost");
            const kontakt = radek.typy.includes("kontakt");
            const rozepsano = zadani?.id === radek.id ? zadani : null;
            const tridaSkryti = radek.verejne ? "" : " nk-misto-skryte";
            return (
              <li key={radek.id} id={`misto-${radek.id}`} className="scroll-mt-28">
                <Link
                  href={adresaDetailu(radek.id)}
                  className={`flex min-h-11 min-w-0 items-start gap-2 py-1${
                    radek.verejne ? "" : " text-text-jemny nk-misto-skryte"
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
                  <div className={`nk-misto-zdroje${tridaSkryti}`}>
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
                <div className={`nk-pozornost-ukony${tridaSkryti}`}>
                  {kontrola ? (
                    <button
                      type="button"
                      className="nk-pozornost-ukon"
                      disabled={probiha}
                      onClick={() => spustitOvereni(radek)}
                    >
                      Ověřeno – beze změny
                    </button>
                  ) : null}
                  {kontrola ? (
                    <button
                      type="button"
                      className="nk-pozornost-ukon"
                      disabled={probiha}
                      onClick={() => spustitOdklad(radek)}
                    >
                      Odložit kontrolu
                    </button>
                  ) : null}
                  {platnost ? (
                    <Link className="nk-pozornost-ukon" href={adresaDetailu(radek.id, "provoz")}>
                      Upravit provoz
                    </Link>
                  ) : null}
                  {kontakt ? (
                    <Link className="nk-pozornost-ukon" href={adresaDetailu(radek.id, "spoluprace")}>
                      Ověřit kontakt
                    </Link>
                  ) : null}
                </div>
                {rozepsano ? (
                  <div className={`nk-pozornost-datum${tridaSkryti}`}>
                    <PoleData
                      hodnota={rozepsano.text}
                      oznaceni="Datum další kontroly"
                      onChange={(text) => {
                        setZadani({ ...rozepsano, text });
                        setChyba(null);
                      }}
                    />
                    <div className="nk-pozornost-ukony">
                      <button
                        type="button"
                        className="nk-pozornost-ukon"
                        disabled={probiha}
                        onClick={() => potvrditDatum(radek)}
                      >
                        Uložit
                      </button>
                      <button type="button" className="nk-pozornost-ukon" disabled={probiha} onClick={zrusit}>
                        Zrušit
                      </button>
                    </div>
                  </div>
                ) : null}
                {chyba?.id === radek.id ? <p className="nk-chyba">{chyba.text}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
