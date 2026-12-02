"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  odstranitMistoAkce,
  ulozitMistoAkce,
  ulozitNoveMistoAkce,
} from "@/app/na-kole/admin/sprava/mista/actions";
import {
  prazdnyNavrhMista,
  type NavrhMistaFormulare,
  type ZapisZdrojeFormulare,
} from "@/lib/na-kole/admin/mista";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import type { NaKoleMisto } from "@/lib/na-kole/model";

const VSTUP =
  "min-h-11 w-full border border-text-velmiJemny/25 bg-transparent px-3 text-base text-text outline-none focus:border-text-jemny/50";

const NAROCNOST = [
  { hodnota: 1, barva: "#3f7d4e", text: "1 – spolehlivý zdroj" },
  { hodnota: 2, barva: "#c4922a", text: "2 – nepravidelný zdroj" },
  { hodnota: 3, barva: "#cf9168", text: "3 – vlastní zjišťování" },
] as const;

type FormularMistaProps = {
  rezim: "nove" | "uprava";
  puvodni: NaKoleMisto | null;
  vychozi: NavrhMistaFormulare;
  hledani: string;
  pocatecniHlaska: string | null;
};

function adresaSeznamu(hledani: string, stav: "ulozeno" | "odstraneno", id?: string): string {
  const parametry = new URLSearchParams();
  if (hledani.trim() !== "") parametry.set("q", hledani.trim());
  parametry.set(stav, "1");
  const kotva = id ? `#misto-${id}` : "";
  return `${naKoleAdminCesta("sprava/mista")}?${parametry.toString()}${kotva}`;
}

function adresaZpet(hledani: string, id: string | null): string {
  const parametry = new URLSearchParams();
  if (hledani.trim() !== "") parametry.set("q", hledani.trim());
  const dotaz = parametry.toString();
  const zaklad = naKoleAdminCesta("sprava/mista");
  const kotva = id ? `#misto-${id}` : "";
  return `${zaklad}${dotaz === "" ? "" : `?${dotaz}`}${kotva}`;
}

function noveIdZdroje(): string {
  const nahoda = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `z${nahoda}`;
}

