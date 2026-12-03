"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { vyprazdnitNaKoleHistoriiAkce } from "@/app/na-kole/admin/sprava/zaloha/actions";
import {
  textObdobiHistorie,
  textVelikostiSouboru,
  type PrehledNaKoleHistorie,
} from "@/lib/na-kole/historie/archiv";

/** Kompaktní přehled v záložce Záloha. Jednotlivé záznamy nevypisuje. */
export function NaKoleUceniPrehled({ prehled }: { prehled: PrehledNaKoleHistorie }) {
  const router = useRouter();
  const [dukaz, setDukaz] = useState<string | null>(null);
  const [potvrzeni, setPotvrzeni] = useState(false);
  const [probiha, setProbiha] = useState(false);
  const [hlaseni, setHlaseni] = useState<string | null>(null);

  async function stahnout() {
    setHlaseni(null);
    setPotvrzeni(false);
    const odpoved = await fetch("/api/na-kole/historie/stahnout", { cache: "no-store" });
    if (!odpoved.ok) {
      setDukaz(null);
      setHlaseni("Historii se nepodařilo stáhnout. Soubor nebyl přepsán.");
      return;
    }
    const soubor = await odpoved.blob();
    const nazev = nazevZHlavicky(odpoved.headers.get("Content-Disposition"));
    const adresa = URL.createObjectURL(soubor);
    const odkaz = document.createElement("a");
    odkaz.href = adresa;
    odkaz.download = nazev;
    odkaz.click();
    URL.revokeObjectURL(adresa);
    setDukaz(odpoved.headers.get("X-Na-Kole-Historie-Dukaz"));
    setHlaseni("Soubor je stažený. Uložte ho v počítači a teprve potom historii vyprázdněte.");
  }

  async function vyprazdnit() {
    if (!dukaz || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await vyprazdnitNaKoleHistoriiAkce(dukaz);
    setProbiha(false);
    setPotvrzeni(false);
    setDukaz(null);
    setHlaseni(vysledek.hlaska);
    if (vysledek.uspech) router.refresh();
  }

  const lzeVyprazdnit = prehled.stav === "zaznamy" && prehled.pocet > 0 && dukaz !== null;

  return (
    <section className="nk-skupina mt-4 min-w-0" aria-labelledby="na-kole-uceni">
      <h3 id="na-kole-uceni" className="text-sm font-semibold">
        Učení
      </h3>
      {prehled.stav === "chyba" ? (
        <p className="text-sm font-medium text-text" role="status">
          {prehled.hlaska}
        </p>
      ) : (
        <>
          <p className="text-sm text-text">Počet záznamů: {prehled.pocet}</p>
          <p className="text-sm text-text">
            Období:{" "}
            {prehled.obdobi
              ? textObdobiHistorie(prehled.obdobi.od, prehled.obdobi.do)
              : "Zatím tu není žádný záznam."}
          </p>
          <p className="text-sm text-text">Velikost: {textVelikostiSouboru(prehled.velikostBajtu)}</p>
          <div className="nk-akce">
            <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => void stahnout()}>
              Stáhnout JSON
            </button>
            {prehled.pocet > 0 && !potvrzeni ? (
              <button
                type="button"
                className="nk-tlacitko"
                disabled={!lzeVyprazdnit || probiha}
                onClick={() => setPotvrzeni(true)}
              >
                Vyprázdnit historii
              </button>
            ) : null}
          </div>
          {lzeVyprazdnit && potvrzeni ? (
            <div className="nk-skupina">
              <p className="text-sm text-text">
                Před vyprázdněním mějte stažený soubor bezpečně uložený v počítači. Smaže se jen online
                historie. Místa, záchranné zálohy a kulturní Učení zůstanou.
              </p>
              <div className="nk-akce">
                <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => void vyprazdnit()}>
                  {probiha ? "Pracuji…" : "Opravdu vyprázdnit"}
                </button>
                <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => setPotvrzeni(false)}>
                  Ponechat
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
      {hlaseni ? (
        <p className="text-sm font-medium text-text" role="status">
          {hlaseni}
        </p>
      ) : null}
    </section>
  );
}

function nazevZHlavicky(hlavicka: string | null): string {
  const nazev = hlavicka?.match(/filename="([^"]+)"/)?.[1];
  return nazev && nazev.startsWith("na-kole-uceni-") ? nazev : "na-kole-uceni.json";
}
