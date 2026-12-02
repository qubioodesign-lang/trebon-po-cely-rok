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
  odkazZdrojeKOtevreni,
  otevritCast,
  prazdnyNavrhMista,
  prepnoutCast,
  type CastFormulareMista,
  type NavrhMistaFormulare,
  type ZapisZdrojeFormulare,
} from "@/lib/na-kole/admin/mista";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import type { NaKoleMisto } from "@/lib/na-kole/model";

const VSTUP =
  "min-h-11 w-full border border-text-velmiJemny/25 bg-transparent px-2 text-base text-text outline-none focus:border-text-jemny/50";

const TLACITKO =
  "inline-flex min-h-11 items-center rounded-sm border border-text-velmiJemny/30 px-3 text-sm text-text-jemny disabled:opacity-50";

const NAROCNOST = [
  { hodnota: 1, barva: "#3f7d4e", text: "1 spolehlivý zdroj" },
  { hodnota: 2, barva: "#c4922a", text: "2 nepravidelný zdroj" },
  { hodnota: 3, barva: "#cf9168", text: "3 vlastní zjišťování" },
] as const;

type CastDetailu = "misto" | "provoz" | "zdroje" | "nahled";

const CASTI: ReadonlyArray<{ id: CastDetailu; nazev: string }> = [
  { id: "misto", nazev: "Místo" },
  { id: "provoz", nazev: "Provoz" },
  { id: "zdroje", nazev: "Zdroje a kontrola" },
  { id: "nahled", nazev: "Veřejné zobrazení" },
];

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

function zdrojeSChybou(zdroje: readonly ZapisZdrojeFormulare[]): string[] {
  return zdroje
    .filter((zdroj) => {
      const nazev = zdroj.nazev.trim();
      const odkaz = zdroj.odkaz.trim();
      const poznamka = zdroj.poznamka.trim();
      if (nazev === "" && (odkaz !== "" || poznamka !== "")) return true;
      return odkaz !== "" && odkazZdrojeKOtevreni(odkaz) === null;
    })
    .map((zdroj) => zdroj.id);
}

