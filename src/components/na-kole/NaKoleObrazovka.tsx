"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BranaTextAktualizace, BranaAktualizaceProvider } from "@/components/brana/BranaTextAktualizace";
import { BranaIkonaObalka, BranaIkonaSdileni } from "@/components/brana/BranaIkony";
import { BranaAtmosferaVez } from "@/components/brana/BranaAtmosferaVez";
import {
  dalsiZmenaDenniDobyVPraze,
  jeNocniRezimVPraze,
} from "@/lib/brana/cas";
import {
  naKoleHref,
  NA_KOLE_POHLEDY,
  zobrazeniPlovoucihoPredelu,
  type NaKolePohled,
  type NaKoleVetaDnes,
  type NaKoleVypisMista,
  type NaKoleVzhled,
} from "@/lib/na-kole/pohledy";
import { NA_KOLE_UVOD_DODATEK, NA_KOLE_UVOD_RADEK } from "@/lib/na-kole/ukazkova-data";
import {
  NaKoleIkonaJidlo,
  NaKoleIkonaKava,
  NaKoleIkonaKolo,
  NaKoleIkonaPivo,
  NaKoleIkonaSpendlík,
} from "./NaKoleIkony";
import { NaKolePozadi } from "./NaKolePozadi";
import { NaKoleSwipe, pripravitNaKoleListovani } from "./NaKoleSwipe";

type NaKoleObrazovkaProps = {
  pohled: NaKolePohled;
  vynucenyVzhled: NaKoleVzhled | null;
  vychoziNoc: boolean;
  datum: string;
  orientace: string;
  chyba: string | null;
  vetaDnes: NaKoleVetaDnes | null;
  vyber: NaKoleVypisMista[];
  ostatni: NaKoleVypisMista[];
  pocetSrdci: string | null;
  prolnuti: string | null;
  odkazVzkazu: string;
};

function RadekMista({ misto }: { misto: NaKoleVypisMista }) {
  return (
    <li className="na-kole-misto">
      <div className="na-kole-misto-nazev-radek">
        <p className="na-kole-misto-nazev">
          <span className="na-kole-misto-jmeno">{misto.nazev}</span>
          {misto.lokalita ? (
            <span className="na-kole-misto-lokalita"> · {misto.lokalita}</span>
          ) : null}
        </p>
        {misto.odkazMapy ? (
          <a
            href={misto.odkazMapy}
            target="_blank"
            rel="noopener noreferrer"
            className="na-kole-spendlik"
            aria-label={`Mapa místa ${misto.nazev}`}
          >
            <NaKoleIkonaSpendlík className="na-kole-spendlik-ikona" />
          </a>
        ) : null}
      </div>
      <p className="na-kole-misto-provoz">
        {misto.radky.map((radek) => (
          <span key={radek} className="na-kole-misto-provoz-radek">
            {radek}
          </span>
        ))}
      </p>
    </li>
  );
}

