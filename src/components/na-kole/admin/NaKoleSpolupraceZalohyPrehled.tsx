"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  obnovitSpolupraciZeSouboruAkce,
  obnovitZalohuSpolupraceAkce,
  pripravitObnovuSpolupraceZeSouboruAkce,
  pripravitObnovuZalohySpolupraceAkce,
  smazatZalohuSpolupraceAkce,
  vytvoritZalohuSpolupraceAkce,
} from "@/app/na-kole/admin/sprava/zaloha/spoluprace-akce";
import { textCasuOperace, textVelikostiSouboru } from "@/lib/na-kole/historie/archiv";
import type { PolozkaSeznamuZalohySpoluprace } from "@/lib/na-kole/zaloha-spoluprace/operace";

type PotvrzeniObnovy = {
  vytvoreno: string;
  vety: readonly string[];
  otisk: string;
  znacka: string;
  znackaMist: string;
};

type Potvrzeni =
  | ({ druh: "online"; id: string } & PotvrzeniObnovy)
  | ({ druh: "soubor"; text: string } & PotvrzeniObnovy)
  | { druh: "smazani"; id: string; popis: string };

function textPoctuZastavek(pocet: number): string {
  const tvar = pocet === 1 ? "zastávka" : pocet >= 2 && pocet <= 4 ? "zastávky" : "zastávek";
  return `${pocet} ${tvar} se záznamem`;
}

function popisNeplatne(stav: "neplatna" | "nekompatibilni" | "neoverena"): string {
  if (stav === "nekompatibilni") return "Nekompatibilní záloha. Stáhnout ani obnovit ji nelze.";
  if (stav === "neoverena") return "Zálohu se nepodařilo ověřit. Stáhnout ani obnovit ji nelze.";
  return "Nečitelná záloha. Stáhnout ani obnovit ji nelze.";
}

