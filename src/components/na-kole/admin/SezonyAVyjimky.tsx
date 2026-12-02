"use client";

import { NA_KOLE_MEZE } from "@/lib/na-kole/model";
import {
  prazdnyDen,
  textDneProPrehled,
  textRozsahu,
  textTydneProPrehled,
  tydenFormulareNezjisteno,
  type DenFormulare,
} from "@/lib/na-kole/admin/provoz";
import type { SezonaFormulare, VyjimkaFormulare } from "@/lib/na-kole/admin/mista";
import { RadekDne, TydenniProvoz } from "@/components/na-kole/admin/TydenniProvoz";

type SezonyAVyjimkyProps = {
  sezony: readonly SezonaFormulare[];
  vyjimky: readonly VyjimkaFormulare[];
  rozbaleneSezony: ReadonlySet<string>;
  rozbaleneVyjimky: ReadonlySet<string>;
  vzorSezony: (id: string) => DenFormulare;
  onSezony: (sezony: SezonaFormulare[]) => void;
  onVyjimky: (vyjimky: VyjimkaFormulare[]) => void;
  onPrepnoutSezonu: (id: string) => void;
  onPrepnoutVyjimku: (id: string) => void;
  onOtevritSezonu: (id: string) => void;
  onOtevritVyjimku: (id: string) => void;
  onVzorSezony: (id: string, den: DenFormulare) => void;
  onHlaseni: (text: string) => void;
};

