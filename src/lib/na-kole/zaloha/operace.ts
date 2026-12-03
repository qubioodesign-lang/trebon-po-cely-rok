import { validovatNaKoleDokument, type NaKoleDokument } from "@/lib/na-kole/model";
import {
  jeIdZalohyNaKole,
  NA_KOLE_VERZE_ZALOHY,
  NA_KOLE_ZALOHA_HLASKY,
  nazevSouboruZalohy,
  otiskZalohy,
  serializovatZalohu,
  sestavitIdZalohy,
  validovatSouborZalohy,
  type NaKoleZaloha,
} from "./obalka";

/**
 * Záloha a obnova nad předaným čtením a zápisem.
 * Modul sám na síť nesahá. Úspěch hlásí až po ověřeném výsledku.
 */

const POCET_ID = 3;

export type NacteniZivehoDokumentu =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: NaKoleDokument; etag: string }
  | { stav: "neplatny"; etag: string | null }
  | { stav: "nedostupne" };

export type VysledekZapisuZalohy =
  | { stav: "ulozeno" }
  | { stav: "obsazeno" }
  | { stav: "nejiste" }
  | { stav: "selhalo" };

export type VysledekCteniZalohy =
  | { stav: "nacteno"; text: string }
  | { stav: "chybi" }
  | { stav: "nedostupne" };

export type VysledekZapisuZiveho =
  | { stav: "ulozeno"; etag: string }
  | { stav: "konflikt" }
  | { stav: "nejiste" }
  | { stav: "selhalo" };

export type ZalohaIo = {
  nacistZivy: () => Promise<NacteniZivehoDokumentu>;
  ulozitZivy: (dokument: NaKoleDokument, etag: string) => Promise<VysledekZapisuZiveho>;
  nacistZalohu: (id: string) => Promise<VysledekCteniZalohy>;
  ulozitZalohu: (id: string, text: string) => Promise<VysledekZapisuZalohy>;
  seznamId: () => Promise<{ stav: "nacteno"; id: readonly string[] } | { stav: "nedostupne" }>;
  smazatZalohu: (id: string) => Promise<{ stav: "smazano" } | { stav: "chybi" } | { stav: "selhalo" }>;
};

export type ZdrojeZalohy = {
  cas: () => Date;
  nahoda: () => string;
};

export type VysledekVytvoreniZalohy =
  | {
      stav: "vytvorena";
      id: string;
      vytvoreno: string;
      dokument: NaKoleDokument;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.vytvorena;
    }
  | { stav: "neexistuje"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neexistuje }
  | { stav: "neplatnyDokument"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neplatnyDokument }
  | { stav: "nedostupne"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.nedostupne }
  | { stav: "nepotvrzena"; id: string; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.nepotvrzena }
  | { stav: "selhala"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.selhala };

export type PolozkaSeznamuZaloh =
  | {
      id: string;
      stav: "platna";
      vytvoreno: string;
      pocetMist: number;
      velikostBajtu: number;
    }
  | { id: string; stav: "neplatna" }
  | { id: string; stav: "nekompatibilni" }
  | { id: string; stav: "neoverena" };

export type VysledekSeznamuZaloh =
  | {
      stav: "nacteno";
      polozky: readonly PolozkaSeznamuZaloh[];
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.seznam;
    }
  | { stav: "nedostupne"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.seznamNedostupny };

export type VysledekStazeniZalohy =
  | {
      stav: "soubor";
      id: string;
      nazev: string;
      obsah: string;
      zaloha: NaKoleZaloha;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.soubor;
    }
  | { stav: "neplatneId"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.chybi }
  | { stav: "nedostupne"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.nedostupne }
  | { stav: "poskozena"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.poskozena }
  | { stav: "nekompatibilniVerze"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze };

export type VysledekSmazaniZalohy =
  | { stav: "smazano"; id: string; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.smazano }
  | { stav: "neplatneId"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.chybi }
  | { stav: "selhalo"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.smazaniSelhalo }
  | { stav: "nepotvrzeno"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno };

