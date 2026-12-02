import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
  type NaKoleZdroj,
} from "@/lib/na-kole/model";

type NacteniProSeznam = {
  stav: string;
  dokument?: { mista: readonly unknown[] };
};

/**
 * Údaje formuláře místa. Provoz, sezony, výjimky, Výběr a kontrola
 * se tu nemění a při úpravě se berou z uloženého místa.
 */

export const NA_KOLE_VYCHOZI_NAROCNOST = 2;

const VZOR_ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const nezjisteno: NaKoleStavDne = { stav: "nezjisteno" };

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

function tydenNezjisteno(): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, nezjisteno])) as NaKoleTyden;
}

function zdrojeZNavrhu(
  zdroje: readonly ZapisZdrojeFormulare[],
): { ok: true; zdroje: NaKoleZdroj[] } | { ok: false; hlaska: string } {
  const hotove: NaKoleZdroj[] = [];
  for (const [index, zdroj] of zdroje.entries()) {
    const nazev = zdroj.nazev.trim();
    const odkaz = zdroj.odkaz.trim();
    const poznamka = zdroj.poznamka.trim();
    if (nazev === "" && odkaz === "" && poznamka === "") continue;
    if (nazev === "") return { ok: false, hlaska: "Každý zdroj potřebuje název." };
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
): { ok: true; misto: NaKoleMisto } | { ok: false; hlaska: string } {
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [misto],
  });
  if (!vysledek.ok) {
    return { ok: false, hlaska: vysledek.chyby[0]?.zprava ?? "Údaje nejsou platné." };
  }
  const ulozene = vysledek.dokument.mista[0];
  if (!ulozene) return { ok: false, hlaska: "Údaje nejsou platné." };
  return { ok: true, misto: ulozene };
}

export function sestavitNoveMisto(
  navrh: NavrhMistaFormulare,
): { ok: true; misto: NaKoleMisto } | { ok: false; hlaska: string } {
  const id = idZNazvu(navrh.nazev);
  if (!id) return { ok: false, hlaska: "Název je potřeba doplnit." };
  const zdroje = zdrojeZNavrhu(navrh.zdroje);
  if (!zdroje.ok) return zdroje;
  if (navrh.kategorieNarocnosti !== 1 && navrh.kategorieNarocnosti !== 2 && navrh.kategorieNarocnosti !== 3) {
    return { ok: false, hlaska: "Náročnost správy musí být 1, 2, nebo 3." };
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
    bezny: { platnost: { typ: "neomezena" }, tyden: tydenNezjisteno() },
    sezony: [],
    vyjimky: [],
  });
}

/** Úprava mění jen údaje formuláře. Provoz a ostatní uložené části zůstávají. */
export function sestavitUpravuMista(
  puvodni: NaKoleMisto,
  navrh: NavrhMistaFormulare,
): { ok: true; misto: NaKoleMisto } | { ok: false; hlaska: string } {
  const zdroje = zdrojeZNavrhu(navrh.zdroje);
  if (!zdroje.ok) return zdroje;
  if (navrh.kategorieNarocnosti !== 1 && navrh.kategorieNarocnosti !== 2 && navrh.kategorieNarocnosti !== 3) {
    return { ok: false, hlaska: "Náročnost správy musí být 1, 2, nebo 3." };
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