export function NaKoleObrazovka({
  pohled,
  vynucenyVzhled,
  vychoziNoc,
  datum,
  orientace,
  chyba,
  vetaDnes,
  vyber,
  ostatni,
  pocetSrdci,
  prolnuti,
  odkazVzkazu,
}: NaKoleObrazovkaProps) {
  const [nocRezim, setNocRezim] = useState(vychoziNoc);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (vynucenyVzhled) {
      setNocRezim(vynucenyVzhled === "noc");
      return;
    }

    setNocRezim(jeNocniRezimVPraze());

    const naplanuj = () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      const dalsi = dalsiZmenaDenniDobyVPraze();
      const prodleva = Math.max(dalsi.getTime() - Date.now(), 0) + 50;
      timeoutRef.current = setTimeout(() => {
        setNocRezim(jeNocniRezimVPraze());
        naplanuj();
      }, prodleva);
    };

    naplanuj();

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [vynucenyVzhled]);

  const castiSeznamu = zobrazeniPlovoucihoPredelu(vyber.length, ostatni.length);

  return (
    <BranaAktualizaceProvider>
    <div className="na-kole-root" data-na-kole-vzhled={nocRezim ? "noc" : "den"}>
      <NaKolePozadi nocRezim={nocRezim} />
      <div className="na-kole-obrazovka">
        <div className="na-kole-horni-celek">
          <header className="na-kole-horni-lista">
            <div className="na-kole-ikona-misto">
              <Link
                href={odkazVzkazu}
                className="flex h-full w-full items-center justify-center text-white no-underline"
                aria-label="Nechte vzkaz BRÁNĚ"
              >
                <BranaIkonaObalka />
              </Link>
            </div>
            <p className="na-kole-nadpis">
              <span className="na-kole-znacka">BRÁNA</span>
              <span className="na-kole-podtitul"> do Třeboně</span>
            </p>
            <div className="na-kole-ikona-misto">
              <BranaIkonaSdileni />
            </div>
          </header>

          <div className="na-kole-prepinac">
            <p className="na-kole-aktualizace">
              <BranaTextAktualizace />
            </p>
            <div className="na-kole-prepinac-strana">
              <span className="na-kole-prepinac-stred">
                <BranaAtmosferaVez className="na-kole-radnice" />
                <span className="na-kole-prepinac-popis">
                  <span className="na-kole-sipka na-kole-sipka--vlevo" aria-hidden>
                    ←
                  </span>
                  Ve městě
                </span>
              </span>
            </div>
            <p className="na-kole-datum">{datum}</p>
            <div className="na-kole-prepinac-strana na-kole-prepinac-strana--aktivni">
              <span className="na-kole-prepinac-stred">
                <NaKoleIkonaKolo className="na-kole-kolo" />
                <span className="na-kole-prepinac-popis">Na kole</span>
              </span>
            </div>
          </div>

          <nav className="na-kole-navigace" aria-label="Období">
            {NA_KOLE_POHLEDY.map((polozka) => (
              <Link
                key={polozka.id}
                href={naKoleHref(polozka.cesta, vynucenyVzhled)}
                prefetch
                className={
                  polozka.id === pohled
                    ? "na-kole-nav-polozka na-kole-nav-polozka--vybrana"
                    : "na-kole-nav-polozka"
                }
                onClick={() => pripravitNaKoleListovani(pohled, polozka.id)}
              >
                {polozka.label}
              </Link>
            ))}
          </nav>
          <hr className="na-kole-oddelovac" aria-hidden />
          <p className="na-kole-orientace">
            <span className="na-kole-orientace-den">{orientace}</span>
            <span className="na-kole-orientace-vztah">
              <span className="na-kole-orientace-vztah-text">Třeboň v</span>
              <svg
                className="na-kole-orientace-srdce"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M12 19.6s-6.6-4.1-6.6-8.2C5.4 8.6 7.2 7 9.1 7c1.2 0 2.2.6 2.9 1.6.7-1 1.7-1.6 2.9-1.6 1.9 0 3.7 1.6 3.7 4.4 0 4.1-6.6 8.2-6.6 8.2z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.253"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
              {pocetSrdci ? (
                <span className="na-kole-orientace-pocet">{pocetSrdci}</span>
              ) : null}
            </span>
          </p>
        </div>

        <NaKoleSwipe aktivniPohled={pohled} vzhled={vynucenyVzhled}>
          <p className="na-kole-uvod">
            <span className="na-kole-uvod-radek">{NA_KOLE_UVOD_RADEK}</span>
            <span className="na-kole-uvod-radek">
              {NA_KOLE_UVOD_DODATEK}
              <span className="na-kole-uvod-znacky" aria-hidden>
                <NaKoleIkonaKava className="na-kole-uvod-ikona" />
                <NaKoleIkonaPivo className="na-kole-uvod-ikona na-kole-uvod-ikona--pivo" />
                <NaKoleIkonaJidlo className="na-kole-uvod-ikona na-kole-uvod-ikona--jidlo" />
              </span>
            </span>
          </p>
          {chyba ? (
            <p className="na-kole-uvod">{chyba}</p>
          ) : (
            <>
          {vetaDnes ? (
            <p className="na-kole-dnes-veta">
              {vetaDnes.pred}
              <span className="na-kole-dnes-pocet">{vetaDnes.pocet}</span>
              <NaKoleIkonaKolo className="na-kole-dnes-kolo" />
              {vetaDnes.po}
            </p>
          ) : null}
          {castiSeznamu.vyber ? (
            <ul className="na-kole-seznam">
              {vyber.map((misto) => (
                <RadekMista key={misto.id} misto={misto} />
              ))}
            </ul>
          ) : null}
          {castiSeznamu.predel ? (
            <>
              <div className="na-kole-propojeni">
                <svg
                  className="na-kole-propojeni-znacka"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="10.35"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M7.6 12h7.3M12.2 8.6 16.1 12l-3.9 3.4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="na-kole-propojeni-text">Nakouknout do Třeboně</p>
                {prolnuti ? <p className="na-kole-propojeni-popis">{prolnuti}</p> : null}
              </div>
              <p className="na-kole-predel">Dále A–Z</p>
            </>
          ) : null}
          {castiSeznamu.ostatni ? (
            <ul className="na-kole-seznam">
              {ostatni.map((misto) => (
                <RadekMista key={misto.id} misto={misto} />
              ))}
            </ul>
          ) : null}
            </>
          )}
          <footer className="na-kole-pata">
            <Link
              href={odkazVzkazu}
              className="na-kole-pata-vyzva"
              aria-label="Nechte vzkaz BRÁNĚ"
            >
              <span className="na-kole-ikona-misto">
                <BranaIkonaObalka />
              </span>
              <span className="na-kole-pata-znacky" aria-hidden>
                <NaKoleIkonaKava className="na-kole-uvod-ikona" />
                <NaKoleIkonaPivo className="na-kole-uvod-ikona na-kole-uvod-ikona--pivo" />
                <NaKoleIkonaJidlo className="na-kole-uvod-ikona na-kole-uvod-ikona--jidlo" />
              </span>
              <p className="na-kole-pata-text">Znáte zajímavou zastávku?</p>
              <p className="na-kole-pata-text">Zanechte vzkaz</p>
            </Link>
            <p className="na-kole-pata-aktualizace">
              <BranaTextAktualizace />
            </p>
          </footer>
        </NaKoleSwipe>
      </div>
    </div>
    </BranaAktualizaceProvider>
  );
}
