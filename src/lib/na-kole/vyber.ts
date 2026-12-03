import type { NaKoleMisto } from "@/lib/na-kole/model";

/** Ruční změna Výběru. Pořadí se samo nepřepočítává podle názvu. */
export type NaKoleAkceVyberu = "zaradit" | "odebrat" | "nahoru" | "dolu";

export type VysledekAkceVyberu =
  | { ok: true; bezeZmeny: true; mista: readonly NaKoleMisto[] }
  | {
      ok: true;
      bezeZmeny: false;
      mista: readonly NaKoleMisto[];
      zmenena: readonly NaKoleMisto[];
    }
  | { ok: false; hlaska: string };

function jeVeVyberu(
  misto: NaKoleMisto,
): misto is NaKoleMisto & { vyber: { zarazeno: true; poradi: number } } {
  return misto.vyber.zarazeno;
}

/** Redakční pořadí. Stejné číslo nerozhoduje název, ale identifikátor. */
export function seraditVyber(mista: readonly NaKoleMisto[]): NaKoleMisto[] {
  return mista.filter(jeVeVyberu).sort((a, b) => {
    const rozdil = a.vyber.poradi - b.vyber.poradi;
    return rozdil !== 0 ? rozdil : a.id.localeCompare(b.id);
  });
}

/** Místa mimo Výběr, česky podle názvu. */
export function seraditOstatni(mista: readonly NaKoleMisto[]): NaKoleMisto[] {
  return mista
    .filter((misto) => !misto.vyber.zarazeno)
    .sort((a, b) => a.nazev.localeCompare(b.nazev, "cs") || a.id.localeCompare(b.id));
}

function sPoradim(misto: NaKoleMisto, poradi: number): NaKoleMisto {
  if (misto.vyber.zarazeno && misto.vyber.poradi === poradi) return misto;
  return { ...misto, vyber: { zarazeno: true, poradi } };
}

function bezVyberu(misto: NaKoleMisto): NaKoleMisto {
  if (!misto.vyber.zarazeno) return misto;
  return { ...misto, vyber: { zarazeno: false } };
}

function slozit(puvodni: readonly NaKoleMisto[], vyber: readonly NaKoleMisto[]): NaKoleMisto[] {
  const veVyberu = new Map(vyber.map((misto) => [misto.id, misto]));
  return puvodni.map((misto) => veVyberu.get(misto.id) ?? bezVyberu(misto));
}

function zmenena(pred: readonly NaKoleMisto[], po: readonly NaKoleMisto[]): NaKoleMisto[] {
  const puvodni = new Map(pred.map((misto) => [misto.id, JSON.stringify(misto)]));
  return po.filter((misto) => puvodni.get(misto.id) !== JSON.stringify(misto));
}

function uzavrit(puvodni: readonly NaKoleMisto[], po: readonly NaKoleMisto[]): VysledekAkceVyberu {
  const zmeny = zmenena(puvodni, po);
  if (zmeny.length === 0) return { ok: true, bezeZmeny: true, mista: puvodni };
  return { ok: true, bezeZmeny: false, mista: po, zmenena: zmeny };
}

function ocislovat(vyber: readonly NaKoleMisto[]): NaKoleMisto[] {
  return vyber.map((misto, index) => sPoradim(misto, index + 1));
}

/**
 * Změní jen zařazení a pořadí. Viditelnost ani ostatní údaje místa nemění.
 * Nově zařazené místo jde na konec. Výsledné pořadí je 1…n bez mezer.
 */
export function aplikovatVyber(
  mista: readonly NaKoleMisto[],
  id: string,
  akce: NaKoleAkceVyberu,
): VysledekAkceVyberu {
  const misto = mista.find((polozka) => polozka.id === id);
  if (!misto) return { ok: false, hlaska: "Místo už v dokumentu není. Výběr se nezměnil." };

  const vyber = seraditVyber(mista);
  const index = vyber.findIndex((polozka) => polozka.id === id);

  if (akce === "zaradit") {
    if (index >= 0) return { ok: true, bezeZmeny: true, mista };
    return uzavrit(mista, slozit(mista, ocislovat([...vyber, misto])));
  }

  if (akce === "odebrat") {
    if (index < 0) return { ok: true, bezeZmeny: true, mista };
    return uzavrit(
      mista,
      slozit(
        mista,
        ocislovat(vyber.filter((polozka) => polozka.id !== id)),
      ),
    );
  }

  if (index < 0) return { ok: false, hlaska: "Místo ve Výběru není. Pořadí se nezměnilo." };
  const cil = akce === "nahoru" ? index - 1 : index + 1;
  if (cil < 0 || cil >= vyber.length) return { ok: true, bezeZmeny: true, mista };
  const dalsi = [...vyber];
  const soucasne = dalsi[index];
  const soused = dalsi[cil];
  if (!soucasne || !soused) return { ok: false, hlaska: "Pořadí se nepodařilo změnit." };
  dalsi[index] = soused;
  dalsi[cil] = soucasne;
  return uzavrit(mista, slozit(mista, ocislovat(dalsi)));
}
