"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  obnovitZalohuAkce,
  obnovitZalohuZeSouboruAkce,
  odstranitZalohuAkce,
  pripravitObnovuZalohyAkce,
  pripravitObnovuZeSouboruAkce,
  vytvoritZalohuAkce,
} from "@/app/na-kole/admin/sprava/zaloha/zalohy-akce";
import { textCasuOperace, textVelikostiSouboru } from "@/lib/na-kole/historie/archiv";
import type { PolozkaSeznamuZaloh } from "@/lib/na-kole/zaloha/operace";

type Potvrzeni =
  | {
      druh: "online";
      id: string;
      vytvoreno: string;
      pocetMist: number;
      otisk: string;
      znacka: string;
    }
  | {
      druh: "soubor";
      text: string;
      vytvoreno: string;
      pocetMist: number;
      otisk: string;
      znacka: string;
    }
  | { druh: "odstraneni"; id: string; popis: string };

function textPoctuMist(pocet: number): string {
  if (pocet === 1) return "1 místo";
  if (pocet >= 2 && pocet <= 4) return `${pocet} místa`;
  return `${pocet} míst`;
}

function popisNeplatne(stav: "neplatna" | "nekompatibilni" | "neoverena"): string {
  if (stav === "nekompatibilni") return "Nekompatibilní záloha. Obnovit ji nelze.";
  if (stav === "neoverena") return "Zálohu se nepodařilo ověřit. Obnovit ji nelze.";
  return "Nečitelná záloha. Obnovit ji nelze.";
}

/** Záchranné zálohy v záložce Záloha. Novou grafiku nezavádí. */
export function NaKoleZalohyPrehled({
  polozky,
  hlaskaSeznamu,
}: {
  polozky: readonly PolozkaSeznamuZaloh[];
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
    const vysledek = await vytvoritZalohuAkce();
    setProbiha(false);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function pripravitOnline(id: string) {
    if (obsazeno) return;
    setProbiha(true);
    setHlaseni(null);
    const priprava = await pripravitObnovuZalohyAkce(id);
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
    const priprava = await pripravitObnovuZeSouboruAkce(text);
    setProbiha(false);
    if (!priprava.ok) {
      setHlaseni(priprava.hlaska);
      return;
    }
    setPotvrzeni({ druh: "soubor", text, ...priprava });
  }

  async function obnovit() {
    if (!potvrzeni || potvrzeni.druh === "odstraneni" || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek =
      potvrzeni.druh === "online"
        ? await obnovitZalohuAkce({
            id: potvrzeni.id,
            otisk: potvrzeni.otisk,
            znacka: potvrzeni.znacka,
          })
        : await obnovitZalohuZeSouboruAkce({
            text: potvrzeni.text,
            otisk: potvrzeni.otisk,
            znacka: potvrzeni.znacka,
          });
    setProbiha(false);
    setPotvrzeni(null);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function odstranit() {
    if (potvrzeni?.druh !== "odstraneni" || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await odstranitZalohuAkce(potvrzeni.id);
    setProbiha(false);
    setPotvrzeni(null);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function stahnout(id: string) {
    if (obsazeno) return;
    setHlaseni(null);
    const odpoved = await fetch(`/api/na-kole/zaloha/stahnout?id=${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (!odpoved.ok) {
      const telo = (await odpoved.json().catch(() => null)) as { chyba?: string } | null;
      setHlaseni(telo?.chyba ?? "Zálohu se nepodařilo stáhnout. Nic nebylo změněno.");
      return;
    }
    const soubor = await odpoved.blob();
    const nazev = nazevZHlavicky(odpoved.headers.get("Content-Disposition")) ?? "na-kole-zaloha.json";
    const adresa = URL.createObjectURL(soubor);
    const odkaz = document.createElement("a");
    odkaz.href = adresa;
    odkaz.download = nazev;
    odkaz.click();
    URL.revokeObjectURL(adresa);
  }

  return (
    <section className="nk-skupina mt-4 min-w-0" aria-labelledby="na-kole-zalohy">
      <h3 id="na-kole-zalohy" className="text-sm font-semibold">
        Záchranné zálohy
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
          aria-label="Soubor zálohy"
          onChange={(udalost) => void nacistSoubor(udalost)}
        />
      </div>
      {potvrzeni && potvrzeni.druh !== "odstraneni" ? (
        <div className="nk-skupina">
          <p className="text-sm text-text">
            Obnovit zálohu z {textCasuOperace(potvrzeni.vytvoreno)}? Obsahuje{" "}
            {textPoctuMist(potvrzeni.pocetMist)}. Obnova nahradí aktuální stav míst. Nejdřív se
            automaticky uloží bezpečnostní záloha současného stavu.
          </p>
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
        <p className="text-sm text-text-jemny">Žádná záchranná záloha tu není.</p>
      ) : null}
      {polozky.length > 0 ? (
        <ul className="min-w-0">
          {polozky.map((polozka) => {
            const mazani = potvrzeni?.druh === "odstraneni" && potvrzeni.id === polozka.id;
            const popis =
              polozka.stav === "platna"
                ? textCasuOperace(polozka.vytvoreno)
                : popisNeplatne(polozka.stav);
            return (
              <li key={polozka.id} className="min-w-0 py-2">
                <p className="text-sm text-text">{popis}</p>
                {polozka.stav === "platna" ? (
                  <p className="text-sm text-text-jemny">
                    {textPoctuMist(polozka.pocetMist)} · {textVelikostiSouboru(polozka.velikostBajtu)}
                  </p>
                ) : null}
                {mazani ? (
                  <div className="nk-skupina">
                    <p className="text-sm text-text">
                      {polozka.stav === "platna"
                        ? `Odstranit zálohu z ${textCasuOperace(polozka.vytvoreno)}?`
                        : "Odstranit tuhle zálohu?"}{" "}
                      Smaže se jen tahle záloha. Místa a Učení zůstanou.
                    </p>
                    <div className="nk-akce">
                      <button
                        type="button"
                        className="nk-tlacitko"
                        disabled={probiha}
                        onClick={() => void odstranit()}
                      >
                        Opravdu odstranit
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
                      onClick={() => setPotvrzeni({ druh: "odstraneni", id: polozka.id, popis })}
                    >
                      Odstranit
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
