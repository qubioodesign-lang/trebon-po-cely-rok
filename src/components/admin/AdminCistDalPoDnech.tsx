"use client";

import { useState, type PointerEvent } from "react";
import {
  RASTR_GRAFU,
  indexZPozice,
  indexyPopiskuOsy,
  maximumHodnot,
  popisekBodu,
  popisekOkna,
  popisekOsy,
  posunVyber,
  souradniceBodu,
  stropOsy,
  textCisla,
  textPoctu,
  usekyHodnot,
} from "@/lib/brana/admin/analytika-zobrazeni";
import type {
  BodCistDalDne,
  CistDalDnuObdobiPodklady,
  CistDalPoDnechGrafy,
  MetrikyDnuObdobi,
} from "@/types";

const OBDOBI: ReadonlyArray<{ id: MetrikyDnuObdobi; label: string }> = [
  { id: 7, label: "7 dní" },
  { id: 30, label: "30 dní" },
  { id: 90, label: "90 dní" },
  { id: 365, label: "Rok" },
];

const BARVA = "#1B3A4B";

function textZmeny(hodnota: number | null): string {
  if (hodnota === null) {
    return "bez srovnání";
  }
  const znamenko = hodnota > 0 ? "+" : "";
  return `${znamenko}${textCisla(hodnota)} %`;
}

function formatData(iso: string): string {
  const [rok, mesic, den] = iso.split("-");
  return `${Number(den)}. ${Number(mesic)}. ${rok}`;
}

/** Samostatný graf kliknutí na Číst dál. Nemění stávající časové řady. */
export function AdminCistDalPoDnech({
  podklady,
}: {
  podklady: CistDalPoDnechGrafy | undefined;
}) {
  const [obdobi, setObdobi] = useState<MetrikyDnuObdobi>(7);
  const data = podklady?.[obdobi];

  return (
    <section className="space-y-4 border-t border-text-velmiJemny/20 pt-8">
      <div className="space-y-2 text-center">
        <h2 className="text-lg font-medium text-text">Číst dál</h2>
        <p className="mx-auto max-w-xl text-sm font-light leading-snug text-text-jemny">
          Kliknutí je signál zájmu o pokračování ve čtení, ne důkaz přečtení textu.
          Jedno běžné aktivování společného bloku popisu a Číst dál se počítá jednou.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Období grafu Číst dál">
        {OBDOBI.map((volba) => {
          const aktivni = volba.id === obdobi;
          return (
            <button
              key={volba.id}
              type="button"
              aria-pressed={aktivni}
              onClick={() => setObdobi(volba.id)}
              className={
                aktivni
                  ? "min-h-11 rounded-sm border border-text/40 px-3 text-sm font-medium text-text"
                  : "min-h-11 rounded-sm border border-text-velmiJemny/30 px-3 text-sm font-light text-text-jemny"
              }
            >
              {volba.label}
            </button>
          );
        })}
      </div>

      {data ? (
        <Obdobi data={data} />
      ) : (
        <p className="text-center text-sm text-text-jemny">Měření ještě nezačalo.</p>
      )}
    </section>
  );
}

function Obdobi({ data }: { data: CistDalDnuObdobiPodklady }) {
  const mereniNezacalo = data.merenoOd === null;

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <p className="text-center text-sm leading-snug text-text-jemny">
        {popisekOkna(data.okno, data.rozliseni)}
      </p>
      {mereniNezacalo ? (
        <p className="text-center text-sm leading-snug text-text-jemny">
          Měření začne prvním zaznamenaným kliknutím na Číst dál. Dny předtím se nezobrazují jako nula.
        </p>
      ) : (
        <p className="text-center text-sm leading-snug text-text-jemny">
          Měřeno od {formatData(data.merenoOd ?? "")}. Dny před tímto datem nejsou měřené.
          Chybějící den po začátku je nula.
        </p>
      )}
      <Porovnani data={data} />
      <GrafTela key={data.obdobi} data={data} />
    </div>
  );
}

function Porovnani({ data }: { data: CistDalDnuObdobiPodklady }) {
  if (data.obdobi === 365) {
    return (
      <p className="text-center text-sm leading-snug text-text-jemny">
        Rok je po měsících, bez porovnání s předchozím obdobím.
      </p>
    );
  }

  if (!data.zmenaProcent || !data.predchoziOkno || !data.souctyPredchozi) {
    return (
      <p className="text-center text-sm leading-snug text-text-jemny">
        Porovnání s předchozím obdobím se ukáže, až budou obě období celá po začátku měření.
      </p>
    );
  }

  return (
    <p className="text-center text-sm leading-snug text-text">
      Proti {formatData(data.predchoziOkno.od)} – {formatData(data.predchoziOkno.do)}: Číst dál{" "}
      {textZmeny(data.zmenaProcent.klikCistDal)} (předtím {textPoctu(data.souctyPredchozi.klikCistDal)}).
    </p>
  );
}

function GrafTela({ data }: { data: CistDalDnuObdobiPodklady }) {
  const hodnoty = data.body.map((bod) => bod.klikCistDal);
  const souhrn = `Číst dál ${textPoctu(data.soucty.klikCistDal)}`;

  return (
    <GrafKrivky
      nadpis="Číst dál"
      popis="Součet kliknutí na společný blok popisu a Číst dál v jednotlivých dnech."
      souhrn={souhrn}
      body={data.body}
      hodnoty={hodnoty}
    />
  );
}

