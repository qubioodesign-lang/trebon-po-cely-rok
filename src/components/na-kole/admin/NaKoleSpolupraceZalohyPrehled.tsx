"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  smazatZalohuSpolupraceAkce,
  vytvoritZalohuSpolupraceAkce,
} from "@/app/na-kole/admin/sprava/zaloha/spoluprace-akce";
import { textCasuOperace, textVelikostiSouboru } from "@/lib/na-kole/historie/archiv";
import type { PolozkaSeznamuZalohySpoluprace } from "@/lib/na-kole/zaloha-spoluprace/operace";

function textPoctuZastavek(pocet: number): string {
  const tvar = pocet === 1 ? "zastávka" : pocet >= 2 && pocet <= 4 ? "zastávky" : "zastávek";
  return `${pocet} ${tvar} se záznamem`;
}

function popisNeplatne(stav: "neplatna" | "nekompatibilni" | "neoverena"): string {
  if (stav === "nekompatibilni") return "Nekompatibilní záloha. Stáhnout ji nelze.";
  if (stav === "neoverena") return "Zálohu se nepodařilo ověřit. Stáhnout ji nelze.";
  return "Nečitelná záloha. Stáhnout ji nelze.";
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
  const [mazaneId, setMazaneId] = useState<string | null>(null);
  const [probiha, setProbiha] = useState(false);
  const [hlaseni, setHlaseni] = useState<string | null>(null);
  const obsazeno = probiha || mazaneId !== null;

  async function vytvorit() {
    if (obsazeno) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await vytvoritZalohuSpolupraceAkce();
    setProbiha(false);
    setHlaseni(vysledek.hlaska);
    if (vysledek.ok) router.refresh();
  }

  async function smazat() {
    if (mazaneId === null || probiha) return;
    setProbiha(true);
    setHlaseni(null);
    const vysledek = await smazatZalohuSpolupraceAkce(mazaneId);
    setProbiha(false);
    setMazaneId(null);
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
      </div>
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
            const mazani = mazaneId === polozka.id;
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
                        onClick={() => setMazaneId(null)}
                      >
                        Ponechat
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="nk-akce">
                    {polozka.stav === "platna" ? (
                      <button
                        type="button"
                        className="nk-tlacitko"
                        disabled={obsazeno}
                        onClick={() => void stahnout(polozka.id)}
                      >
                        Stáhnout
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="nk-tlacitko"
                      disabled={obsazeno}
                      onClick={() => setMazaneId(polozka.id)}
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
