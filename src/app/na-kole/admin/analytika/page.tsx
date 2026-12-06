import {
  NaKoleAdminAnalytikaGrafy,
  StazeniHistorie,
} from "@/components/na-kole/admin/NaKoleAdminAnalytikaGrafy";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { nacistPodkladyGrafuNaKole } from "@/lib/na-kole/analytika/podklady-grafu";

export const dynamic = "force-dynamic";

/**
 * Grafy nad měsíčními souhrny. Čtení soubor nezakládá a nic nezapisuje.
 */
export default async function StrankaNaKoleAnalytika() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const nacteni = await nacistPodkladyGrafuNaKole();
  const hlaseni =
    nacteni.stav === "mimoTest"
      ? "Měření běží jen v testovacím náhledu."
      : nacteni.stav === "poskozeno"
        ? "Uložená analytika je poškozená a nebyla přepsána. Součty se nezobrazují jako nuly."
        : nacteni.stav === "nedostupne"
          ? "Analytiku se nepodařilo načíst. Toto není nulová návštěvnost."
          : null;

  return (
    <NaKoleAdminObal aktivniCast="analytika">
      {nacteni.stav === "pripraveno" ? (
        <NaKoleAdminAnalytikaGrafy podklady={nacteni.podklady} />
      ) : (
        <div className="max-w-[600px] space-y-3">
          {nacteni.stav === "mimoTest" ? null : <StazeniHistorie />}
          <p className="brana-text-jemny">{hlaseni}</p>
        </div>
      )}
    </NaKoleAdminObal>
  );
}
