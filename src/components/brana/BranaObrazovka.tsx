"use client";

import Link from "next/link";
import { Fragment } from "react";
import { dnesVPraze, formatDenDatum } from "@/lib/brana/cas";
import { kotvaScrollovani7Dni, kotvaScrollovaniVikend, kotvaScrollovaniVyhled, textCasoveKotvy } from "@/lib/brana/casova-kotva";
import type { BranaVerejnaStranka } from "@/lib/brana/navigace-stranky";
import {
  nactiBranaSdilenaPohledovaData,
  type BranaKonfiguracePohledu,
  type BranaSdilenaPohledovaData,
} from "@/lib/brana/pohledy-data";
import { rozlozAkci } from "@/lib/brana/admin/akce-rozlozeni";
import { BRANA_ANALYTIKA_PRIJEM_ZAPNUT } from "@/lib/brana/analytika/model";
import { odeslatKlikNaTrebon } from "@/lib/brana/analytika/odeslani-navstevy";
import {
  useBranaNavigace,
  useBranaOdkazNaTrebon,
  useBranaVerejnaCesta,
} from "@/lib/brana/use-brana-cesty";
import { BranaAtmosferaDnes } from "./BranaAtmosferaDnes";
import { BranaAkciNaVikend } from "./BranaAkciNaVikend";
import { BranaZameckyParkDnes } from "./BranaZameckyParkDnes";
import { BranaDenniPredel } from "./BranaDenniPredel";
import {
  BranaCasovaKotvaScrollovana,
  BranaKotvaScrollProvider,
  BranaVztahKTrebone,
} from "./BranaKotvaScrollProvider";
import { BranaSwipeObsah, pripravitBranaListovani } from "./BranaSwipeObsah";
import { BranaIkonaObalka } from "./BranaIkony";
import { BranaTlacitkoSdileni } from "./BranaTlacitkoSdileni";
import { BranaTextAktualizace, BranaAktualizaceProvider } from "./BranaTextAktualizace";
import {
  odkazNaTrebonSPolozkou,
  TEXT_POZVANKY_TREBON,
  type PozvankaProlnuti,
} from "@/lib/brana/pozvanka-prolnuti";

const JEDNOPISMENNE_PREDLOZKY = /(\s)([ksvzou])(\s+)(?=\S)/gi;

/** Kliknutí na zápatí. Požadavek se nečeká a chyba nezastaví přechod. */
function zaznamenatKlikNaTrebon(): void {
  if (!BRANA_ANALYTIKA_PRIJEM_ZAPNUT) {
    return;
  }

  try {
    void odeslatKlikNaTrebon((url, pozadavek) => fetch(url, pozadavek)).catch(
      () => undefined,
    );
  } catch {
    // Analytika nesmí změnit otevření odkazu.
  }
}

/** Nezlomitelná mezera za jednopísmennou předložkou – pouze při vykreslení. */
function zalomPredlozky(text: string): string {
  return text.replace(JEDNOPISMENNE_PREDLOZKY, "$1$2\u00A0");
}

/**
 * Kostra první veřejné obrazovky Brány – pouze rozložení, bez dat a funkcí.
 * Určeno pro mobil (max-w-md).
 */
type BranaObrazovkaProps = {
  aktivniStranka?: BranaVerejnaStranka;
  opakovaniSeznamu?: number;
  data?: BranaSdilenaPohledovaData;
  konfiguracePohledu?: BranaKonfiguracePohledu[];
  /** Hotová věta Atmosféry; jen DNES. null/undefined = nerenderovat. */
  atmosferaVeta?: string | null;
  /** Serverová věta parku; jen DNES. null = při prvním vykreslení nic. */
  parkVeta?: string | null;
  /** Konec ručního skrytí parku. null = řídí se jen časem. */
  parkSkrytoDo?: string | null;
  /** Počet akcí na víkend z načtení DNES. null = nerenderovat. */
  pocetAkciNaVikend?: number | null;
  /** Pražský den, ke kterému počet patří. */
  oknoAkciNaVikend?: string | null;
  /** Doplněk věty o trzích. null = věta se neskládá. */
  jsouTrhyAkciNaVikend?: boolean | null;
  /** První vykreslení víkendové věty. Během upozornění parku false. */
  vychoziViditelneAkciNaVikend?: boolean;
  /** null = společný počet není známý a klepnutí se nezapočte. */
  vztahPocet?: number | null;
  /** null = jen stálý řádek, bez parametru polozka. */
  pozvankaProlnuti?: PozvankaProlnuti | null;
};

function kotvaScrollProStranku(
  stranka: BranaVerejnaStranka,
): ReturnType<typeof kotvaScrollovaniVikend> | null {
  switch (stranka) {
    case "vikend":
      return kotvaScrollovaniVikend();
    case "7-dni":
      return kotvaScrollovani7Dni();
    case "vyhled":
      return kotvaScrollovaniVyhled();
    default:
      return null;
  }
}

