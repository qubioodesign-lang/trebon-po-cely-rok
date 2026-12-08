import { BranaAdminAnalytikaGrafy } from "@/components/brana/admin/BranaAdminAnalytikaGrafy";
import { NaKoleAdminAnalytikaGrafy } from "@/components/na-kole/admin/NaKoleAdminAnalytikaGrafy";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { SpolecnaAnalytikaGrafy } from "@/components/na-kole/admin/SpolecnaAnalytikaGrafy";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { nacistPodkladyGrafuProAdministraci } from "@/lib/brana/analytika/cteni-administrace";
import {
  BRANA_ANALYTIKA_GRAF_OBDOBI,
  type BranaAnalytikaGrafObdobi,
  type PodkladyGrafuBrany,
} from "@/lib/brana/analytika/grafy";
import {
  nacistPodkladyGrafuNaKole,
  nacistPodkladySpolecne,
} from "@/lib/na-kole/analytika/podklady-grafu";

export const dynamic = "force-dynamic";

/**
 * Společná analytika. Čtení soubor nezakládá a nic nezapisuje.
 */
export default async function StrankaNaKoleAnalytika() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const ted = new Date();
  const [vysledky, kolo, spolecne] = await Promise.all([
    Promise.all(BRANA_ANALYTIKA_GRAF_OBDOBI.map((obdobi) => nacistPodkladyGrafuProAdministraci(obdobi, ted))),
    nacistPodkladyGrafuNaKole(ted),
    nacistPodkladySpolecne(ted),
  ]);
  const chyba = vysledky.find((vysledek) => !vysledek.ok);
  const podklady = chyba
    ? null
    : Object.fromEntries(
        BRANA_ANALYTIKA_GRAF_OBDOBI.map((obdobi, index) => {
          const vysledek = vysledky[index];
          return [obdobi, vysledek?.ok ? bezObalky(vysledek) : null];
        }),
      );
  const mesto =
    podklady && jeKompletni(podklady)
      ? { stav: "pripraveno" as const, podklady }
      : {
          stav: (chyba && !chyba.ok && chyba.duvod === "poskozeny-dokument" ? "poskozeno" : "nedostupne") as
            | "poskozeno"
            | "nedostupne",
        };

  return (
    <NaKoleAdminObal aktivniCast="analytika">
      <SpolecnaAnalytikaGrafy
        mesto={mesto}
        kolo={kolo}
        spolecne={spolecne}
        grafMesta={BranaAdminAnalytikaGrafy}
        grafKola={NaKoleAdminAnalytikaGrafy}
      />
    </NaKoleAdminObal>
  );
}

function bezObalky(vysledek: { ok: true } & PodkladyGrafuBrany): PodkladyGrafuBrany {
  const { ok: _ok, ...podklady } = vysledek;
  return podklady;
}

function jeKompletni(
  podklady: Partial<Record<BranaAnalytikaGrafObdobi, PodkladyGrafuBrany | null>>,
): podklady is Record<BranaAnalytikaGrafObdobi, PodkladyGrafuBrany> {
  return BRANA_ANALYTIKA_GRAF_OBDOBI.every((obdobi) => podklady[obdobi] != null);
}
