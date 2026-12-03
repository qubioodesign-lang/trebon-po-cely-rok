import {
  textObdobiHistorie,
  textVelikostiSouboru,
  type PrehledNaKoleHistorie,
} from "@/lib/na-kole/historie/archiv";

/** Kompaktní přehled v záložce Záloha. Jednotlivé záznamy nevypisuje. */
export function NaKoleUceniPrehled({ prehled }: { prehled: PrehledNaKoleHistorie }) {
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
          <a className="nk-tlacitko" href="/api/na-kole/historie/stahnout">
            Stáhnout JSON
          </a>
        </>
      )}
    </section>
  );
}
