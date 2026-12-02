import type { NaKoleDokument } from "@/lib/na-kole/model";
import type { NacteniZivehoDokumentu } from "./operace";
import { validovatSouborZalohy } from "./obalka";
import { dokumentyPraktickeZkouskyZalohy } from "./zkouska";

/**
 * Čisté zařazení záloh praktické zkoušky.
 * Bezpečnostní zálohu určuje obsah stavu před obnovou.
 * Čas vytvoření se jen přenese k zobrazení.
 */

export const ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY = "20261202T134939661Z-ffc8ce82";

export type CteniZalohyProPrehled =
  | { stav: "chybi" }
  | { stav: "nedostupne" }
  | { stav: "nacteno"; text: string };

export type VstupZalohyPrehledu = {
  id: string;
  vSeznamu: boolean;
  casSouboru: string | null;
  cteni: CteniZalohyProPrehled;
};

export type RadekPrehleduZalohy = {
  id: string;
  vSeznamu: boolean;
  casVytvoreni: string | null;
  casSouboru: string | null;
  existence: "existuje" | "neexistuje" | "neovereno";
  zarazeni: string;
};

export type PrehledZalohZkousky = {
  radky: readonly RadekPrehleduZalohy[];
  puvodni: string;
  bezpecnostni: string;
};

