import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { seraditMista } from "@/lib/na-kole/pohledy";
import { NA_KOLE_UKAZKOVA_MISTA } from "@/lib/na-kole/ukazkova-data";

export default async function StrankaNaKoleZastavky() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const { vyber, ostatni } = seraditMista(NA_KOLE_UKAZKOVA_MISTA);

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="zastavky">
      <section className="space-y-8" aria-labelledby="na-kole-admin-zastavky">
        <header className="space-y-2">
          <h2 id="na-kole-admin-zastavky" className="brana-nadpis-sekce">
            Zastávky
          </h2>
          <p className="brana-text-jemny">Ukázková data jen ke čtení.</p>
        </header>

        <div className="space-y-3">
          <h3 className="text-sm font-medium text-text">Výběr</h3>
          <ul className="space-y-3">
            {vyber.map((misto) => (
              <li key={misto.id}>
                <p className="text-sm font-medium text-text">{misto.nazev}</p>
                <p className="text-sm font-light text-text-jemny">
                  {misto.lokalita ?? "bez lokality"}
                  {misto.poradiVyberu !== null
                    ? ` · pořadí ${misto.poradiVyberu}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-medium text-text">Ostatní</h3>
          <ul className="space-y-3">
            {ostatni.map((misto) => (
              <li key={misto.id}>
                <p className="text-sm font-medium text-text">{misto.nazev}</p>
                <p className="text-sm font-light text-text-jemny">
                  {misto.lokalita ?? "bez lokality"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </NaKoleAdminObal>
  );
}