function noveId(predpona: "s" | "v"): string {
  return `${predpona}${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

function IkonaTuzky() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M11.2 2.2 13.8 4.8 5.2 13.4 2.2 13.8 2.6 10.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function SezonyAVyjimky({
  sezony,
  vyjimky,
  rozbaleneSezony,
  rozbaleneVyjimky,
  vzorSezony,
  onSezony,
  onVyjimky,
  onPrepnoutSezonu,
  onPrepnoutVyjimku,
  onOtevritSezonu,
  onOtevritVyjimku,
  onVzorSezony,
  onHlaseni,
}: SezonyAVyjimkyProps) {
  function pridatSezonu() {
    if (sezony.length >= NA_KOLE_MEZE.sezon) {
      onHlaseni(`Sezon je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.sezon}.`);
      return;
    }
    const id = noveId("s");
    onSezony([...sezony, { id, od: "", do: "", tyden: tydenFormulareNezjisteno() }]);
    onVzorSezony(id, prazdnyDen("otevreno"));
    onOtevritSezonu(id);
  }

  function pridatVyjimku() {
    if (vyjimky.length >= NA_KOLE_MEZE.vyjimek) {
      onHlaseni(
        `Výjimek je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.vyjimek}.`,
      );
      return;
    }
    const id = noveId("v");
    onVyjimky([...vyjimky, { id, od: "", do: "", den: prazdnyDen() }]);
    onOtevritVyjimku(id);
  }

  return (
    <>
      <div className="nk-nadpis-radek">
        <p className="text-sm font-semibold">Sezony</p>
        <button type="button" className="nk-tlacitko" onClick={pridatSezonu}>
          Přidat sezonu
        </button>
      </div>
      <p className="text-sm text-text-jemny">
        Sezona platí od začátku do konce včetně obou dnů a v těch dnech nahradí běžný týden. Pro jeden
        den stačí vyplnit začátek.
      </p>
      <ul className="w-full min-w-0">
        {sezony.map((sezona) => {
          const otevreno = rozbaleneSezony.has(sezona.id);
          const prehled = `${textRozsahu(sezona.od, sezona.do)} · ${textTydneProPrehled(sezona.tyden)}`;
          return (
            <li key={sezona.id} className="border-t border-text-velmiJemny/10">
              <div className="nk-zdroj-radek">
                <button
                  type="button"
                  className="nk-zdroj-nazev"
                  aria-expanded={otevreno}
                  onClick={() => onPrepnoutSezonu(sezona.id)}
                >
                  {prehled}
                </button>
                <button
                  type="button"
                  className="nk-ikonka"
                  aria-label={otevreno ? "Skrýt sezonu" : "Upravit sezonu"}
                  aria-expanded={otevreno}
                  onClick={() => onPrepnoutSezonu(sezona.id)}
                >
                  <IkonaTuzky />
                </button>
              </div>
              {otevreno ? (
                <div className="nk-skupina">
                  <label className="nk-pole-obal">
                    Začátek
                    <input
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={sezona.od}
                      onChange={(udalost) =>
                        onSezony(
                          sezony.map((polozka) =>
                            polozka.id === sezona.id ? { ...polozka, od: udalost.target.value } : polozka,
                          ),
                        )
                      }
                      className="nk-pole min-w-0"
                    />
                  </label>
                  <label className="nk-pole-obal">
                    Konec
                    <input
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={sezona.do}
                      onChange={(udalost) =>
                        onSezony(
                          sezony.map((polozka) =>
                            polozka.id === sezona.id ? { ...polozka, do: udalost.target.value } : polozka,
                          ),
                        )
                      }
                      className="nk-pole min-w-0"
                    />
                  </label>
                  <TydenniProvoz
                    napoveda={false}
                    tyden={sezona.tyden}
                    vzor={vzorSezony(sezona.id)}
                    onVzor={(den) => onVzorSezony(sezona.id, den)}
                    onChange={(tyden) =>
                      onSezony(
                        sezony.map((polozka) => (polozka.id === sezona.id ? { ...polozka, tyden } : polozka)),
                      )
                    }
                    onHlaseni={(text) => {
                      if (text) onHlaseni(text);
                    }}
                  />
                  <button
                    type="button"
                    className="nk-tlacitko"
                    onClick={() => onSezony(sezony.filter((polozka) => polozka.id !== sezona.id))}
                  >
                    Odebrat sezonu
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="nk-nadpis-radek">
        <p className="text-sm font-semibold">Mimořádné výjimky</p>
        <button type="button" className="nk-tlacitko" onClick={pridatVyjimku}>
          Přidat výjimku
        </button>
      </div>
      <p className="text-sm text-text-jemny">
        Výjimka má přednost před sezonou i běžným týdnem. Pro jeden den vyplňte jen začátek. U období
        vyplňte i konec. Oba dny se počítají.
      </p>
      <ul className="w-full min-w-0">
        {vyjimky.map((vyjimka) => {
          const otevreno = rozbaleneVyjimky.has(vyjimka.id);
          const prehled = `${textRozsahu(vyjimka.od, vyjimka.do)} · ${textDneProPrehled(vyjimka.den)}`;
          return (
            <li key={vyjimka.id} className="border-t border-text-velmiJemny/10">
              <div className="nk-zdroj-radek">
                <button
                  type="button"
                  className="nk-zdroj-nazev"
                  aria-expanded={otevreno}
                  onClick={() => onPrepnoutVyjimku(vyjimka.id)}
                >
                  {prehled}
                </button>
                <button
                  type="button"
                  className="nk-ikonka"
                  aria-label={otevreno ? "Skrýt výjimku" : "Upravit výjimku"}
                  aria-expanded={otevreno}
                  onClick={() => onPrepnoutVyjimku(vyjimka.id)}
                >
                  <IkonaTuzky />
                </button>
              </div>
              {otevreno ? (
                <div className="nk-skupina">
                  <label className="nk-pole-obal">
                    Začátek
                    <input
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={vyjimka.od}
                      onChange={(udalost) =>
                        onVyjimky(
                          vyjimky.map((polozka) =>
                            polozka.id === vyjimka.id ? { ...polozka, od: udalost.target.value } : polozka,
                          ),
                        )
                      }
                      className="nk-pole min-w-0"
                    />
                  </label>
                  <label className="nk-pole-obal">
                    Konec
                    <input
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={vyjimka.do}
                      onChange={(udalost) =>
                        onVyjimky(
                          vyjimky.map((polozka) =>
                            polozka.id === vyjimka.id ? { ...polozka, do: udalost.target.value } : polozka,
                          ),
                        )
                      }
                      className="nk-pole min-w-0"
                    />
                  </label>
                  <RadekDne
                    popis="výjimky"
                    oznaceni="výjimky"
                    den={vyjimka.den}
                    onChange={(den) =>
                      onVyjimky(
                        vyjimky.map((polozka) => (polozka.id === vyjimka.id ? { ...polozka, den } : polozka)),
                      )
                    }
                    onHlaseni={(text) => {
                      if (text) onHlaseni(text);
                    }}
                  />
                  <button
                    type="button"
                    className="nk-tlacitko"
                    onClick={() => onVyjimky(vyjimky.filter((polozka) => polozka.id !== vyjimka.id))}
                  >
                    Odebrat výjimku
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