function Sipka({ otevreno }: { otevreno: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden
      className={`shrink-0 text-text-jemny ${otevreno ? "rotate-90" : ""}`}
    >
      <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IkonaOdkazu() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M6 3.5H3.5v9h9V10M9 3.5h3.5V7M12.5 3.5 7 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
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
  const [otevrene, setOtevrene] = useState<Set<CastDetailu>>(
    () => new Set(rezim === "nove" ? ["misto"] : []),
  );
  const [rozbaleneZdroje, setRozbaleneZdroje] = useState<Set<string>>(() => new Set());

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

  function zobrazitChybu(text: string, cast?: CastFormulareMista) {
    setHlaska(text);
    if (!cast) return;
    setOtevrene((stav) => otevritCast(stav, cast));
    if (cast === "zdroje") {
      const chybne = zdrojeSChybou(navrh.zdroje);
      if (chybne.length > 0) {
        setRozbaleneZdroje((stav) => {
          const dalsi = new Set(stav);
          for (const id of chybne) dalsi.add(id);
          return dalsi;
        });
      }
    }
    queueMicrotask(() => {
      document.getElementById(`na-kole-cast-${cast}`)?.scrollIntoView({ block: "nearest" });
    });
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
        zobrazitChybu(vysledek.hlaska, vysledek.stav === "neulozeno" ? vysledek.cast : undefined);
        return;
      }
      if (dalsi) {
        setNavrh(prazdnyNavrhMista());
        setOtevrene(new Set(["misto"]));
        setRozbaleneZdroje(new Set());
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

  function pridatZdroj() {
    const id = noveIdZdroje();
    zmenit({
      zdroje: [...navrh.zdroje, { id, nazev: "", odkaz: "", poznamka: "" }],
    });
    setRozbaleneZdroje((stav) => otevritCast(stav, id));
  }

  return (
    <form
      className="min-w-0"
      onSubmit={(udalost) => {
        udalost.preventDefault();
        void ulozit(false);
      }}
    >
      <header className="mb-1">
        <h2 className="brana-nadpis-sekce">
          {rezim === "nove" ? "Nové místo" : navrh.nazev.trim() || "Místo"}
          {puvodni?.vyber.zarazeno ? (
            <span className="ml-1" aria-label="ve Výběru">
              ★
            </span>
          ) : null}
        </h2>
        {hlaska ? <p className="mt-1 text-sm text-text">{hlaska}</p> : null}
      </header>

      {CASTI.map((cast) => {
        const otevreno = otevrene.has(cast.id);
        return (
          <section key={cast.id} id={`na-kole-cast-${cast.id}`} className="border-b border-text-velmiJemny/15">
            <h3>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-medium text-text"
                aria-expanded={otevreno}
                onClick={() => setOtevrene((stav) => prepnoutCast(stav, cast.id))}
              >
                {cast.nazev}
                <Sipka otevreno={otevreno} />
              </button>
            </h3>
            {otevreno ? (
              <div className="space-y-2 pb-3">
                {cast.id === "misto" ? (
                  <>
                    <label className="block text-sm text-text">
                      Název
                      <input
                        value={navrh.nazev}
                        onChange={(udalost) => zmenit({ nazev: udalost.target.value })}
                        className={`${VSTUP} mt-0.5`}
                      />
                    </label>
                    <label className="block text-sm text-text">
                      Místopis
                      <input
                        value={navrh.mistopis}
                        onChange={(udalost) => zmenit({ mistopis: udalost.target.value })}
                        className={`${VSTUP} mt-0.5`}
                      />
                    </label>
                    <label className="block text-sm text-text">
                      Odkaz Mapy.com
                      <input
                        type="url"
                        inputMode="url"
                        value={navrh.odkazMapy}
                        onChange={(udalost) => zmenit({ odkazMapy: udalost.target.value })}
                        className={`${VSTUP} mt-0.5`}
                      />
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-sm text-text">
                      <input
                        type="checkbox"
                        checked={navrh.verejne}
                        onChange={(udalost) => zmenit({ verejne: udalost.target.checked })}
                        className="h-5 w-5"
                      />
                      Veřejně viditelné
                    </label>
                    {navrh.verejne ? null : (
                      <p className="text-sm text-text-jemny">Skryté místo v seznamu zůstane.</p>
                    )}
                  </>
                ) : null}

                {cast.id === "provoz" ? (
                  <p className="text-sm text-text-jemny">
                    Otevírací dobu, sezony a výjimky doplníme v další etapě. Nové místo má provoz nezjištěný.
                  </p>
                ) : null}

                {cast.id === "zdroje" ? (
                  <>
                    <ul>
                      {navrh.zdroje.map((zdroj) => {
                        const odkaz = odkazZdrojeKOtevreni(zdroj.odkaz);
                        const rozbaleno = rozbaleneZdroje.has(zdroj.id);
                        const nazev = zdroj.nazev.trim() || "Nový zdroj";
                        return (
                          <li key={zdroj.id} className="border-t border-text-velmiJemny/10">
                            <div className="flex min-w-0 items-center">
                              {odkaz ? (
                                <a
                                  href={odkaz}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-11 min-w-0 flex-1 items-center truncate text-sm text-text"
                                >
                                  {nazev}
                                </a>
                              ) : (
                                <span className="inline-flex min-h-11 min-w-0 flex-1 items-center truncate text-sm text-text">
                                  {nazev}
                                </span>
                              )}
                              {odkaz ? (
                                <a
                                  href={odkaz}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Otevřít odkaz zdroje ${nazev}`}
                                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-text-jemny"
                                >
                                  <IkonaOdkazu />
                                </a>
                              ) : null}
                              <button
                                type="button"
                                aria-label={`Upravit zdroj ${nazev}`}
                                aria-expanded={rozbaleno}
                                className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-text-jemny"
                                onClick={() => setRozbaleneZdroje((stav) => prepnoutCast(stav, zdroj.id))}
                              >
                                <IkonaTuzky />
                              </button>
                            </div>
                            {rozbaleno ? (
                              <div className="space-y-2 pb-2">
                                <label className="block text-sm text-text">
                                  Název zdroje
                                  <input
                                    value={zdroj.nazev}
                                    onChange={(udalost) => zmenitZdroj(zdroj.id, { nazev: udalost.target.value })}
                                    className={`${VSTUP} mt-0.5`}
                                  />
                                </label>
                                <label className="block text-sm text-text">
                                  Odkaz zdroje
                                  <input
                                    type="url"
                                    inputMode="url"
                                    value={zdroj.odkaz}
                                    onChange={(udalost) => zmenitZdroj(zdroj.id, { odkaz: udalost.target.value })}
                                    className={`${VSTUP} mt-0.5`}
                                  />
                                </label>
                                <label className="block text-sm text-text">
                                  Poznámka ke zdroji
                                  <textarea
                                    value={zdroj.poznamka}
                                    rows={2}
                                    onChange={(udalost) =>
                                      zmenitZdroj(zdroj.id, { poznamka: udalost.target.value })
                                    }
                                    className={`${VSTUP} mt-0.5 py-1`}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="min-h-11 text-sm text-text-jemny"
                                  onClick={() =>
                                    zmenit({
                                      zdroje: navrh.zdroje.filter((polozka) => polozka.id !== zdroj.id),
                                    })
                                  }
                                >
                                  Odebrat zdroj
                                </button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    <button type="button" className={TLACITKO} onClick={pridatZdroj}>
                      Přidat zdroj
                    </button>
                    <fieldset className="space-y-1">
                      <legend className="text-sm text-text">Náročnost správy</legend>
                      <div className="flex flex-wrap">
                        {NAROCNOST.map((volba) => (
                          <label
                            key={volba.hodnota}
                            className="flex min-h-11 items-center gap-2 pr-3 text-sm text-text"
                          >
                            <input
                              type="radio"
                              name="narocnost"
                              checked={navrh.kategorieNarocnosti === volba.hodnota}
                              onChange={() => zmenit({ kategorieNarocnosti: volba.hodnota })}
                              className="h-5 w-5"
                            />
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: volba.barva }}
                              aria-hidden
                            />
                            {volba.text}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <p className="text-sm text-text-jemny">Termíny kontrol doplníme v další etapě.</p>
                    <label className="block text-sm text-text">
                      Interní poznámka
                      <textarea
                        value={navrh.poznamka}
                        rows={3}
                        onChange={(udalost) => zmenit({ poznamka: udalost.target.value })}
                        className={`${VSTUP} mt-0.5 py-1`}
                      />
                    </label>
                  </>
                ) : null}

                {cast.id === "nahled" ? (
                  <p className="text-sm text-text-jemny">Náhled pro návštěvníky doplníme později.</p>
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}

      <div className="flex flex-wrap gap-2 pt-3">
        <button type="submit" disabled={probiha} className={TLACITKO}>
          Uložit
        </button>
        {rezim === "nove" ? (
          <button type="button" disabled={probiha} className={TLACITKO} onClick={() => void ulozit(true)}>
            Uložit a přidat další
          </button>
        ) : null}
        <Link href={zpet} className={TLACITKO}>
          Zpět
        </Link>
      </div>

      {rezim === "uprava" && puvodni ? (
        <div className="pt-2">
          {potvrzeni ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={probiha} className={TLACITKO} onClick={() => void odstranit()}>
                Opravdu odstranit
              </button>
              <button type="button" className={TLACITKO} onClick={() => setPotvrzeni(false)}>
                Ponechat
              </button>
            </div>
          ) : (
            <button type="button" className={TLACITKO} onClick={() => setPotvrzeni(true)}>
              Odstranit místo
            </button>
          )}
        </div>
      ) : null}
    </form>
  );
}
