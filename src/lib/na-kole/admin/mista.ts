import {
  NA_KOLE_MEZE,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleSezona,
  type NaKoleVyjimka,
  type NaKoleZdroj,
} from "@/lib/na-kole/model";
import {
  NAZVY_DNU,
  denFormulareZeStavu,
  prelozitHlaseniProvozu,
  pripravitDen,
  isoDatum,
  sestavitTyden,
  textRozsahu,
  zapisData,
  tydenFormulareNezjisteno,
  tydenFormulareZTydne,
  type DenFormulare,
  type TydenFormulare,
} from "@/lib/na-kole/admin/provoz";

type NacteniProSeznam = {
  stav: string;
  dokument?: { mista: readonly unknown[] };
};

/**
 * Údaje formuláře místa. Výběr, kontrola a platnost běžného provozu
 * se při úpravě berou z uloženého místa. Sezony a výjimky jsou ve formuláři.
 */

export const NA_KOLE_VYCHOZI_NAROCNOST = 2;

export type CastFormulareMista = "misto" | "provoz" | "zdroje";

export type ChybaFormulareMista = {
  ok: false;
  hlaska: string;
  cast: CastFormulareMista;
  sezony?: readonly string[];
  vyjimky?: readonly string[];
};

export type SezonaFormulare = {
  id: string;
  od: string;
  do: string;
  tyden: TydenFormulare;
};