export type VysledekObnovyZalohy =
  | {
      stav: "obnoveno";
      dokument: NaKoleDokument;
      etag: string;
      bezpecnostniZalohaId: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.obnoveno;
    }
  | { stav: "vyzadujePotvrzeni"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.vyzadujePotvrzeni }
  | { stav: "neplatneId"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neplatneId }
  | { stav: "zalohaChybi"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.chybi }
  | { stav: "poskozenaZaloha"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.poskozena }
  | { stav: "nekompatibilniVerze"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze }
  | { stav: "nedostupne"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.zalohaNedostupna }
  | { stav: "zivyDokumentNedostupny"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.zivyNedostupny }
  | { stav: "zivyDokumentNeplatny"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.zivyNeplatny }
  | { stav: "zivyDokumentChybi"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.zivyChybi }
  | {
      stav: "bezpecnostniZalohaSelhala";
      id?: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.bezpecnostSelhala;
    }
  | {
      stav: "konflikt";
      bezpecnostniZalohaId?: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.konflikt;
    }
  | {
      stav: "obnovaSelhala";
      bezpecnostniZalohaId: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.obnovaSelhala;
    }
  | {
      stav: "nepotvrzeno";
      bezpecnostniZalohaId?: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.obnovaNepotvrzena;
    }
  | {
      stav: "neshoda";
      bezpecnostniZalohaId: string;
      hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neshoda;
    }
  | { stav: "jinyObsah"; hlaska: typeof NA_KOLE_ZALOHA_HLASKY.jinyObsah };

type UlozenaObalka =
  | { stav: "vytvorena"; id: string; zaloha: NaKoleZaloha }
  | { stav: "nepotvrzena"; id: string }
  | { stav: "selhala" };

function kopie<T>(hodnota: T): T {
  return JSON.parse(JSON.stringify(hodnota)) as T;
}

function stejnyDokument(a: NaKoleDokument, b: NaKoleDokument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function nacistZivy(io: ZalohaIo): Promise<NacteniZivehoDokumentu> {
  try {
    return await io.nacistZivy();
  } catch {
    return { stav: "nedostupne" };
  }
}

async function shodaTextu(
  io: ZalohaIo,
  id: string,
  text: string,
): Promise<"shoda" | "jiny" | "chybi" | "nelze"> {
  try {
    const cteni = await io.nacistZalohu(id);
    if (cteni.stav === "nedostupne") return "nelze";
    if (cteni.stav === "chybi") return "chybi";
    return cteni.text === text ? "shoda" : "jiny";
  } catch {
    return "nelze";
  }
}

async function ulozitOverenouZalohu(
  io: ZalohaIo,
  dokument: NaKoleDokument,
  zdroje: ZdrojeZalohy,
): Promise<UlozenaObalka> {
  const validace = validovatNaKoleDokument(kopie(dokument));
  if (!validace.ok) return { stav: "selhala" };

  const pouzite = new Set<string>();
  for (let pokus = 0; pokus < POCET_ID; pokus += 1) {
    let cas: Date;
    let nahoda: string;
    try {
      cas = zdroje.cas();
      nahoda = zdroje.nahoda();
    } catch {
      return { stav: "selhala" };
    }
    const id = sestavitIdZalohy(cas, nahoda);
    if (!id || pouzite.has(id)) continue;
    pouzite.add(id);

    const zaloha: NaKoleZaloha = {
      verzeZalohy: NA_KOLE_VERZE_ZALOHY,
      vytvoreno: cas.toISOString(),
      dokument: validace.dokument,
    };
    const text = serializovatZalohu(zaloha);
    let zapis: VysledekZapisuZalohy;
    try {
      zapis = await io.ulozitZalohu(id, text);
    } catch {
      return { stav: "nepotvrzena", id };
    }
    if (zapis.stav === "obsazeno") continue;
    if (zapis.stav === "selhalo") return { stav: "selhala" };

    const shoda = await shodaTextu(io, id, text);
    if (shoda === "shoda") return { stav: "vytvorena", id, zaloha };
    return { stav: "nepotvrzena", id };
  }
  return { stav: "selhala" };
}

/** Záloha vznikne jen z aktuálního platného dokumentu. Prázdná náhrada se nezakládá. */
export async function vytvoritZalohuNaKole(
  io: ZalohaIo,
  zdroje: ZdrojeZalohy,
): Promise<VysledekVytvoreniZalohy> {
  const nacteni = await nacistZivy(io);
  if (nacteni.stav === "neexistuje") {
    return { stav: "neexistuje", hlaska: NA_KOLE_ZALOHA_HLASKY.neexistuje };
  }
  if (nacteni.stav === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: NA_KOLE_ZALOHA_HLASKY.neplatnyDokument };
  }
  if (nacteni.stav !== "platny") {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.nedostupne };
  }

  const ulozeni = await ulozitOverenouZalohu(io, nacteni.dokument, zdroje);
  if (ulozeni.stav === "vytvorena") {
    return {
      stav: "vytvorena",
      id: ulozeni.id,
      vytvoreno: ulozeni.zaloha.vytvoreno,
      dokument: kopie(ulozeni.zaloha.dokument),
      hlaska: NA_KOLE_ZALOHA_HLASKY.vytvorena,
    };
  }
  if (ulozeni.stav === "nepotvrzena") {
    return { stav: "nepotvrzena", id: ulozeni.id, hlaska: NA_KOLE_ZALOHA_HLASKY.nepotvrzena };
  }
  return { stav: "selhala", hlaska: NA_KOLE_ZALOHA_HLASKY.selhala };
}