function GrafKrivky({
  nadpis,
  popis,
  souhrn,
  body,
  hodnoty,
}: {
  nadpis: string;
  popis: string;
  souhrn: string;
  body: readonly BodCistDalDne[];
  hodnoty: (number | null)[];
}) {
  const [vyber, setVyber] = useState(() => Math.max(0, body.length - 1));
  const index = body.length === 0 ? 0 : Math.min(vyber, body.length - 1);
  const stropGrafu = stropOsy(maximumHodnot([hodnoty]));
  const plotH = RASTR_GRAFU.vyska - RASTR_GRAFU.horni - RASTR_GRAFU.dolni;
  const zaklad = RASTR_GRAFU.horni + plotH;
  const popisky = indexyPopiskuOsy(body.length);
  const bod = body[index];

  function vybratZUdalosti(udalost: PointerEvent<SVGSVGElement>): void {
    const ctm = udalost.currentTarget.getScreenCTM();
    if (!ctm) {
      return;
    }
    let bodSvg: DOMPoint;
    try {
      bodSvg = new DOMPoint(udalost.clientX, udalost.clientY).matrixTransform(ctm.inverse());
    } catch {
      return;
    }
    if (
      !Number.isFinite(bodSvg.x) ||
      !Number.isFinite(bodSvg.y) ||
      bodSvg.x < 0 ||
      bodSvg.y < 0 ||
      bodSvg.x > RASTR_GRAFU.sirka ||
      bodSvg.y > RASTR_GRAFU.vyska
    ) {
      return;
    }
    setVyber(indexZPozice(bodSvg.x, body.length));
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <div className="space-y-1 text-center">
        <h3 className="text-base font-medium text-text">{nadpis}</h3>
        <p className="text-sm leading-snug text-text-jemny">{popis}</p>
        <p className="text-sm leading-snug text-text">{souhrn}</p>
      </div>
      <svg
        viewBox={`0 0 ${RASTR_GRAFU.sirka} ${RASTR_GRAFU.vyska}`}
        className="block h-44 w-full max-w-full touch-pan-y"
        role="img"
        aria-label={nadpis}
        tabIndex={0}
        onPointerDown={vybratZUdalosti}
        onPointerMove={vybratZUdalosti}
        onKeyDown={(udalost) => {
          if (udalost.key === "ArrowLeft") {
            udalost.preventDefault();
            setVyber((aktualni) => posunVyber(aktualni, -1, body.length));
          }
          if (udalost.key === "ArrowRight") {
            udalost.preventDefault();
            setVyber((aktualni) => posunVyber(aktualni, 1, body.length));
          }
        }}
      >
        {[0, 0.5, 1].map((pomer) => {
          const y = RASTR_GRAFU.horni + plotH - pomer * plotH;
          const hodnota = stropGrafu * pomer;
          return (
            <g key={pomer}>
              <line
                x1={RASTR_GRAFU.levy}
                x2={RASTR_GRAFU.sirka - RASTR_GRAFU.pravy}
                y1={y}
                y2={y}
                stroke="#E4E0DA"
                strokeWidth="1"
              />
              <text x={RASTR_GRAFU.levy - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#6B6B6B">
                {textCisla(hodnota)}
              </text>
            </g>
          );
        })}
        {usekyHodnot(hodnoty).map((usek) => {
          const bodyUseku = usek.map((poradi) => {
            const hodnota = hodnoty[poradi] ?? 0;
            return souradniceBodu(poradi, body.length, hodnota, stropGrafu);
          });
          const klic = `cist-dal-${usek[0]}`;
          if (bodyUseku.length === 1) {
            const jediny = bodyUseku[0];
            return <circle key={klic} cx={jediny?.x} cy={jediny?.y} r="3.5" fill={BARVA} />;
          }
          return (
            <polyline
              key={klic}
              points={bodyUseku.map((souradnice) => `${souradnice.x},${souradnice.y}`).join(" ")}
              fill="none"
              stroke={BARVA}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
        {bod ? (
          <line
            x1={souradniceBodu(index, body.length, 0, stropGrafu).x}
            x2={souradniceBodu(index, body.length, 0, stropGrafu).x}
            y1={RASTR_GRAFU.horni}
            y2={zaklad}
            stroke="#1B3A4B"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        ) : null}
        {hodnoty[index] !== null && hodnoty[index] !== undefined ? (
          <circle
            cx={souradniceBodu(index, body.length, hodnoty[index] ?? 0, stropGrafu).x}
            cy={souradniceBodu(index, body.length, hodnoty[index] ?? 0, stropGrafu).y}
            r="4"
            fill="#FAF8F5"
            stroke={BARVA}
            strokeWidth="2"
          />
        ) : null}
        {popisky.map((poradi) => {
          const popisek = body[poradi];
          if (!popisek) {
            return null;
          }
          const x = souradniceBodu(poradi, body.length, 0, stropGrafu).x;
          return (
            <text key={poradi} x={x} y={RASTR_GRAFU.vyska - 8} textAnchor="middle" fontSize="10" fill="#6B6B6B">
              {popisekOsy(popisek)}
            </text>
          );
        })}
      </svg>
      <div className="space-y-1 text-center text-sm leading-snug text-text" aria-live="polite">
        <p className="font-medium">{bod ? popisekBodu(bod) : "Bez údajů"}</p>
        <p>
          <span className="text-text-jemny">Číst dál: </span>
          {textPoctu(hodnoty[index] ?? null)}
        </p>
      </div>
    </div>
  );
}