export type VyjimkaFormulare = {
  id: string;
  od: string;
  do: string;
  den: DenFormulare;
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
  sezony: readonly SezonaFormulare[];
  vyjimky: readonly VyjimkaFormulare[];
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
    sezony: [],
    vyjimky: [],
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
    sezony: misto.sezony.map((sezona) => ({
      id: sezona.id,
      od: zapisData(sezona.od),
      do: zapisData(sezona.do),
      tyden: tydenFormulareZTydne(sezona.tyden),
    })),
    vyjimky: misto.vyjimky.map((vyjimka) => ({
      id: vyjimka.id,
      od: zapisData(vyjimka.od),
      do: zapisData(vyjimka.do),
      den: denFormulareZeStavu(vyjimka.udaj),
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

function chybaProvozu(
  hlaska: string,
  sezony?: readonly string[],
  vyjimky?: readonly string[],
): ChybaFormulareMista {
  return {
    ok: false,
    hlaska,
    cast: "provoz",
    ...(sezony && sezony.length > 0 ? { sezony } : {}),
    ...(vyjimky && vyjimky.length > 0 ? { vyjimky } : {}),
  };
}

function platneId(id: string, nahrada: string): string {
  return VZOR_ID.test(id) ? id : nahrada;
}

function datumRozsahu(
  odZapis: string,
  doZapis: string,
  id: string,
  vyjimka: boolean,
): { ok: true; od: string; do: string } | ChybaFormulareMista {
  const zacatek = odZapis.trim();
  const sezony = vyjimka ? undefined : [id];
  const vyjimky = vyjimka ? [id] : undefined;
  if (zacatek === "") {
    return chybaProvozu(
      vyjimka ? "U výjimky doplňte datum začátku." : "U sezony doplňte datum začátku.",
      sezony,
      vyjimky,
    );
  }
  const od = isoDatum(zacatek);
  const konec = isoDatum(doZapis.trim() === "" ? zacatek : doZapis);
  if (!od || !konec) {
    return chybaProvozu(
      vyjimka ? "U výjimky zadejte platné datum." : "U sezony zadejte platné datum.",
      sezony,
      vyjimky,
    );
  }
  return { ok: true, od, do: konec };
}

type RozsahSId = { id: string; od: string; do: string };

function obdobiZVstupu(misto: unknown): { sezony: RozsahSId[]; vyjimky: RozsahSId[] } {
  if (!misto || typeof misto !== "object") return { sezony: [], vyjimky: [] };
  const zaznam = misto as { sezony?: unknown; vyjimky?: unknown };
  return { sezony: rozsahySId(zaznam.sezony), vyjimky: rozsahySId(zaznam.vyjimky) };
}

function rozsahySId(hodnota: unknown): RozsahSId[] {
  if (!Array.isArray(hodnota)) return [];
  const nalezene: RozsahSId[] = [];
  for (const polozka of hodnota) {
    if (!polozka || typeof polozka !== "object") continue;
    const zaznam = polozka as { id?: unknown; od?: unknown; do?: unknown };
    if (typeof zaznam.id !== "string") continue;
    nalezene.push({
      id: zaznam.id,
      od: typeof zaznam.od === "string" ? zaznam.od : "",
      do: typeof zaznam.do === "string" ? zaznam.do : "",
    });
  }
  return nalezene;
}

function rozbalitZChyby(
  cesta: string,
  zprava: string,
  obdobi: { sezony: readonly RozsahSId[]; vyjimky: readonly RozsahSId[] },
): { sezony?: readonly string[]; vyjimky?: readonly string[] } {
  const par = /překrývají: ([a-z0-9-]+) a ([a-z0-9-]+)/.exec(zprava);
  if (par && cesta.includes(".sezony") && !cesta.includes(".tyden")) return { sezony: [par[1], par[2]] };
  if (par && cesta.includes(".vyjimky") && !cesta.includes(".udaj")) return { vyjimky: [par[1], par[2]] };
  const sezona = /sezony\[(\d+)\]/.exec(cesta);
  if (sezona) {
    const id = obdobi.sezony[Number(sezona[1])]?.id;
    return id ? { sezony: [id] } : {};
  }
  if (cesta.includes(".sezony")) return { sezony: obdobi.sezony.map((polozka) => polozka.id) };
  const vyjimka = /vyjimky\[(\d+)\]/.exec(cesta);
  if (vyjimka) {
    const id = obdobi.vyjimky[Number(vyjimka[1])]?.id;
    return id ? { vyjimky: [id] } : {};
  }
  if (cesta.includes(".vyjimky")) return { vyjimky: obdobi.vyjimky.map((polozka) => polozka.id) };
  return {};
}

function sezonyZNavrhu(
  sezony: readonly SezonaFormulare[],
): { ok: true; sezony: NaKoleSezona[] } | ChybaFormulareMista {
  if (sezony.length > NA_KOLE_MEZE.sezon) {
    return chybaProvozu(
      `Sezon je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.sezon}.`,
      sezony.map((sezona) => sezona.id),
    );
  }
  const hotove: NaKoleSezona[] = [];
  for (const [index, sezona] of sezony.entries()) {
    const rozsahDat = datumRozsahu(sezona.od, sezona.do, sezona.id, false);
    if (!rozsahDat.ok) return rozsahDat;
    const { od, do: konec } = rozsahDat;
    const rozsah = textRozsahu(od, konec);
    const tyden = sestavitTyden(
      sezona.tyden,
      (den) => `V sezoně ${rozsah} u ${NAZVY_DNU[den].sesta}`,
    );
    if (!tyden.ok) return chybaProvozu(tyden.hlaska, [sezona.id]);
    hotove.push({ id: platneId(sezona.id, `s${index + 1}`), od, do: konec, tyden: tyden.tyden });
  }
  return { ok: true, sezony: hotove };
}

function vyjimkyZNavrhu(
  vyjimky: readonly VyjimkaFormulare[],
): { ok: true; vyjimky: NaKoleVyjimka[] } | ChybaFormulareMista {
  if (vyjimky.length > NA_KOLE_MEZE.vyjimek) {
    return chybaProvozu(
      `Výjimek je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.vyjimek}.`,
      undefined,
      vyjimky.map((vyjimka) => vyjimka.id),
    );
  }
  const hotove: NaKoleVyjimka[] = [];
  for (const [index, vyjimka] of vyjimky.entries()) {
    const rozsahDat = datumRozsahu(vyjimka.od, vyjimka.do, vyjimka.id, true);
    if (!rozsahDat.ok) return rozsahDat;
    const { od, do: konec } = rozsahDat;
    const rozsah = textRozsahu(od, konec);
    const den = pripravitDen(vyjimka.den, "zadani", `U výjimky ${rozsah}`);
    if (!den.ok) return chybaProvozu(den.hlaska, undefined, [vyjimka.id]);
    hotove.push({
      id: platneId(vyjimka.id, `v${index + 1}`),
      od,
      do: konec,
      udaj: den.stav,
    });
  }
  return { ok: true, vyjimky: hotove };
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
    const obdobi = obdobiZVstupu(misto);
    const rozbalit = rozbalitZChyby(cesta, zprava, obdobi);
    return {
      ok: false,
      hlaska: cast === "provoz" ? prelozitHlaseniProvozu(cesta, zprava, obdobi) : zprava,
      cast,
      ...rozbalit,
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
  const sezony = sezonyZNavrhu(navrh.sezony);
  if (!sezony.ok) return sezony;
  const vyjimky = vyjimkyZNavrhu(navrh.vyjimky);
  if (!vyjimky.ok) return vyjimky;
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
    sezony: sezony.sezony,
    vyjimky: vyjimky.vyjimky,
  });
}

/** Úprava mění formulář včetně týdne, sezon a výjimek. Platnost, kontrola a Výběr zůstávají. */
export function sestavitUpravuMista(
  puvodni: NaKoleMisto,
  navrh: NavrhMistaFormulare,
): { ok: true; misto: NaKoleMisto } | ChybaFormulareMista {
  const zdroje = zdrojeZNavrhu(navrh.zdroje);
  if (!zdroje.ok) return zdroje;
  const tyden = sestavitTyden(navrh.tyden);
  if (!tyden.ok) return { ok: false, hlaska: tyden.hlaska, cast: "provoz" };
  const sezony = sezonyZNavrhu(navrh.sezony);
  if (!sezony.ok) return sezony;
  const vyjimky = vyjimkyZNavrhu(navrh.vyjimky);
  if (!vyjimky.ok) return vyjimky;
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
    sezony: sezony.sezony,
    vyjimky: vyjimky.vyjimky,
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
