"use client";

import { useRef, type FocusEvent, type MouseEvent } from "react";
import { NA_KOLE_DNY, type NaKoleDen } from "@/lib/na-kole/model";
import {
  NA_KOLE_DNU_VIKEND,
  NA_KOLE_DNU_VSEDNI,
  NAZVY_DNU,
  aplikovatNaDny,
  aplikovatPripravenyDen,
  odebratInterval,
  pokracujeDoDalsihoDne,
  prazdnyDen,
  pridatInterval,
  zapisCasu,
  zapisData,
  zmenitDen,
  zmenitInterval,
  zmenitOd,
  zmenitStav,
  type DenFormulare,
  type StavDneFormulare,
  type TydenFormulare,
} from "@/lib/na-kole/admin/provoz";

type TydenniProvozProps = {
  tyden: TydenFormulare;
  onChange: (tyden: TydenFormulare) => void;
  vzor: DenFormulare;
  onVzor: (den: DenFormulare) => void;
  onHlaseni: (text: string | null) => void;
  napoveda?: boolean;
};

export function TydenniProvoz({
  tyden,
  onChange,
  vzor,
  onVzor,
  onHlaseni,
  napoveda = true,
}: TydenniProvozProps) {
  function pouzit(dny: readonly NaKoleDen[]) {
    const vysledek = aplikovatPripravenyDen(tyden, dny, vzor);
    if (!vysledek.ok) {
      onHlaseni(vysledek.hlaska);
      return;
    }
    onChange(vysledek.tyden);
  }

  function vsude(stav: "zavreno" | "nezjisteno") {
    onChange(aplikovatNaDny(tyden, NA_KOLE_DNY, prazdnyDen(stav)));
  }

  return (
    <>
      {napoveda ? (
        <p className="text-sm text-text-jemny">
          Od–do je celý interval. Od znamená známý začátek a neznámý konec. Nezjištěno není zavřeno.
        </p>
      ) : null}
      <fieldset className="nk-pole-obal">
        <legend>Stejná doba</legend>
        <RadekDne popis="stejnou dobu" den={vzor} onChange={onVzor} onHlaseni={onHlaseni} />
        <div className="nk-akce">
          <button type="button" className="nk-tlacitko" onClick={() => pouzit(NA_KOLE_DNY)}>
            Všechny dny
          </button>
          <button type="button" className="nk-tlacitko" onClick={() => pouzit(NA_KOLE_DNU_VSEDNI)}>
            Po–Pá
          </button>
          <button type="button" className="nk-tlacitko" onClick={() => pouzit(NA_KOLE_DNU_VIKEND)}>
            So–Ne
          </button>
          <button type="button" className="nk-tlacitko" onClick={() => vsude("zavreno")}>
            Zavřeno všude
          </button>
          <button type="button" className="nk-tlacitko" onClick={() => vsude("nezjisteno")}>
            Nezjištěno všude
          </button>
        </div>
      </fieldset>
      {NA_KOLE_DNY.map((den) => (
        <RadekDne
          key={den}
          klic={den}
          popis={NAZVY_DNU[den].sesta}
          den={tyden[den]}
          onChange={(hodnota) => onChange(zmenitDen(tyden, den, hodnota))}
          onHlaseni={onHlaseni}
        />
      ))}
    </>
  );
}