function stejnyDokument(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function popisZivehoDokumentu(cteni: NacteniZivehoDokumentu): string {
  if (cteni.stav === "nedostupne") return "Živý dokument se nepodařilo načíst.";
  if (cteni.stav === "neplatny") return "Živý dokument je neplatný.";
  if (cteni.stav === "neexistuje") return "Živý dokument neexistuje.";
  const prazdny = cteni.dokument.mista.length === 0 ? " Je to platný prázdný dokument." : "";
  return `Živý dokument je platný. Verze ${cteni.dokument.verze}, míst: ${cteni.dokument.mista.length}.${prazdny}`;
}

type Rozbor = {
  id: string;
  vSeznamu: boolean;
  casSouboru: string | null;
  casVytvoreni: string | null;
  existence: RadekPrehleduZalohy["existence"];
  dokument: NaKoleDokument | null;
  platna: boolean;
};

function rozbor(vstup: VstupZalohyPrehledu): Rozbor {
  if (vstup.cteni.stav === "chybi") {
    return {
      id: vstup.id,
      vSeznamu: vstup.vSeznamu,
      casSouboru: vstup.casSouboru,
      casVytvoreni: null,
      existence: "neexistuje",
      dokument: null,
      platna: false,
    };
  }
  if (vstup.cteni.stav === "nedostupne") {
    return {
      id: vstup.id,
      vSeznamu: vstup.vSeznamu,
      casSouboru: vstup.casSouboru,
      casVytvoreni: null,
      existence: "neovereno",
      dokument: null,
      platna: false,
    };
  }
  const validace = validovatSouborZalohy(vstup.cteni.text);
  if (!validace.ok) {
    return {
      id: vstup.id,
      vSeznamu: vstup.vSeznamu,
      casSouboru: vstup.casSouboru,
      casVytvoreni: null,
      existence: "existuje",
      dokument: null,
      platna: false,
    };
  }
  return {
    id: vstup.id,
    vSeznamu: vstup.vSeznamu,
    casSouboru: vstup.casSouboru,
    casVytvoreni: validace.zaloha.vytvoreno,
    existence: "existuje",
    dokument: validace.zaloha.dokument,
    platna: true,
  };
}

function vetaPuvodni(polozka: Rozbor | undefined, puvodni: NaKoleDokument | null): string {
  const id = ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY;
  if (!polozka) return `Původní záloha ${id} se v tomto čtení neověřovala.`;
  if (polozka.existence === "neovereno") {
    return `Původní zálohu ${id} se nepodařilo načíst. Není tím potvrzeno, že soubor chybí.`;
  }
  if (polozka.existence === "neexistuje") {
    return polozka.vSeznamu
      ? `Původní záloha ${id} je v seznamu, ale čtení souboru hlásí, že neexistuje. Tyto dvě zprávy si odporují.`
      : `Původní záloha ${id} v seznamu není a čtení souboru hlásí, že neexistuje.`;
  }
  if (!polozka.platna || !polozka.dokument || !puvodni) {
    return `Soubor ${id} existuje, ale není to platná záloha. Obsah praktické zkoušky se z něj neověřil.`;
  }
  if (stejnyDokument(polozka.dokument, puvodni)) {
    return `Původní záloha ${id} existuje. Její obsah odpovídá dvěma fiktivním místům z praktické zkoušky, ještě před změnou.`;
  }
  return `Soubor ${id} existuje, ale jeho obsah původní záloze praktické zkoušky neodpovídá.`;
}

function vetaBezpecnostni(
  kandidati: readonly string[],
  seznamKompletni: boolean,
  neovereno: boolean,
): string {
  if (!seznamKompletni) {
    return "Úplný seznam záloh se nepodařilo načíst. Bezpečnostní zálohu podle toho nelze určit.";
  }
  if (neovereno) {
    return kandidati.length === 0
      ? "Alespoň jednu zálohu se nepodařilo načíst. Bezpečnostní zálohu proto neoznačuji jednoznačně."
      : `Záloha ${kandidati.join(", ")} má obsah stavu před obnovou, ale jinou zálohu se nepodařilo načíst. Jednoznačně ji proto neoznačuji.`;
  }
  if (kandidati.length === 1) {
    return `Bezpečnostní záloha praktické zkoušky je ${kandidati[0]}. Je v ní jen změněný rybník, hájenka v ní není.`;
  }
  if (kandidati.length === 0) {
    return "Bezpečnostní záloha se podle obsahu nenašla. Má v ní být jen změněný rybník a hájenka v ní být nemá.";
  }
  return `Obsah stavu před obnovou mají zálohy ${kandidati.join(", ")}. Jednu bezpečnostní zálohu z nich nelze určit.`;
}

export function sestavitPrehledZalohZkousky(
  vstupy: readonly VstupZalohyPrehledu[],
  seznamKompletni: boolean,
): PrehledZalohZkousky {
  const ocekavane = dokumentyPraktickeZkouskyZalohy();
  const polozky = vstupy.map(rozbor);
  const puvodniDokument = ocekavane?.puvodni ?? null;
  const predObnovou = ocekavane?.predObnovou ?? null;
  const puvodni = polozky.find((polozka) => polozka.id === ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY);
  const kandidati = predObnovou
    ? polozky
        .filter(
          (polozka) =>
            polozka.id !== ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY &&
            polozka.dokument !== null &&
            stejnyDokument(polozka.dokument, predObnovou),
        )
        .map((polozka) => polozka.id)
    : [];
  const neovereno = polozky.some((polozka) => polozka.existence === "neovereno");
  const jedina =
    seznamKompletni && !neovereno && kandidati.length === 1 ? kandidati[0] : null;

  const radky = [...polozky]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((polozka): RadekPrehleduZalohy => {
      let zarazeni = "Jiná záloha.";
      if (polozka.existence === "neexistuje") zarazeni = "Soubor neexistuje.";
      else if (polozka.existence === "neovereno") {
        zarazeni = "Čtení se nepodařilo. Neznamená to, že soubor chybí.";
      } else if (!polozka.platna) {
        zarazeni = "Soubor se načetl, ale není to platná záloha.";
      } else if (polozka.id === ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY) {
        zarazeni =
          puvodniDokument &&
          polozka.dokument &&
          stejnyDokument(polozka.dokument, puvodniDokument)
            ? "Původní záloha praktické zkoušky."
            : "Má identifikátor původní zálohy, ale obsah zkoušce neodpovídá.";
      } else if (
        puvodniDokument &&
        polozka.dokument &&
        stejnyDokument(polozka.dokument, puvodniDokument)
      ) {
        zarazeni = "Má obsah původní zálohy, ale jiný identifikátor. Bezpečnostní záloha to není.";
      } else if (kandidati.includes(polozka.id)) {
        zarazeni =
          jedina === polozka.id
            ? "Bezpečnostní záloha praktické zkoušky. Zařazeno podle obsahu."
            : "Má obsah stavu před obnovou. Jedna bezpečnostní záloha z toho zatím není.";
      }

      return {
        id: polozka.id,
        vSeznamu: polozka.vSeznamu,
        casVytvoreni: polozka.casVytvoreni,
        casSouboru: polozka.casSouboru,
        existence: polozka.existence,
        zarazeni,
      };
    });

  return {
    radky,
    puvodni: vetaPuvodni(puvodni, puvodniDokument),
    bezpecnostni: ocekavane
      ? vetaBezpecnostni(kandidati, seznamKompletni, neovereno)
      : "Očekávaný obsah praktické zkoušky se nepodařilo sestavit. Zálohy neoznačuji.",
  };
}