export async function nacistSeznamZalohNaKole(io: ZalohaIo): Promise<VysledekSeznamuZaloh> {
  let seznam: Awaited<ReturnType<ZalohaIo["seznamId"]>>;
  try {
    seznam = await io.seznamId();
  } catch {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.seznamNedostupny };
  }
  if (seznam.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.seznamNedostupny };
  }

  const polozky: PolozkaSeznamuZaloh[] = [];
  for (const id of seznam.id) {
    if (!jeIdZalohyNaKole(id)) continue;
    let cteni: VysledekCteniZalohy;
    try {
      cteni = await io.nacistZalohu(id);
    } catch {
      cteni = { stav: "nedostupne" };
    }
    if (cteni.stav !== "nacteno") {
      polozky.push({ id, stav: "neoverena" });
      continue;
    }
    const validace = validovatSouborZalohy(cteni.text);
    if (!validace.ok) {
      polozky.push({
        id,
        stav: validace.duvod === "nekompatibilniVerze" ? "nekompatibilni" : "neplatna",
      });
      continue;
    }
    polozky.push({
      id,
      stav: "platna",
      vytvoreno: validace.zaloha.vytvoreno,
      pocetMist: validace.zaloha.dokument.mista.length,
      velikostBajtu: new TextEncoder().encode(cteni.text).length,
    });
  }

  polozky.sort((a, b) => {
    const casA = a.stav === "platna" ? a.vytvoreno : "";
    const casB = b.stav === "platna" ? b.vytvoreno : "";
    if (casA !== casB) return casB.localeCompare(casA);
    return b.id.localeCompare(a.id);
  });

  return { stav: "nacteno", polozky, hlaska: NA_KOLE_ZALOHA_HLASKY.seznam };
}

export async function stahnoutZalohuNaKole(io: ZalohaIo, id: string): Promise<VysledekStazeniZalohy> {
  if (!jeIdZalohyNaKole(id)) {
    return { stav: "neplatneId", hlaska: NA_KOLE_ZALOHA_HLASKY.neplatneId };
  }
  const nazev = nazevSouboruZalohy(id);
  if (!nazev) return { stav: "neplatneId", hlaska: NA_KOLE_ZALOHA_HLASKY.neplatneId };

  let cteni: VysledekCteniZalohy;
  try {
    cteni = await io.nacistZalohu(id);
  } catch {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.nedostupne };
  }
  if (cteni.stav === "chybi") return { stav: "chybi", hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
  if (cteni.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.nedostupne };
  }

  const validace = validovatSouborZalohy(cteni.text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze }
      : { stav: "poskozena", hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
  }

  return {
    stav: "soubor",
    id,
    nazev,
    obsah: cteni.text,
    zaloha: validace.zaloha,
    hlaska: NA_KOLE_ZALOHA_HLASKY.soubor,
  };
}