export function RadekDne({
  klic,
  popis,
  oznaceni,
  den,
  onChange,
  onHlaseni,
}: {
  klic?: NaKoleDen;
  popis: string;
  oznaceni?: string;
  den: DenFormulare;
  onChange: (den: DenFormulare) => void;
  onHlaseni: (text: string | null) => void;
}) {
  const nazev = oznaceni ?? (klic ? `v ${popis}` : "stejné doby");
  return (
    <div
      className={`flex w-full min-w-0 max-w-[600px] flex-wrap items-center gap-2 ${
        klic ? "border-t border-text-velmiJemny/10" : ""
      }`}
    >
      {klic ? <span className="w-7 shrink-0 text-sm">{NAZVY_DNU[klic].kratce}</span> : null}
      <div className="w-[9.25rem] max-w-full shrink-0">
        <select
          aria-label={klic || oznaceni ? `Provoz ${nazev}` : "Stejná doba"}
          value={den.stav}
          onChange={(udalost) => onChange(zmenitStav(den, udalost.target.value as StavDneFormulare))}
          className="nk-pole"
        >
          <option value="otevreno">Od–do</option>
          <option value="od">Od</option>
          <option value="zavreno">Zavřeno</option>
          <option value="nezjisteno">Nezjištěno</option>
        </select>
      </div>
      {den.stav === "od" ? (
        <div className="w-[7.5rem] max-w-full shrink-0">
          <PoleCasu
            oznaceni={`Otevřeno od ${nazev}`}
            hodnota={den.od}
            onChange={(hodnota) => onChange(zmenitOd(den, hodnota))}
          />
        </div>
      ) : null}
      {den.stav === "otevreno"
        ? den.intervaly.map((interval, index) => (
            <span key={`${klic ?? "vzor"}-${index}`} className="inline-flex min-w-0 flex-wrap items-center gap-2">
              <span className="w-[7.5rem] max-w-full shrink-0">
                <PoleCasu
                  oznaceni={`Začátek ${index + 1} ${nazev}`}
                  hodnota={interval.od}
                  onChange={(hodnota) => onChange(zmenitInterval(den, index, "od", hodnota))}
                />
              </span>
              <span className="text-sm text-text-jemny" aria-hidden>
                –
              </span>
              <span className="w-[7.5rem] max-w-full shrink-0">
                <PoleCasu
                  oznaceni={`Konec ${index + 1} ${nazev}`}
                  hodnota={interval.do}
                  onChange={(hodnota) => onChange(zmenitInterval(den, index, "do", hodnota))}
                />
              </span>
              {pokracujeDoDalsihoDne(interval.od, interval.do) ? (
                <span className="text-sm text-text-jemny">do druhého dne</span>
              ) : null}
              {den.intervaly.length > 1 ? (
                <button
                  type="button"
                  className="nk-tlacitko"
                  onClick={() => onChange(odebratInterval(den, index))}
                >
                  Odebrat
                </button>
              ) : null}
            </span>
          ))
        : null}
      {den.stav === "otevreno" ? (
        <button
          type="button"
          className="nk-tlacitko"
          onClick={() => {
            const dalsi = pridatInterval(den);
            if ("hlaska" in dalsi) onHlaseni(dalsi.hlaska);
            else onChange(dalsi);
          }}
        >
          Další interval
        </button>
      ) : null}
    </div>
  );
}

/**
 * První vstup do vyplněného pole označí celou původní hodnotu.
 * Další klepnutí ve stejném poli nechá kurzor na zvolené číslici.
 * Klepnutí hodnotu nemaže.
 */
export function useOznaceniHodnoty() {
  const poVstupu = useRef(false);
  const casovac = useRef<ReturnType<typeof setTimeout> | null>(null);

  function zrusitOdlozeneOznaceni() {
    if (casovac.current === null) return;
    clearTimeout(casovac.current);
    casovac.current = null;
  }

  function oznacit(pole: HTMLInputElement, puvodni: string) {
    if (document.activeElement !== pole || pole.value !== puvodni) return;
    const delka = pole.value.length;
    if (delka === 0) return;
    pole.setSelectionRange(0, delka);
  }

  function onFocus(udalost: FocusEvent<HTMLInputElement>) {
    const pole = udalost.currentTarget;
    const puvodni = pole.value;
    poVstupu.current = true;
    oznacit(pole, puvodni);
    zrusitOdlozeneOznaceni();
    casovac.current = setTimeout(() => {
      casovac.current = null;
      poVstupu.current = false;
      oznacit(pole, puvodni);
    }, 10);
  }

  function onMouseUp(udalost: MouseEvent<HTMLInputElement>) {
    if (!poVstupu.current) return;
    udalost.preventDefault();
  }

  function onBlur() {
    poVstupu.current = false;
    zrusitOdlozeneOznaceni();
  }

  return { onFocus, onMouseUp, onBlur };
}

function CiselnePole({
  hodnota,
  oznaceni,
  className,
  poOpusteni,
  onChange,
}: {
  hodnota: string;
  oznaceni: string;
  className: string;
  poOpusteni: (hodnota: string) => string;
  onChange: (hodnota: string) => void;
}) {
  const vstup = useOznaceniHodnoty();
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={oznaceni}
      value={hodnota}
      onChange={(udalost) => onChange(udalost.target.value)}
      onFocus={vstup.onFocus}
      onMouseUp={vstup.onMouseUp}
      onBlur={(udalost) => {
        vstup.onBlur();
        const zapis = poOpusteni(udalost.target.value);
        if (zapis !== udalost.target.value) onChange(zapis);
      }}
      className={className}
    />
  );
}

/** Společné datum pro sezony, výjimky, platnost běžného týdne i kontroly. */
export function PoleData({
  hodnota,
  oznaceni,
  onChange,
}: {
  hodnota: string;
  oznaceni: string;
  onChange: (hodnota: string) => void;
}) {
  return (
    <CiselnePole
      hodnota={hodnota}
      oznaceni={oznaceni}
      onChange={onChange}
      poOpusteni={zapisData}
      className="nk-pole min-w-0"
    />
  );
}

/** Společné časové pole pro běžný týden, sezony i výjimky. */
export function PoleCasu({
  hodnota,
  oznaceni,
  onChange,
}: {
  hodnota: string;
  oznaceni: string;
  onChange: (hodnota: string) => void;
}) {
  return (
    <CiselnePole
      hodnota={hodnota}
      oznaceni={oznaceni}
      onChange={onChange}
      poOpusteni={zapisCasu}
      className="nk-pole"
    />
  );
}
