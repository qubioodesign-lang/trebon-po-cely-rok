import "server-only";

import { nacistVsechnyBranaVzkazy } from "@/lib/brana/vzkaz";
import { maBlobAutentizaci, pouzivaBlobUloziste } from "@/lib/env-blob";
import { nacistPodkladyOdkazu } from "@/lib/na-kole/spoluprace/sit";
import { nacistIdentifikovaneVzkazy } from "@/lib/na-kole/vzkazy/sit";
import {
  hlaseniSchranky,
  odkazNaUpravuProvozu,
  sloucitSchranku,
  type RadekSchranky,
} from "@/lib/na-kole/vzkazy/zprava";

export async function nacistSpolecnouSchranku(oidc: string | null): Promise<{
  radky: RadekSchranky[];
  chyba: string | null;
}> {
  let anonymni: { id: string; text: string; vytvoreno: string }[] = [];
  let stavAnonymnich: "nacteno" | "nedostupne" = "nacteno";
  if (pouzivaBlobUloziste() && !maBlobAutentizaci(oidc)) {
    stavAnonymnich = "nedostupne";
  } else {
    try {
      anonymni = await nacistVsechnyBranaVzkazy(oidc);
    } catch {
      anonymni = [];
      stavAnonymnich = "nedostupne";
    }
  }

  const identifikovane = await nacistIdentifikovaneVzkazy();
  const stavZastavek =
    identifikovane.stav === "nedostupne"
      ? "nedostupne"
      : identifikovane.uplne
        ? "nacteno"
        : "neuplne";
  const vzkazyZastavek = identifikovane.stav === "nacteno" ? identifikovane.vzkazy : [];

  let overeni: "nacteno" | "nedostupne" = "nacteno";
  let mista: { id: string }[] = [];
  let zaznamy: { mistoId: string; generace: string }[] = [];
  try {
    const podklady = await nacistPodkladyOdkazu();
    if (podklady.stav !== "pripraveno") {
      overeni = "nedostupne";
    } else {
      mista = podklady.mista.map((misto) => ({ id: misto.id }));
      zaznamy = podklady.dokument.zaznamy.map((zaznam) => ({
        mistoId: zaznam.mistoId,
        generace: zaznam.generace,
      }));
    }
  } catch {
    overeni = "nedostupne";
  }

  const radky = sloucitSchranku(
    anonymni,
    vzkazyZastavek.map((vzkaz) => ({
      id: vzkaz.id,
      text: vzkaz.text,
      vytvoreno: vzkaz.vytvoreno,
      nazev: vzkaz.nazev,
      uprava:
        overeni === "nacteno"
          ? odkazNaUpravuProvozu(vzkaz.mistoId, vzkaz.generace, mista, zaznamy)
          : null,
    })),
  );

  return {
    radky,
    chyba: hlaseniSchranky({
      anonymni: stavAnonymnich,
      zastavky: stavZastavek,
      overeni,
      maVzkazyZastavek: vzkazyZastavek.length > 0,
    }),
  };
}
