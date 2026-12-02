import {
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleZdroj,
} from "@/lib/na-kole/model";
import {
  prelozitHlaseniProvozu,
  sestavitTyden,
  tydenFormulareNezjisteno,
  tydenFormulareZTydne,
  type TydenFormulare,
} from "@/lib/na-kole/admin/provoz";

type NacteniProSeznam = {
  stav: string;
  dokument?: { mista: readonly unknown[] };
};

/**
 * Údaje formuláře místa. Sezony, výjimky, Výběr, kontrola a platnost
 * běžného provozu se při úpravě berou z uloženého místa.
 */

export const NA_KOLE_VYCHOZI_NAROCNOST = 2;

export type CastFormulareMista = "misto" | "provoz" | "zdroje";

export type ChybaFormulareMista = {
  ok: false;
  hlaska: string;
  cast: CastFormulareMista;
};

const VZOR_ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

export type ZapisZdrojeFormulare = {
  id: string;
  nazev: string;
  odkaz: string;
  poznamka: string;
};

export type NavrhMistaFormulare = {
  nazev: string;
  mistopis: string;
  odkazMapy: string;
  verejne: boolean;
  kategorieNarocnosti: 1 | 2 | 3;
  poznamka: string;
  zdroje: readonly ZapisZdrojeFormulare[];
  tyden: TydenFormulare;
};

export function prazdnyNavrhMista(): NavrhMistaFormulare {
  return {
    nazev: "",
    mistopis: "",
    odkazMapy: "",
    verejne: true,
    kategorieNarocnosti: NA_KOLE_VYCHOZI_NAROCNOST,
    poznamka: "",
    zdroje: [],
    tyden: tydenFormulareNezjisteno(),
  };
}

export function navrhZMista(misto: NaKoleMisto): NavrhMistaFormulare {
  return {
    nazev: misto.nazev,
    mistopis: misto.mistopis ?? "",
    odkazMapy: misto.odkazMapy ?? "",
    verejne: misto.verejne,
    kategorieNarocnosti: misto.kategorieNarocnosti,
    poznamka: misto.poznamka ?? "",
    zdroje: misto.zdroje.map((zdroj) => ({
      id: zdroj.id,
      nazev: zdroj.nazev,
      odkaz: zdroj.odkaz ?? "",
      poznamka: zdroj.poznamka ?? "",
    })),
    tyden: tydenFormulareZTydne(misto.bezny.tyden),
  };
}

export function idZNazvu(nazev: string): string | null {
  const bezDiakritiky = nazev.normalize("NFD").replace(/\p{M}/gu, "");
  const id = bezDiakritiky
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return VZOR_ID.test(id) ? id : null;
}

function volitelnyText(hodnota: string): string | null {
  const text = hodnota.trim();
  return text === "" ? null : text;
}

export function castFormulareZCesty(cesta: string): CastFormulareMista {
  if (
    cesta.includes(".bezny") ||
    cesta.includes(".sezony") ||
    cesta.includes(".vyjimky") ||
    cesta.includes(".tyden")
  ) {
    return "provoz";
  }
  if (
    cesta.includes(".zdroje") ||
    cesta.includes("kategorieNarocnosti") ||
    cesta.endsWith(".poznamka")
  ) {
    return "zdroje";
  }
  return "misto";
}

export function otevritCast<T>(otevrene: ReadonlySet<T>, cast: T): Set<T> {
  const dalsi = new Set(otevrene);
  dalsi.add(cast);
  return dalsi;
}

export function prepnoutCast<T>(otevrene: ReadonlySet<T>, cast: T): Set<T> {
  const dalsi = new Set(otevrene);
  if (dalsi.has(cast)) dalsi.delete(cast);
  else dalsi.add(cast);
  return dalsi;
}

/** Jen skutečný https odkaz se smí otevřít v nové záložce. */
export function odkazZdrojeKOtevreni(odkaz: string): string | null {
  try {
    const url = new URL(odkaz.trim());
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function zdrojeZNavrhu(
  zdroje: readonly ZapisZdrojeFormulare[],
): { ok: true; zdroje: NaKoleZdroj[] } | ChybaFormulareMista {
  const hotove: NaKoleZdroj[] = [];
  for (const [index, zdroj] of zdroje.entries()) {
    const nazev = zdroj.nazev.trim();
    const odkaz = zdroj.odkaz.trim();
    const poznamka = zdroj.poznamka.trim();
    if (nazev === "" && odkaz === "" && poznamka === "") continue;
    if (nazev === "") {
      return { ok: false, hlaska: "Každý zdroj potřebuje název.", cast: "zdroje" };
    }
    const id = VZOR_ID.test(zdroj.id) ? zdroj.id : `z${index + 1}`;
    hotove.push({
      id,
      nazev,
      odkaz: odkaz === "" ? null : odkaz,
      poznamka: poznamka === "" ? null : poznamka,
    });
  }
  return { ok: true, zdroje: hotove };
}

function overitMisto(
  misto: unknown,
): { ok: true; misto: NaKoleMisto } | ChybaFormulareMista {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [misto],
  });
  if (!vysledek.ok) {
    const chyba = vysledek.chyby[0];
    const cesta = chyba?.cesta ?? "";
    const cast = castFormulareZCesty(cesta);
    const zprava = chyba?.zprava ?? "Údaje nejsou platné.";
    return {
      ok: false,
      hlaska: cast === "provoz" ? prelozitHlaseniProvozu(cesta, zprava) : zprava,
      cast,
    };
  }
  const ulozene = vysledek.dokument.mista[0];
  if (!ulozene) return { ok: false, hlaska: "Údaje nejsou platné.", cast: "misto" };
  return { ok: true, misto: ulozene };
}

