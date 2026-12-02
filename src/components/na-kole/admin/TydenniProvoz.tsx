"use client";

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
};

export function TydenniProvoz({ tyden, onChange, vzor, onVzor, onHlaseni }: TydenniProvozProps) {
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
      <p className="text-sm text-text-jemny">
        Od–do je celý interval. Od znamená známý začátek a neznámý konec. Nezjištěno není zavřeno.
        Sezony a výjimky doplníme v další etapě.
      </p>
      <fieldset className="nk-pole-obal">
        <legend>Stejná doba</legend>
        <EditorDne popis="stejnou dobu" den={vzor} onChange={onVzor} onHlaseni={onHlaseni} />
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
        <EditorDne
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

function EditorDne({
  klic,
  popis,
  den,
  onChange,
  onHlaseni,
}: {
  klic?: NaKoleDen;
  popis: string;
  den: DenFormulare;
  onChange: (den: DenFormulare) => void;
  onHlaseni: (text: string | null) => void;
}) {
  const nazev = klic ? `v ${popis}` : "stejné doby";
  return (
    <div
      className={`flex w-full min-w-0 max-w-[600px] flex-wrap items-center gap-2 ${
        klic ? "border-t border-text-velmiJemny/10" : ""
      }`}
    >
      {klic ? <span className="w-7 shrink-0 text-sm">{NAZVY_DNU[klic].kratce}</span> : null}
      <div className="w-[9.25rem] max-w-full shrink-0">
        <select
          aria-label={klic ? `Provoz ${nazev}` : "Stejná doba"}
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
          <input
            type="time"
            step={60}
            aria-label={`Otevřeno od ${nazev}`}
            value={den.od}
            onChange={(udalost) => onChange(zmenitOd(den, udalost.target.value))}
            className="nk-pole"
          />
        </div>
      ) : null}
      {den.stav === "otevreno"
        ? den.intervaly.map((interval, index) => (
            <span key={`${klic ?? "vzor"}-${index}`} className="inline-flex min-w-0 flex-wrap items-center gap-2">
              <span className="w-[7.5rem] max-w-full shrink-0">
                <input
                  type="time"
                  step={60}
                  aria-label={`Začátek ${index + 1} ${nazev}`}
                  value={interval.od}
                  onChange={(udalost) => onChange(zmenitInterval(den, index, "od", udalost.target.value))}
                  className="nk-pole"
                />
              </span>
              <span className="text-sm text-text-jemny" aria-hidden>
                –
              </span>
              <span className="w-[7.5rem] max-w-full shrink-0">
                <input
                  type="time"
                  step={60}
                  aria-label={`Konec ${index + 1} ${nazev}`}
                  value={interval.do}
                  onChange={(udalost) => onChange(zmenitInterval(den, index, "do", udalost.target.value))}
                  className="nk-pole"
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