/** Zálohy spolupráce v existující sekci Záloha. Novou grafiku nezavádí. */
export function NaKoleSpolupraceZalohyPrehled({
  polozky,
  hlaskaSeznamu,
}: {
  polozky: readonly PolozkaSeznamuZalohySpoluprace[];
  hlaskaSeznamu: string | null;
}) {
  const router = useRouter();
  const souborRef = useRef<HTMLInputElement>(null);
  const [potvrzeni, setPotvrzeni] = useState<Potvrzeni | null>(null);
  const [probiha, setProbiha] = useState(false);
  const [hlaseni, setHlaseni] = useState<string | null>(null);
  const obsazeno = probiha || potvrzeni !== null;

  async function vytvorit() {
    if (obsazeno) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await vytvoritZalohuSpolupraceAkce();
    setProbiha(false);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function pripravitOnline(id: string) {
    if (obsazeno) return;
    setProbiha(true);
    setHlaseni(null);
    const priprava = await pripravitObnovuZalohySpolupraceAkce(id);
    setProbiha(false);
    if (!priprava.ok) {
      setHlaseni(priprava.hlaska);
      return;
    }
    setPotvrzeni({ druh: "online", id, ...priprava });
  }

  async function nacistSoubor(udalost: ChangeEvent<HTMLInputElement>) {
    const soubor = udalost.target.files?.[0];
    udalost.target.value = "";
    if (!soubor || obsazeno) return;
    setProbiha(true);
    setHlaseni(null);
    const text = await soubor.text();
    const priprava = await pripravitObnovuSpolupraceZeSouboruAkce(text);
    setProbiha(false);
    if (!priprava.ok) {
      setHlaseni(priprava.hlaska);
      return;
    }
    setPotvrzeni({ druh: "soubor", text, ...priprava });
  }

  async function obnovit() {
    if (!potvrzeni || potvrzeni.druh === "smazani" || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek =
      potvrzeni.druh === "online"
        ? await obnovitZalohuSpolupraceAkce({
            id: potvrzeni.id,
            otisk: potvrzeni.otisk,
            znacka: potvrzeni.znacka,
            znackaMist: potvrzeni.znackaMist,
          })
        : await obnovitSpolupraciZeSouboruAkce({
            text: potvrzeni.text,
            otisk: potvrzeni.otisk,
            znacka: potvrzeni.znacka,
            znackaMist: potvrzeni.znackaMist,
          });
    setProbiha(false);
    setPotvrzeni(null);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function smazat() {
    if (potvrzeni?.druh !== "smazani" || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await smazatZalohuSpolupraceAkce(potvrzeni.id);
    setProbiha(false);
    setPotvrzeni(null);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function stahnout(id: string) {
    if (obsazeno) return;
    setHlaseni(null);
    const odpoved = await fetch(
      `/api/na-kole/zaloha/spoluprace/stahnout?id=${encodeURIComponent(id)}`,
      { cache: "no-store" },
    );
    if (!odpoved.ok) {
      const telo = (await odpoved.json().catch(() => null)) as { chyba?: string } | null;
      setHlaseni(telo?.chyba ?? "Zálohu se nepodařilo stáhnout. Nic nebylo změněno.");
      return;
    }
    const soubor = await odpoved.blob();
    const nazev =
      nazevZHlavicky(odpoved.headers.get("Content-Disposition")) ?? "na-kole-spoluprace-zaloha.json";
    const adresa = URL.createObjectURL(soubor);
    const odkaz = document.createElement("a");
    odkaz.href = adresa;
    odkaz.download = nazev;
    odkaz.click();
    URL.revokeObjectURL(adresa);
  }

  return (
    <section className="nk-skupina mt-4 min-w-0" aria-labelledby="na-kole-zalohy-spoluprace">
      <h3 id="na-kole-zalohy-spoluprace" className="text-sm font-semibold">
        Spolupráce
      </h3>
      <div className="nk-akce">
        <button type="button" className="nk-tlacitko" disabled={obsazeno} onClick={() => void vytvorit()}>
          Vytvořit zálohu
        </button>
        <button
          type="button"
          className="nk-tlacitko"
          disabled={obsazeno}
          onClick={() => souborRef.current?.click()}
        >
          Obnovit ze souboru
        </button>
        <input
          ref={souborRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Soubor zálohy spolupráce"
          onChange={(udalost) => void nacistSoubor(udalost)}
        />
      </div>
      {potvrzeni && potvrzeni.druh !== "smazani" ? (
        <div className="nk-skupina">
          <p className="text-sm text-text">
            Obnovit zálohu spolupráce z {textCasuOperace(potvrzeni.vytvoreno)}? Pokud se má
            něco přepsat, nejdřív se uloží a ověří bezpečnostní záloha současného stavu. Zastávky,
            provoz, Výběr, Učení a Vzkazy se nezmění.
          </p>
          {potvrzeni.vety.map((veta) => (
            <p key={veta} className="text-sm text-text">
              {veta}
            </p>
          ))}
          <div className="nk-akce">
            <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => void obnovit()}>
              Opravdu obnovit
            </button>
            <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => setPotvrzeni(null)}>
              Ponechat
            </button>
          </div>
        </div>
      ) : null}
      {hlaskaSeznamu ? (
        <p className="text-sm font-medium text-text" role="status">
          {hlaskaSeznamu}
        </p>
      ) : null}
      {polozky.length === 0 && !hlaskaSeznamu ? (
        <p className="text-sm text-text-jemny">Žádná záloha spolupráce tu není.</p>
      ) : null}
      {polozky.length > 0 ? (
        <ul className="min-w-0">
          {polozky.map((polozka) => {
            const mazani = potvrzeni?.druh === "smazani" && potvrzeni.id === polozka.id;
            const popis =
              polozka.stav === "platna" ? textCasuOperace(polozka.vytvoreno) : popisNeplatne(polozka.stav);
            return (
              <li key={polozka.id} className="min-w-0 py-2">
                <p className="text-sm text-text">{popis}</p>
                {polozka.stav === "platna" ? (
                  <p className="text-sm text-text-jemny">
                    {textPoctuZastavek(polozka.pocetZastavek)} · {textVelikostiSouboru(polozka.velikostBajtu)}
                  </p>
                ) : null}
                {mazani ? (
                  <div className="nk-skupina">
                    <p className="text-sm text-text">
                      {polozka.stav === "platna"
                        ? `Smazat zálohu z ${textCasuOperace(polozka.vytvoreno)}?`
                        : "Smazat tuhle zálohu?"}{" "}
                      Smaže se jen tahle záloha. Spolupráce, místa a Učení zůstanou.
                    </p>
                    <div className="nk-akce">
                      <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => void smazat()}>
                        Opravdu smazat
                      </button>
                      <button
                        type="button"
                        className="nk-tlacitko"
                        disabled={probiha}
                        onClick={() => setPotvrzeni(null)}
                      >
                        Ponechat
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="nk-akce">
                    {polozka.stav === "platna" ? (
                      <>
                        <button
                          type="button"
                          className="nk-tlacitko"
                          disabled={obsazeno}
                          onClick={() => void stahnout(polozka.id)}
                        >
                          Stáhnout
                        </button>
                        <button
                          type="button"
                          className="nk-tlacitko"
                          disabled={obsazeno}
                          onClick={() => void pripravitOnline(polozka.id)}
                        >
                          Obnovit
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      className="nk-tlacitko"
                      disabled={obsazeno}
                      onClick={() => setPotvrzeni({ druh: "smazani", id: polozka.id, popis })}
                    >
                      Smazat
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {hlaseni ? (
        <p className="text-sm font-medium text-text" role="status">
          {hlaseni}
        </p>
      ) : null}
    </section>
  );
}

function nazevZHlavicky(hlavicka: string | null): string | null {
  const nalezeny = hlavicka?.match(/filename="([^"]+)"/);
  return nalezeny?.[1] ?? null;
}