export function sestavitNoveMisto(
  navrh: NavrhMistaFormulare,
): { ok: true; misto: NaKoleMisto } | ChybaFormulareMista {
  const id = idZNazvu(navrh.nazev);
  if (!id) return { ok: false, hlaska: "Název je potřeba doplnit.", cast: "misto" };
  const zdroje = zdrojeZNavrhu(navrh.zdroje);
  if (!zdroje.ok) return zdroje;
  const tyden = sestavitTyden(navrh.tyden);
  if (!tyden.ok) return { ok: false, hlaska: tyden.hlaska, cast: "provoz" };
  if (navrh.kategorieNarocnosti !== 1 && navrh.kategorieNarocnosti !== 2 && navrh.kategorieNarocnosti !== 3) {
    return { ok: false, hlaska: "Náročnost správy musí být 1, 2, nebo 3.", cast: "zdroje" };
  }
  return overitMisto({
    id,
    nazev: navrh.nazev,
    mistopis: volitelnyText(navrh.mistopis),
    odkazMapy: volitelnyText(navrh.odkazMapy),
    verejne: navrh.verejne,
    vyber: { zarazeno: false },
    kategorieNarocnosti: navrh.kategorieNarocnosti,
    zdroje: zdroje.zdroje,
    poznamka: volitelnyText(navrh.poznamka),
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden.tyden },
    sezony: [],
    vyjimky: [],
  });
}

/** Úprava mění údaje formuláře včetně běžného týdne. Ostatní uložené části zůstávají. */
export function sestavitUpravuMista(
  puvodni: NaKoleMisto,
  navrh: NavrhMistaFormulare,
): { ok: true; misto: NaKoleMisto } | ChybaFormulareMista {
  const zdroje = zdrojeZNavrhu(navrh.zdroje);
  if (!zdroje.ok) return zdroje;
  const tyden = sestavitTyden(navrh.tyden);
  if (!tyden.ok) return { ok: false, hlaska: tyden.hlaska, cast: "provoz" };
  if (navrh.kategorieNarocnosti !== 1 && navrh.kategorieNarocnosti !== 2 && navrh.kategorieNarocnosti !== 3) {
    return { ok: false, hlaska: "Náročnost správy musí být 1, 2, nebo 3.", cast: "zdroje" };
  }
  const kopie = JSON.parse(JSON.stringify(puvodni)) as NaKoleMisto;
  return overitMisto({
    ...kopie,
    id: puvodni.id,
    nazev: navrh.nazev,
    mistopis: volitelnyText(navrh.mistopis),
    odkazMapy: volitelnyText(navrh.odkazMapy),
    verejne: navrh.verejne,
    kategorieNarocnosti: navrh.kategorieNarocnosti,
    zdroje: zdroje.zdroje,
    poznamka: volitelnyText(navrh.poznamka),
    bezny: { platnost: kopie.bezny.platnost, tyden: tyden.tyden },
  });
}

function srovnat(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function seraditMistaAbecedne(mista: readonly NaKoleMisto[]): NaKoleMisto[] {
  return [...mista].sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
}

export function filtrovatMista(
  mista: readonly NaKoleMisto[],
  dotaz: string,
): NaKoleMisto[] {
  const hledane = srovnat(dotaz.trim());
  if (hledane === "") return [...mista];
  return mista.filter((misto) => {
    const nazev = srovnat(misto.nazev);
    const mistopis = srovnat(misto.mistopis ?? "");
    return nazev.includes(hledane) || mistopis.includes(hledane);
  });
}

export function jePrazdnyDokument(nacteni: NacteniProSeznam): boolean {
  return nacteni.stav === "platny" && nacteni.dokument?.mista.length === 0;
}

export function jeChybaNacteni(nacteni: NacteniProSeznam): boolean {
  return nacteni.stav !== "platny";
}

export function maSeZachovatFormular(vysledek: { stav: string }): boolean {
  return vysledek.stav !== "ulozeno";
}

export function stejnyDokument(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
