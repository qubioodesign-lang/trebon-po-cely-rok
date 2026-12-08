"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useBranaVerejnaCesta } from "@/lib/brana/use-brana-cesty";

export function BranaInformace() {
  const router = useRouter();
  const branaDomov = useBranaVerejnaCesta("dnes");

  const zavritStranku = useCallback(() => {
    router.push(branaDomov);
  }, [router, branaDomov]);

  return (
    <div className="relative mx-auto flex h-dvh w-full max-w-md flex-col">
      <div
        className="min-h-0 flex-1 overflow-y-auto px-6 pb-8"
        style={{
          paddingTop: "calc(4.5rem + env(safe-area-inset-top, 0px))",
        }}
      >
        <div className="brana-informace-text">
          <h1>BRÁNA do Třeboně</h1>
          <p>BRÁNA do Třeboně je dostupná na adrese trebondnes.cz.</p>
          <p>
            Přináší přehled událostí ve městě a informací o zastávkách na kole v okolí Třeboně.
          </p>
          <p>
            BRÁNA přináší výběr událostí a informací z Třeboně a okolí.
          </p>
          <p>
            Informace vycházejí z veřejně dostupných zdrojů. Přestože jsou
            průběžně aktualizovány, mohou obsahovat nepřesnosti nebo se
            změnit bez předchozího upozornění.
          </p>
          <p>
            Za aktuálnost termínů, programů, podmínek účasti a případné
            změny či zrušení událostí odpovídají jejich pořadatelé. Před
            návštěvou doporučujeme ověřit podrobnosti přímo u pořadatele.
          </p>
          <p>
            Obsah BRÁNY vzniká vlastní redakční prací a také osobním získáváním informací. Systematické přebírání redakčního obsahu bez souhlasu autora není dovoleno.
          </p>
          <p>
            Analytika neukládá jména, e-mailové adresy, IP adresy ani přesné
            souřadnice. V prohlížeči používá jednoduché značky pro rozlišení
            návštěv a návratů. Souhrnné údaje se uchovávají nejvýše 400 dní.
          </p>
          <p>
            Vzkazy lze odesílat anonymně, bez uvedení kontaktních údajů.
          </p>
          <h2>Kontakt</h2>
          <p>
            <a href="mailto:trebonpocelyrok@gmail.com">
              trebonpocelyrok@gmail.com
            </a>
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={zavritStranku}
        className="brana-vzkaz-zavrit absolute right-6 top-8"
        aria-label="Zavřít"
      >
        ✕
      </button>
    </div>
  );
}