function zobrazitDenniPredel(stranka: BranaVerejnaStranka, blok: number): boolean {
  if (blok === 0) {
    return false;
  }

  if (stranka === "vikend") {
    return blok === 1;
  }

  if (stranka === "7-dni") {
    return blok >= 1 && blok <= 6;
  }

  if (stranka === "vyhled") {
    return blok === 1;
  }

  return false;
}

function akceProBlok(
  data: BranaSdilenaPohledovaData,
  stranka: BranaVerejnaStranka,
  blok: number,
): BranaSdilenaPohledovaData["akce"] {
  if (data.bloky) {
    return [...(data.bloky[blok] ?? [])];
  }

  if (stranka !== "vyhled") {
    return data.akce;
  }

  return blok === 0
    ? data.akce.slice(0, data.vyhledPredelIndex)
    : data.akce.slice(data.vyhledPredelIndex);
}

function udajVpravo(
  data: BranaSdilenaPohledovaData,
  stranka: BranaVerejnaStranka,
  blok: number,
  indexVBloku: number,
  globalniIndex: number,
  cas: string,
): string {
  if (stranka === "vyhled") {
    if (data.vyhledDatumyBloky) {
      return data.vyhledDatumyBloky[blok]?.[indexVBloku] ?? cas;
    }
    return data.vyhledDatumy[globalniIndex] ?? cas;
  }

  return cas;
}