/** Smaže jednu určenou zálohu. Živý dokument ani ostatní zálohy nemění. */
export async function smazatZalohuNaKole(io: ZalohaIo, id: string): Promise<VysledekSmazaniZalohy> {
  if (!jeIdZalohyNaKole(id)) {
    return { stav: "neplatneId", hlaska: NA_KOLE_ZALOHA_HLASKY.neplatneId };
  }
  let zapis: Awaited<ReturnType<ZalohaIo["smazatZalohu"]>>;
  try {
    zapis = await io.smazatZalohu(id);
  } catch {
    return { stav: "selhalo", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniSelhalo };
  }
  if (zapis.stav === "chybi") return { stav: "chybi", hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
  if (zapis.stav !== "smazano") {
    return { stav: "selhalo", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniSelhalo };
  }

  try {
    const cteni = await io.nacistZalohu(id);
    if (cteni.stav === "chybi") {
      return { stav: "smazano", id, hlaska: NA_KOLE_ZALOHA_HLASKY.smazano };
    }
  } catch {
    return { stav: "nepotvrzeno", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno };
  }
  return { stav: "nepotvrzeno", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno };
}

/**
 * Obnova není tiché přepsání.
 * Nejdřív ověří zálohu a živý dokument, uloží jeho bezpečnostní zálohu
 * a živá data změní jen při souhlasné značce z okamžiku potvrzení.
 * Stejný závěr používá obnova z online zálohy i z místního souboru.
 */
async function dokoncitObnovu(
  io: ZalohaIo,
  zaloha: NaKoleZaloha,
  ocekavanaZnacka: string,
  zdroje: ZdrojeZalohy,
): Promise<VysledekObnovyZalohy> {
  const zivy = await nacistZivy(io);
  if (zivy.stav === "nedostupne") {
    return { stav: "zivyDokumentNedostupny", hlaska: NA_KOLE_ZALOHA_HLASKY.zivyNedostupny };
  }
  if (zivy.stav === "neplatny") {
    return { stav: "zivyDokumentNeplatny", hlaska: NA_KOLE_ZALOHA_HLASKY.zivyNeplatny };
  }
  if (zivy.stav !== "platny") {
    return { stav: "zivyDokumentChybi", hlaska: NA_KOLE_ZALOHA_HLASKY.zivyChybi };
  }
  if (zivy.etag !== ocekavanaZnacka) {
    return { stav: "konflikt", hlaska: NA_KOLE_ZALOHA_HLASKY.konflikt };
  }

  const bezpecnost = await ulozitOverenouZalohu(io, zivy.dokument, zdroje);
  if (bezpecnost.stav !== "vytvorena") {
    return {
      stav: "bezpecnostniZalohaSelhala",
      ...(bezpecnost.stav === "nepotvrzena" ? { id: bezpecnost.id } : {}),
      hlaska: NA_KOLE_ZALOHA_HLASKY.bezpecnostSelhala,
    };
  }

  const znovu = await nacistZivy(io);
  if (
    znovu.stav !== "platny" ||
    znovu.etag !== zivy.etag ||
    !stejnyDokument(znovu.dokument, zivy.dokument)
  ) {
    return {
      stav: "konflikt",
      bezpecnostniZalohaId: bezpecnost.id,
      hlaska: NA_KOLE_ZALOHA_HLASKY.konflikt,
    };
  }

  let zapis: VysledekZapisuZiveho;
  try {
    zapis = await io.ulozitZivy(kopie(zaloha.dokument), znovu.etag);
  } catch {
    zapis = { stav: "nejiste" };
  }
  if (zapis.stav === "konflikt") {
    return {
      stav: "konflikt",
      bezpecnostniZalohaId: bezpecnost.id,
      hlaska: NA_KOLE_ZALOHA_HLASKY.konflikt,
    };
  }

  const overeni = await nacistZivy(io);
  if (overeni.stav !== "platny") {
    return {
      stav: "nepotvrzeno",
      bezpecnostniZalohaId: bezpecnost.id,
      hlaska: NA_KOLE_ZALOHA_HLASKY.obnovaNepotvrzena,
    };
  }
  const shodne = stejnyDokument(overeni.dokument, zaloha.dokument);
  if (zapis.stav === "selhalo") {
    return {
      stav: "obnovaSelhala",
      bezpecnostniZalohaId: bezpecnost.id,
      hlaska: NA_KOLE_ZALOHA_HLASKY.obnovaSelhala,
    };
  }
  if (!shodne) {
    return zapis.stav === "nejiste"
      ? {
          stav: "nepotvrzeno",
          bezpecnostniZalohaId: bezpecnost.id,
          hlaska: NA_KOLE_ZALOHA_HLASKY.obnovaNepotvrzena,
        }
      : {
          stav: "neshoda",
          bezpecnostniZalohaId: bezpecnost.id,
          hlaska: NA_KOLE_ZALOHA_HLASKY.neshoda,
        };
  }

  return {
    stav: "obnoveno",
    dokument: kopie(overeni.dokument),
    etag: overeni.etag,
    bezpecnostniZalohaId: bezpecnost.id,
    hlaska: NA_KOLE_ZALOHA_HLASKY.obnoveno,
  };
}

function potvrzeniObnovy(zadost: { potvrzeni: boolean; ocekavanaZnacka: string }): boolean {
  return (
    zadost.potvrzeni === true &&
    typeof zadost.ocekavanaZnacka === "string" &&
    zadost.ocekavanaZnacka.trim() !== ""
  );
}

export async function obnovitNaKoleZeZalohy(
  io: ZalohaIo,
  zadost: { id: string; potvrzeni: boolean; ocekavanaZnacka: string; otisk?: string },
  zdroje: ZdrojeZalohy,
): Promise<VysledekObnovyZalohy> {
  if (!potvrzeniObnovy(zadost)) {
    return { stav: "vyzadujePotvrzeni", hlaska: NA_KOLE_ZALOHA_HLASKY.vyzadujePotvrzeni };
  }
  if (!jeIdZalohyNaKole(zadost.id)) {
    return { stav: "neplatneId", hlaska: NA_KOLE_ZALOHA_HLASKY.neplatneId };
  }

  const soubor = await stahnoutZalohuNaKole(io, zadost.id);
  if (soubor.stav === "chybi") return { stav: "zalohaChybi", hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
  if (soubor.stav === "nedostupne") {
    return { stav: "nedostupne", hlaska: NA_KOLE_ZALOHA_HLASKY.zalohaNedostupna };
  }
  if (soubor.stav === "poskozena") {
    return { stav: "poskozenaZaloha", hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
  }
  if (soubor.stav === "nekompatibilniVerze") {
    return { stav: "nekompatibilniVerze", hlaska: NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze };
  }
  if (soubor.stav !== "soubor") {
    return { stav: "poskozenaZaloha", hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
  }
  if (zadost.otisk !== undefined && zadost.otisk !== otiskZalohy(soubor.zaloha)) {
    return { stav: "jinyObsah", hlaska: NA_KOLE_ZALOHA_HLASKY.jinyObsah };
  }

  return dokoncitObnovu(io, soubor.zaloha, zadost.ocekavanaZnacka, zdroje);
}

/**
 * Obnova z místního souboru používá stejný závěr jako online záloha.
 * Soubor se do online záloh neukládá. Bezpečnostní záloha patří současnému živému dokumentu.
 */
export async function obnovitNaKoleZeSouboru(
  io: ZalohaIo,
  zadost: { text: string; potvrzeni: boolean; ocekavanaZnacka: string; otisk: string },
  zdroje: ZdrojeZalohy,
): Promise<VysledekObnovyZalohy> {
  if (!potvrzeniObnovy(zadost)) {
    return { stav: "vyzadujePotvrzeni", hlaska: NA_KOLE_ZALOHA_HLASKY.vyzadujePotvrzeni };
  }

  const validace = validovatSouborZalohy(zadost.text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: NA_KOLE_ZALOHA_HLASKY.nekompatibilniVerze }
      : { stav: "poskozenaZaloha", hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
  }
  if (zadost.otisk !== otiskZalohy(validace.zaloha)) {
    return { stav: "jinyObsah", hlaska: NA_KOLE_ZALOHA_HLASKY.jinyObsah };
  }

  return dokoncitObnovu(io, validace.zaloha, zadost.ocekavanaZnacka, zdroje);
}