export function FormularMista({
  rezim,
  puvodni,
  vychozi,
  hledani,
  pocatecniHlaska,
}: FormularMistaProps) {
  const router = useRouter();
  const [navrh, setNavrh] = useState<NavrhMistaFormulare>(vychozi);
  const [hlaska, setHlaska] = useState<string | null>(pocatecniHlaska);
  const [probiha, setProbiha] = useState(false);
  const [potvrzeni, setPotvrzeni] = useState(false);

  const zpet = adresaZpet(hledani, puvodni?.id ?? null);

  function zmenit(zmena: Partial<NavrhMistaFormulare>) {
    setNavrh((stav) => ({ ...stav, ...zmena }));
    setHlaska(null);
  }

  function zmenitZdroj(id: string, zmena: Partial<ZapisZdrojeFormulare>) {
    setNavrh((stav) => ({
      ...stav,
      zdroje: stav.zdroje.map((zdroj) => (zdroj.id === id ? { ...zdroj, ...zmena } : zdroj)),
    }));
    setHlaska(null);
  }

  async function ulozit(dalsi: boolean) {
    if (probiha) return;
    setProbiha(true);
    setHlaska(null);
    try {
      const vysledek =
        rezim === "nove" || !puvodni
          ? await ulozitNoveMistoAkce(navrh)
          : await ulozitMistoAkce(puvodni, navrh);
      if (vysledek.stav !== "ulozeno") {
        setHlaska(vysledek.hlaska);
        return;
      }
      if (dalsi) {
        setNavrh(prazdnyNavrhMista());
        setHlaska("Uloženo.");
        router.replace(`${naKoleAdminCesta("sprava/mista/nove")}?ulozeno=1`);
        router.refresh();
        return;
      }
      router.push(adresaSeznamu(hledani, "ulozeno", vysledek.id));
      router.refresh();
    } catch {
      setHlaska("Údaje se nepodařilo uložit. Rozpracované údaje zůstávají.");
    } finally {
      setProbiha(false);
    }
  }

  async function odstranit() {
    if (probiha || !puvodni) return;
    setProbiha(true);
    setHlaska(null);
    try {
      const vysledek = await odstranitMistoAkce(puvodni);
      if (vysledek.stav !== "ulozeno") {
        setHlaska(vysledek.hlaska);
        return;
      }
      router.push(adresaSeznamu(hledani, "odstraneno"));
      router.refresh();
    } catch {
      setHlaska("Místo se nepodařilo odstranit. Rozpracované údaje zůstávají.");
    } finally {
      setProbiha(false);
    }
  }

  return (
    <form
      className="min-w-0 space-y-8"
      onSubmit={(udalost) => {
        udalost.preventDefault();
        void ulozit(false);
      }}
    >
      <header className="space-y-2">
        <h2 className="brana-nadpis-sekce">{rezim === "nove" ? "Nové místo" : "Místo"}</h2>
        {hlaska ? <p className="text-sm text-text">{hlaska}</p> : null}
      </header>

      <section className="space-y-4" aria-labelledby="na-kole-misto-udaje">
        <h3 id="na-kole-misto-udaje" className="text-sm font-medium text-text">
          Místo
        </h3>
        <label className="block space-y-2 text-sm text-text">
          <span>Název</span>
          <input
            required
            value={navrh.nazev}
            onChange={(udalost) => zmenit({ nazev: udalost.target.value })}
            className={VSTUP}
          />
        </label>
        <label className="block space-y-2 text-sm text-text">
          <span>Místopis</span>
          <input
            value={navrh.mistopis}
            onChange={(udalost) => zmenit({ mistopis: udalost.target.value })}
            className={VSTUP}
          />
        </label>
        <label className="block space-y-2 text-sm text-text">
          <span>Odkaz Mapy.com</span>
          <input
            type="url"
            inputMode="url"
            value={navrh.odkazMapy}
            onChange={(udalost) => zmenit({ odkazMapy: udalost.target.value })}
            className={VSTUP}
          />
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm text-text">
          <input
            type="checkbox"
            checked={navrh.verejne}
            onChange={(udalost) => zmenit({ verejne: udalost.target.checked })}
            className="h-5 w-5"
          />
          Veřejně viditelné
        </label>
        <p className="brana-text-velmi-jemny">
          Skrytí místo neodebere. V seznamu zůstane označené jako skryté.
        </p>
        <fieldset className="space-y-2">
          <legend className="text-sm text-text">Náročnost správy</legend>
          {NAROCNOST.map((volba) => (
            <label key={volba.hodnota} className="flex min-h-11 items-center gap-3 text-sm text-text">
              <input
                type="radio"
                name="narocnost"
                checked={navrh.kategorieNarocnosti === volba.hodnota}
                onChange={() => zmenit({ kategorieNarocnosti: volba.hodnota })}
                className="h-5 w-5"
              />
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: volba.barva }}
                aria-hidden
              />
              {volba.text}
            </label>
          ))}
        </fieldset>
        {puvodni?.vyber.zarazeno ? (
          <p className="text-sm text-text-jemny">Místo je ve Výběru.</p>
        ) : (
          <p className="text-sm text-text-jemny">Místo není ve Výběru.</p>
        )}
      </section>

      <section className="space-y-3 border-t border-text-velmiJemny/15 pt-6" aria-labelledby="na-kole-provoz">
        <h3 id="na-kole-provoz" className="text-sm font-medium text-text">
          Provoz
        </h3>
        <p className="brana-text-jemny">
          Otevírací dobu, sezony a výjimky doplníme v další etapě. Nové místo má provoz nezjištěný.
        </p>
      </section>

      <section className="space-y-4 border-t border-text-velmiJemny/15 pt-6" aria-labelledby="na-kole-zdroje">
        <h3 id="na-kole-zdroje" className="text-sm font-medium text-text">
          Zdroje a kontrola
        </h3>
        <ul className="space-y-6">
          {navrh.zdroje.map((zdroj, index) => (
            <li key={zdroj.id} className="space-y-3">
              <p className="text-sm text-text-jemny">Zdroj {index + 1}</p>
              <label className="block space-y-2 text-sm text-text">
                <span>Název zdroje</span>
                <input
                  value={zdroj.nazev}
                  onChange={(udalost) => zmenitZdroj(zdroj.id, { nazev: udalost.target.value })}
                  className={VSTUP}
                />
              </label>
              <label className="block space-y-2 text-sm text-text">
                <span>Odkaz zdroje</span>
                <input
                  type="url"
                  inputMode="url"
                  value={zdroj.odkaz}
                  onChange={(udalost) => zmenitZdroj(zdroj.id, { odkaz: udalost.target.value })}
                  className={VSTUP}
                />
              </label>
              <label className="block space-y-2 text-sm text-text">
                <span>Poznámka ke zdroji</span>
                <textarea
                  value={zdroj.poznamka}
                  rows={3}
                  onChange={(udalost) => zmenitZdroj(zdroj.id, { poznamka: udalost.target.value })}
                  className={`${VSTUP} py-2`}
                />
              </label>
              <button
                type="button"
                className="min-h-11 text-sm text-text-jemny"
                onClick={() =>
                  zmenit({ zdroje: navrh.zdroje.filter((polozka) => polozka.id !== zdroj.id) })
                }
              >
                Odebrat zdroj
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="tlacitko-klidne"
          onClick={() =>
            zmenit({
              zdroje: [
                ...navrh.zdroje,
                { id: noveIdZdroje(), nazev: "", odkaz: "", poznamka: "" },
              ],
            })
          }
        >
          Přidat zdroj
        </button>
        <p className="brana-text-jemny">Termíny kontrol doplníme v další etapě.</p>
        <label className="block space-y-2 text-sm text-text">
          <span>Interní poznámka</span>
          <textarea
            value={navrh.poznamka}
            rows={5}
            onChange={(udalost) => zmenit({ poznamka: udalost.target.value })}
            className={`${VSTUP} py-2`}
          />
        </label>
      </section>

      <section className="space-y-2 border-t border-text-velmiJemny/15 pt-6" aria-labelledby="na-kole-nahled">
        <h3 id="na-kole-nahled" className="text-sm font-medium text-text">
          Veřejné zobrazení
        </h3>
        <p className="brana-text-jemny">Náhled pro návštěvníky doplníme později.</p>
      </section>

      <div className="flex flex-wrap gap-3 border-t border-text-velmiJemny/15 pt-6">
        <button type="submit" disabled={probiha} className="tlacitko-klidne disabled:opacity-50">
          Uložit
        </button>
        {rezim === "nove" ? (
          <button
            type="button"
            disabled={probiha}
            className="tlacitko-klidne disabled:opacity-50"
            onClick={() => void ulozit(true)}
          >
            Uložit a přidat další
          </button>
        ) : null}
        <Link href={zpet} className="tlacitko-klidne">
          Zpět
        </Link>
      </div>

      {rezim === "uprava" && puvodni ? (
        <div className="space-y-3 border-t border-text-velmiJemny/15 pt-6">
          {potvrzeni ? (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={probiha}
                className="tlacitko-klidne disabled:opacity-50"
                onClick={() => void odstranit()}
              >
                Opravdu odstranit
              </button>
              <button
                type="button"
                className="tlacitko-klidne"
                onClick={() => setPotvrzeni(false)}
              >
                Ponechat
              </button>
            </div>
          ) : (
            <button type="button" className="tlacitko-klidne" onClick={() => setPotvrzeni(true)}>
              Odstranit místo
            </button>
          )}
        </div>
      ) : null}
    </form>
  );
}