export function BranaObrazovka({
  aktivniStranka = "dnes",
  opakovaniSeznamu = 1,
  data: dataProp,
  konfiguracePohledu,
  atmosferaVeta = null,
  parkVeta = null,
  parkSkrytoDo = null,
  pocetAkciNaVikend = null,
  oknoAkciNaVikend = null,
  jsouTrhyAkciNaVikend = null,
  vychoziViditelneAkciNaVikend = false,
  vztahPocet = null,
  pozvankaProlnuti = null,
}: BranaObrazovkaProps) {
  const pohled = aktivniStranka;
  const data = dataProp ?? nactiBranaSdilenaPohledovaData();
  const opakovani =
    konfiguracePohledu?.find((polozka) => polozka.id === pohled)
      ?.opakovaniSeznamu ?? opakovaniSeznamu;
  const navigace = useBranaNavigace();
  const vzkazHref = useBranaVerejnaCesta("vzkaz");
  const informaceHref = useBranaVerejnaCesta("informace");
  const trebonZaklad = useBranaOdkazNaTrebon();
  const trebonHref = odkazNaTrebonSPolozkou(
    trebonZaklad,
    pozvankaProlnuti?.id,
  );
  const kotvaScroll = kotvaScrollProStranku(pohled);
  const pataJednodenni = pohled === "dnes" || pohled === "zitra";
  const pocetBloku = data.bloky
    ? data.bloky.length
    : pohled === "vyhled"
      ? 2
      : opakovani;
  const zobrazitAtmosferu = pohled === "dnes" && Boolean(atmosferaVeta);

  const onNavClick = (cil: BranaVerejnaStranka) => {
    if (cil === pohled) {
      return;
    }

    pripravitBranaListovani(pohled, cil);
  };

  const seznamAkci = (
    <>
      {Array.from({ length: pocetBloku }, (_, blok) => {
        const labelPredelu = kotvaScroll?.poPredelu[blok - 1];

        return (
        <Fragment key={`blok-${blok}`}>
          {zobrazitDenniPredel(pohled, blok) && labelPredelu ? (
            <BranaDenniPredel label={labelPredelu} />
          ) : null}
          <ul className="brana-seznam-akci">
            {akceProBlok(data, pohled, blok).map((akce, indexVBloku) => {
              const { typ, misto, nazev, cas, oddelovacPredMistem } =
                rozlozAkci(akce);
              const globalniIndex =
                pohled === "vyhled"
                  ? blok * data.vyhledPredelIndex + indexVBloku
                  : indexVBloku;
              const udajVpravoText = udajVpravo(
                data,
                pohled,
                blok,
                indexVBloku,
                globalniIndex,
                cas,
              );

              return (
                <li
                  key={`${blok}-${akce.mistoNeboTyp}-${akce.nazev}-${akce.cas}-${indexVBloku}`}
                  className={
                    akce.pouzeDnes === true ? "brana-akce--pouze-dnes" : undefined
                  }
                >
                  <div className="brana-akce-obsah">
                    <div className="brana-akce-radek">
                      <span className="brana-akce-typ">{typ}</span>
                      {misto ? (
                        <span className="brana-akce-misto">
                          {oddelovacPredMistem}
                          {zalomPredlozky(misto)}
                        </span>
                      ) : null}
                    </div>
                    {nazev ? (
                      <span className="brana-akce-nazev">
                        {zalomPredlozky(nazev)}
                      </span>
                    ) : null}
                  </div>
                  {udajVpravoText.trim() ? (
                    <span className="brana-akce-cas">{udajVpravoText}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Fragment>
        );
      })}
    </>
  );

  const pata = (
    <footer
      className={
        pataJednodenni ? "brana-pata brana-pata--dnes-zitra" : "brana-pata"
      }
    >
      <div className="brana-pata-stred">
        <Link
          href={trebonHref}
          className="brana-pata-odkaz"
          onClick={zaznamenatKlikNaTrebon}
        >
          <svg
            className="brana-pata-odkaz-znacka"
            viewBox="0 0 24 24"
            aria-hidden
          >
            <circle
              cx="12"
              cy="12"
              r="10.35"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.15"
            />
            <path
              d="M7.6 12h7.3M12.2 8.6 16.1 12l-3.9 3.4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="brana-pata-odkaz-text">{TEXT_POZVANKY_TREBON}</span>
          {pozvankaProlnuti ? (
            <span className="brana-pata-odkaz-popis">{pozvankaProlnuti.popis}</span>
          ) : null}
        </Link>
      </div>
      <p className="brana-pata-aktualizace">
        <BranaTextAktualizace />
        <Link
          href={informaceHref}
          className="brana-pata-informace"
          aria-label="Informace o BRÁNĚ"
        >
          <svg
            className="brana-pata-informace-znak"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            aria-hidden
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5.5" strokeLinecap="round" />
            <circle cx="12" cy="7.6" r="0.8" fill="currentColor" stroke="none" />
          </svg>
        </Link>
      </p>
    </footer>
  );

  return (
    <BranaAktualizaceProvider>
    <BranaKotvaScrollProvider config={kotvaScroll}>
      <div className="brana-obrazovka">
      <div className="brana-horni-celek">
        <header className="brana-horni-lista">
          <div className="brana-ikona-misto">
            <Link
              href={vzkazHref}
              className="flex h-full w-full items-center justify-center text-white no-underline"
              aria-label="Nechte vzkaz BRÁNĚ"
            >
              <BranaIkonaObalka />
            </Link>
          </div>
          <p className="brana-horni-lista-nadpis">
            <span className="brana-znacka-hlavni">BRÁNA</span>
            <span className="brana-znacka-podtitul"> do Třeboně</span>
          </p>
          <div className="brana-ikona-misto">
            <BranaTlacitkoSdileni />
          </div>
        </header>

        <section className="brana-kotva-blok" aria-label="Kotva dne">
          <div className="brana-kotva-radek">
            <span className="brana-kotva-ikona" aria-hidden />
            <p className="brana-kotva-text">
              <BranaTextAktualizace />
            </p>
            <span className="brana-kotva-ikona" aria-hidden />
          </div>
        </section>

        <p className="brana-datum">{formatDenDatum(dnesVPraze())}</p>

        <nav className="brana-navigace" aria-label="Období">
          {navigace.map((polozka) => (
            <Link
              key={polozka.id}
              href={polozka.href}
              prefetch={true}
              className={
                polozka.id === pohled
                  ? "brana-nav-polozka brana-nav-polozka-vybrana"
                  : "brana-nav-polozka"
              }
              onClick={() => onNavClick(polozka.id)}
            >
              {polozka.label}
            </Link>
          ))}
        </nav>

        <hr className="brana-orientacni-oddelovac" aria-hidden />

        {kotvaScroll ? (
          <BranaCasovaKotvaScrollovana
            vychoziLabel={kotvaScroll.vychoziLabel}
            vztahPocet={vztahPocet}
          />
        ) : (
          <p className="brana-casova-kotva" aria-label="Časová kotva">
            <span className="brana-casova-kotva-den">{textCasoveKotvy(pohled)}</span>
            <BranaVztahKTrebone vztahPocet={vztahPocet} />
          </p>
        )}
      </div>

      <BranaSwipeObsah
        aktivniStranka={pohled}
        scrollovat={!!kotvaScroll}
        pata={pata}
      >
        {zobrazitAtmosferu && atmosferaVeta ? (
          <BranaAtmosferaDnes veta={atmosferaVeta} />
        ) : null}
        {pohled === "dnes" ? (
          <BranaZameckyParkDnes
            vychoziVeta={parkVeta}
            skrytoDo={parkSkrytoDo}
            pocetAkciNaVikend={pocetAkciNaVikend}
            oknoAkciNaVikend={oknoAkciNaVikend}
          />
        ) : null}
        {pohled === "dnes" ? (
          <BranaAkciNaVikend
            pocet={pocetAkciNaVikend}
            oknoIso={oknoAkciNaVikend}
            jsouTrhy={jsouTrhyAkciNaVikend}
            vychoziViditelne={vychoziViditelneAkciNaVikend}
          />
        ) : null}
        {seznamAkci}
        {kotvaScroll ? (
          <div className="brana-scroll-rezerva" aria-hidden />
        ) : null}
      </BranaSwipeObsah>
      </div>
    </BranaKotvaScrollProvider>
    </BranaAktualizaceProvider>
  );
}
