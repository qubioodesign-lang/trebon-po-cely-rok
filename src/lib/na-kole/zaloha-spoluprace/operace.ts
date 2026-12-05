import { stejnaSpoluprace } from "@/lib/na-kole/spoluprace/prikazy";
import type { SpolupraceDokument } from "@/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "@/lib/na-kole/spoluprace/validace";
import { sloucitSpolupraciProObnovu, type PrehledObnovySpoluprace } from "./obnova";
import {
  jeIdZalohySpoluprace,
  nazevSouboruZalohySpoluprace,
  serializovatZalohuSpoluprace,
  sestavitIdZalohySpoluprace,
  validovatSouborZalohySpoluprace,
  VERZE_ZALOHY_SPOLUPRACE,
  ZALOHA_SPOLUPRACE_HLASKY,
  type ZalohaSpoluprace,
} from "./obalka";

/**
 * Vytvoření, seznam, stažení, smazání a obnova zálohy spolupráce.
 * Modul sám na síť nesahá. Živý dokument mění jen potvrzená obnova.
 * Úspěch hlásí až po ověřeném čtení.
 */

const POCET_ID = 3;

export type NacteniZiveSpoluprace =
  | { stav: "neexistuje" }
  | { stav: "platny"; dokument: SpolupraceDokument; etag: string }
  | { stav: "neplatny" }
  | { stav: "nedostupne" };

export type NacteniMistProObnovu =
  | { stav: "neexistuje" }
  | { stav: "platny"; id: readonly string[]; etag: string }
  | { stav: "neplatny" }
  | { stav: "nedostupne" };

export type VysledekZapisuZiveSpoluprace =
  | { stav: "ulozeno"; etag: string }
  | { stav: "konflikt" }
  | { stav: "nejiste" }
  | { stav: "selhalo" };

export type VysledekZapisuZalohySpoluprace =
  | { stav: "ulozeno" }
  | { stav: "obsazeno" }
  | { stav: "nejiste" }
  | { stav: "selhalo" };

export type VysledekCteniZalohySpoluprace =
  | { stav: "nacteno"; text: string }
  | { stav: "chybi" }
  | { stav: "nedostupne" };

export type ZalohaSpolupraceIo = {
  nacistZivy: () => Promise<NacteniZiveSpoluprace>;
  nacistMista: () => Promise<NacteniMistProObnovu>;
  ulozitZivy: (dokument: SpolupraceDokument, etag: string) => Promise<VysledekZapisuZiveSpoluprace>;
  nacistZalohu: (id: string) => Promise<VysledekCteniZalohySpoluprace>;
  ulozitZalohu: (id: string, text: string) => Promise<VysledekZapisuZalohySpoluprace>;
  seznamId: () => Promise<{ stav: "nacteno"; id: readonly string[] } | { stav: "nedostupne" }>;
  smazatZalohu: (id: string) => Promise<{ stav: "smazano" } | { stav: "chybi" } | { stav: "selhalo" }>;
};

export type ZdrojeZalohySpoluprace = {
  cas: () => Date;
  nahoda: () => string;
};

export type VysledekVytvoreniZalohySpoluprace =
  | {
      stav: "vytvorena";
      id: string;
      vytvoreno: string;
      dokument: SpolupraceDokument;
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.vytvorena;
    }
  | { stav: "neexistuje"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neexistuje }
  | { stav: "neplatnyDokument"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatnyDokument }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nedostupne }
  | { stav: "nepotvrzena"; id: string; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nepotvrzena }
  | { stav: "selhala"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.selhala };

export type PolozkaSeznamuZalohySpoluprace =
  | {
      id: string;
      stav: "platna";
      vytvoreno: string;
      pocetZastavek: number;
      velikostBajtu: number;
    }
  | { id: string; stav: "neplatna" }
  | { id: string; stav: "nekompatibilni" }
  | { id: string; stav: "neoverena" };

export type VysledekSeznamuZalohSpoluprace =
  | {
      stav: "nacteno";
      polozky: readonly PolozkaSeznamuZalohySpoluprace[];
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.seznam;
    }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };

export type VysledekStazeniZalohySpoluprace =
  | {
      stav: "soubor";
      id: string;
      nazev: string;
      obsah: string;
      zaloha: ZalohaSpoluprace;
      hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.soubor;
    }
  | { stav: "neplatneId"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.chybi }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nedostupne }
  | { stav: "poskozena"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.poskozena }
  | { stav: "nekompatibilniVerze"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze };

export type VysledekSmazaniZalohySpoluprace =
  | { stav: "smazano"; id: string; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazano }
  | { stav: "neplatneId"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatneId }
  | { stav: "chybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.chybi }
  | { stav: "selhalo"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo }
  | { stav: "nepotvrzeno"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };

type UlozenaObalka =
  | { stav: "vytvorena"; id: string; zaloha: ZalohaSpoluprace }
  | { stav: "nepotvrzena"; id: string }
  | { stav: "selhala" };

function kopie<T>(hodnota: T): T {
  return JSON.parse(JSON.stringify(hodnota)) as T;
}

async function nacistZivy(io: ZalohaSpolupraceIo): Promise<NacteniZiveSpoluprace> {
  try {
    return await io.nacistZivy();
  } catch {
    return { stav: "nedostupne" };
  }
}

async function shodaTextu(
  io: ZalohaSpolupraceIo,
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
  io: ZalohaSpolupraceIo,
  dokument: SpolupraceDokument,
  zdroje: ZdrojeZalohySpoluprace,
): Promise<UlozenaObalka> {
  const validace = validovatSpolupraci(kopie(dokument));
  if (!validace.ok) return { stav: "selhala" };
  if (!stejnaSpoluprace(validace.dokument, dokument)) return { stav: "selhala" };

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
    const id = sestavitIdZalohySpoluprace(cas, nahoda);
    if (!id || pouzite.has(id)) continue;
    pouzite.add(id);

    const zaloha: ZalohaSpoluprace = {
      verzeZalohy: VERZE_ZALOHY_SPOLUPRACE,
      vytvoreno: cas.toISOString(),
      dokument: validace.dokument,
    };
    const text = serializovatZalohuSpoluprace(zaloha);
    let zapis: VysledekZapisuZalohySpoluprace;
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
export async function vytvoritZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  zdroje: ZdrojeZalohySpoluprace,
): Promise<VysledekVytvoreniZalohySpoluprace> {
  const nacteni = await nacistZivy(io);
  if (nacteni.stav === "neexistuje") {
    return { stav: "neexistuje", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neexistuje };
  }
  if (nacteni.stav === "neplatny") {
    return { stav: "neplatnyDokument", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatnyDokument };
  }
  if (nacteni.stav !== "platny") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }

  const ulozeni = await ulozitOverenouZalohu(io, nacteni.dokument, zdroje);
  if (ulozeni.stav === "vytvorena") {
    return {
      stav: "vytvorena",
      id: ulozeni.id,
      vytvoreno: ulozeni.zaloha.vytvoreno,
      dokument: kopie(ulozeni.zaloha.dokument),
      hlaska: ZALOHA_SPOLUPRACE_HLASKY.vytvorena,
    };
  }
  if (ulozeni.stav === "nepotvrzena") {
    return { stav: "nepotvrzena", id: ulozeni.id, hlaska: ZALOHA_SPOLUPRACE_HLASKY.nepotvrzena };
  }
  return { stav: "selhala", hlaska: ZALOHA_SPOLUPRACE_HLASKY.selhala };
}

export async function nacistSeznamZalohSpoluprace(
  io: ZalohaSpolupraceIo,
): Promise<VysledekSeznamuZalohSpoluprace> {
  let seznam: Awaited<ReturnType<ZalohaSpolupraceIo["seznamId"]>>;
  try {
    seznam = await io.seznamId();
  } catch {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };
  }
  if (seznam.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznamNedostupny };
  }

  const polozky: PolozkaSeznamuZalohySpoluprace[] = [];
  for (const id of seznam.id) {
    if (!jeIdZalohySpoluprace(id)) continue;
    let cteni: VysledekCteniZalohySpoluprace;
    try {
      cteni = await io.nacistZalohu(id);
    } catch {
      cteni = { stav: "nedostupne" };
    }
    if (cteni.stav !== "nacteno") {
      polozky.push({ id, stav: "neoverena" });
      continue;
    }
    const validace = validovatSouborZalohySpoluprace(cteni.text);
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
      pocetZastavek: validace.zaloha.dokument.zaznamy.length,
      velikostBajtu: new TextEncoder().encode(cteni.text).length,
    });
  }

  polozky.sort((a, b) => {
    const casA = a.stav === "platna" ? a.vytvoreno : "";
    const casB = b.stav === "platna" ? b.vytvoreno : "";
    if (casA !== casB) return casB.localeCompare(casA);
    return b.id.localeCompare(a.id);
  });

  return { stav: "nacteno", polozky, hlaska: ZALOHA_SPOLUPRACE_HLASKY.seznam };
}

export async function stahnoutZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  id: string,
): Promise<VysledekStazeniZalohySpoluprace> {
  if (!jeIdZalohySpoluprace(id)) {
    return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  }
  const nazev = nazevSouboruZalohySpoluprace(id);
  if (!nazev) return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };

  let cteni: VysledekCteniZalohySpoluprace;
  try {
    cteni = await io.nacistZalohu(id);
  } catch {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }
  if (cteni.stav === "chybi") return { stav: "chybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (cteni.stav !== "nacteno") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nedostupne };
  }

  const validace = validovatSouborZalohySpoluprace(cteni.text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze }
      : { stav: "poskozena", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  if (serializovatZalohuSpoluprace(validace.zaloha) !== cteni.text) {
    return { stav: "poskozena", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }

  return {
    stav: "soubor",
    id,
    nazev,
    obsah: cteni.text,
    zaloha: validace.zaloha,
    hlaska: ZALOHA_SPOLUPRACE_HLASKY.soubor,
  };
}

/** Smaže jednu určenou zálohu. Živý dokument ani ostatní zálohy nemění. */
export async function smazatZalohuSpoluprace(
  io: ZalohaSpolupraceIo,
  id: string,
): Promise<VysledekSmazaniZalohySpoluprace> {
  if (!jeIdZalohySpoluprace(id)) {
    return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  }
  let zapis: Awaited<ReturnType<ZalohaSpolupraceIo["smazatZalohu"]>>;
  try {
    zapis = await io.smazatZalohu(id);
  } catch {
    return { stav: "selhalo", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo };
  }
  if (zapis.stav === "chybi") return { stav: "chybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (zapis.stav !== "smazano") {
    return { stav: "selhalo", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniSelhalo };
  }

  try {
    const cteni = await io.nacistZalohu(id);
    if (cteni.stav === "chybi") {
      return { stav: "smazano", id, hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazano };
    }
  } catch {
    return { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };
  }
  return { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.smazaniNepotvrzeno };
}

export type VysledekPripravyObnovySpoluprace =
  | {
      stav: "pripraveno";
      vytvoreno: string;
      prehled: PrehledObnovySpoluprace;
      znacka: string;
      znackaMist: string;
      otisk: string;
    }
  | { stav: "zivyDokumentChybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.zivyChybi }
  | { stav: "zivyDokumentNeplatny"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.zivyNeplatny }
  | { stav: "zivyDokumentNedostupny"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.zivyNedostupny }
  | { stav: "mistaNedostupna"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.mistaNedostupna }
  | { stav: "mistaNeplatna"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.mistaNeplatna }
  | { stav: "poskozenaZaloha"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.poskozena }
  | { stav: "nekompatibilniVerze"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze }
  | { stav: "zalohaChybi"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.chybi }
  | { stav: "nedostupne"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.zalohaNedostupna }
  | { stav: "neplatneId"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neplatneId };

export type VysledekObnovySpoluprace =
  | { stav: "obnoveno"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.obnoveno }
  | { stav: "bezeZmeny"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.bezeZmeny }
  | { stav: "vyzadujePotvrzeni"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.vyzadujePotvrzeni }
  | { stav: "jinyObsah"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.jinyObsah }
  | { stav: "bezpecnostniZalohaSelhala"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.bezpecnostSelhala }
  | { stav: "konflikt"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.konflikt }
  | { stav: "obnovaSelhala"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.obnovaSelhala }
  | { stav: "nepotvrzeno"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.obnovaNepotvrzena }
  | { stav: "neshoda"; hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neshoda }
  | Exclude<VysledekPripravyObnovySpoluprace, { stav: "pripraveno" }>;

type PodkladyObnovy =
  | {
      stav: "pripraveno";
      dokument: SpolupraceDokument;
      znacka: string;
      znackaMist: string;
      existuje: (mistoId: string) => boolean;
    }
  | { stav: "chybi" }
  | { stav: "neplatny" }
  | { stav: "nedostupne" }
  | { stav: "mistaNedostupna" }
  | { stav: "mistaNeplatna" };

function vysledekPodkladu(
  podklady: Exclude<PodkladyObnovy, { stav: "pripraveno" }>,
): Exclude<VysledekPripravyObnovySpoluprace, { stav: "pripraveno" }> {
  if (podklady.stav === "chybi") return { stav: "zivyDokumentChybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.zivyChybi };
  if (podklady.stav === "neplatny") {
    return { stav: "zivyDokumentNeplatny", hlaska: ZALOHA_SPOLUPRACE_HLASKY.zivyNeplatny };
  }
  if (podklady.stav === "mistaNeplatna") {
    return { stav: "mistaNeplatna", hlaska: ZALOHA_SPOLUPRACE_HLASKY.mistaNeplatna };
  }
  if (podklady.stav === "mistaNedostupna") {
    return { stav: "mistaNedostupna", hlaska: ZALOHA_SPOLUPRACE_HLASKY.mistaNedostupna };
  }
  return { stav: "zivyDokumentNedostupny", hlaska: ZALOHA_SPOLUPRACE_HLASKY.zivyNedostupny };
}

async function nacistPodklady(io: ZalohaSpolupraceIo): Promise<PodkladyObnovy> {
  let zivy: NacteniZiveSpoluprace;
  try {
    zivy = await io.nacistZivy();
  } catch {
    return { stav: "nedostupne" };
  }
  if (zivy.stav === "neexistuje") return { stav: "chybi" };
  if (zivy.stav === "neplatny") return { stav: "neplatny" };
  if (zivy.stav !== "platny" || zivy.etag.trim() === "") return { stav: "nedostupne" };

  let mista: NacteniMistProObnovu;
  try {
    mista = await io.nacistMista();
  } catch {
    return { stav: "mistaNedostupna" };
  }
  if (mista.stav === "neplatny") return { stav: "mistaNeplatna" };
  if (mista.stav === "nedostupne" || (mista.stav === "platny" && mista.etag.trim() === "")) {
    return { stav: "mistaNedostupna" };
  }
  const id = new Set(mista.stav === "platny" ? mista.id : []);
  return {
    stav: "pripraveno",
    dokument: zivy.dokument,
    znacka: zivy.etag,
    znackaMist: mista.stav === "platny" ? mista.etag : "chybi",
    existuje: (mistoId) => id.has(mistoId),
  };
}

function pripravitZDokumentu(
  podklady: Extract<PodkladyObnovy, { stav: "pripraveno" }>,
  zaloha: ZalohaSpoluprace,
): VysledekPripravyObnovySpoluprace {
  const slouceni = sloucitSpolupraciProObnovu(podklady.dokument, zaloha.dokument, podklady.existuje);
  return {
    stav: "pripraveno",
    vytvoreno: zaloha.vytvoreno,
    prehled: slouceni.prehled,
    znacka: podklady.znacka,
    znackaMist: podklady.znackaMist,
    otisk: serializovatZalohuSpoluprace(zaloha),
  };
}

export async function pripravitObnovuZalohySpoluprace(
  io: ZalohaSpolupraceIo,
  id: string,
): Promise<VysledekPripravyObnovySpoluprace> {
  if (!jeIdZalohySpoluprace(id)) return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  const soubor = await stahnoutZalohuSpoluprace(io, id);
  if (soubor.stav === "chybi") return { stav: "zalohaChybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (soubor.stav === "nedostupne" || soubor.stav === "neplatneId") {
    return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.zalohaNedostupna };
  }
  if (soubor.stav === "nekompatibilniVerze") {
    return { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze };
  }
  if (soubor.stav !== "soubor") return { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  const podklady = await nacistPodklady(io);
  if (podklady.stav !== "pripraveno") return vysledekPodkladu(podklady);
  return pripravitZDokumentu(podklady, soubor.zaloha);
}

export async function pripravitObnovuSpolupraceZeSouboru(
  io: ZalohaSpolupraceIo,
  text: string,
): Promise<VysledekPripravyObnovySpoluprace> {
  const validace = validovatSouborZalohySpoluprace(text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze }
      : { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  if (serializovatZalohuSpoluprace(validace.zaloha) !== text) {
    return { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  const podklady = await nacistPodklady(io);
  if (podklady.stav !== "pripraveno") return vysledekPodkladu(podklady);
  return pripravitZDokumentu(podklady, validace.zaloha);
}

type ZadostObnovy = {
  potvrzeni: boolean;
  ocekavanaZnacka: string;
  ocekavanaZnackaMist: string;
  otisk: string;
};

function maPotvrzeni(zadost: ZadostObnovy): boolean {
  return (
    zadost.potvrzeni === true &&
    zadost.ocekavanaZnacka.trim() !== "" &&
    zadost.ocekavanaZnackaMist.trim() !== "" &&
    zadost.otisk.trim() !== ""
  );
}

async function dokoncitObnovu(
  io: ZalohaSpolupraceIo,
  zaloha: ZalohaSpoluprace,
  zadost: ZadostObnovy,
  zdroje: ZdrojeZalohySpoluprace,
): Promise<VysledekObnovySpoluprace> {
  if (!maPotvrzeni(zadost)) {
    return { stav: "vyzadujePotvrzeni", hlaska: ZALOHA_SPOLUPRACE_HLASKY.vyzadujePotvrzeni };
  }
  if (zadost.otisk !== serializovatZalohuSpoluprace(zaloha)) {
    return { stav: "jinyObsah", hlaska: ZALOHA_SPOLUPRACE_HLASKY.jinyObsah };
  }

  const podklady = await nacistPodklady(io);
  if (podklady.stav !== "pripraveno") return vysledekPodkladu(podklady);
  if (podklady.znacka !== zadost.ocekavanaZnacka || podklady.znackaMist !== zadost.ocekavanaZnackaMist) {
    return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };
  }

  const slouceni = sloucitSpolupraciProObnovu(podklady.dokument, zaloha.dokument, podklady.existuje);
  if (slouceni.bezeZmeny) {
    const kontrola = await nacistPodklady(io);
    if (
      kontrola.stav !== "pripraveno" ||
      kontrola.znacka !== podklady.znacka ||
      kontrola.znackaMist !== podklady.znackaMist ||
      !stejnaSpoluprace(kontrola.dokument, podklady.dokument)
    ) {
      return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };
    }
    return { stav: "bezeZmeny", hlaska: ZALOHA_SPOLUPRACE_HLASKY.bezeZmeny };
  }

  const bezpecnost = await vytvoritZalohuSpoluprace(io, zdroje);
  if (bezpecnost.stav !== "vytvorena") {
    return { stav: "bezpecnostniZalohaSelhala", hlaska: ZALOHA_SPOLUPRACE_HLASKY.bezpecnostSelhala };
  }

  const znovu = await nacistPodklady(io);
  if (znovu.stav !== "pripraveno" || znovu.znacka !== podklady.znacka || znovu.znackaMist !== podklady.znackaMist) {
    return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };
  }
  if (!stejnaSpoluprace(znovu.dokument, podklady.dokument)) {
    return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };
  }
  const potvrzene = sloucitSpolupraciProObnovu(znovu.dokument, zaloha.dokument, znovu.existuje);
  if (!stejnaSpoluprace(potvrzene.dokument, slouceni.dokument)) {
    return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };
  }

  let zapis: VysledekZapisuZiveSpoluprace;
  try {
    zapis = await io.ulozitZivy(potvrzene.dokument, znovu.znacka);
  } catch {
    zapis = { stav: "nejiste" };
  }
  if (zapis.stav === "konflikt") return { stav: "konflikt", hlaska: ZALOHA_SPOLUPRACE_HLASKY.konflikt };

  let overeni: NacteniZiveSpoluprace;
  try {
    overeni = await io.nacistZivy();
  } catch {
    return { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.obnovaNepotvrzena };
  }
  if (overeni.stav === "platny" && stejnaSpoluprace(overeni.dokument, potvrzene.dokument)) {
    return { stav: "obnoveno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.obnoveno };
  }
  if (zapis.stav === "selhalo") return { stav: "obnovaSelhala", hlaska: ZALOHA_SPOLUPRACE_HLASKY.obnovaSelhala };
  return zapis.stav === "ulozeno"
    ? { stav: "neshoda", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neshoda }
    : { stav: "nepotvrzeno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.obnovaNepotvrzena };
}

export async function obnovitSpolupraciZeZalohy(
  io: ZalohaSpolupraceIo,
  zadost: ZadostObnovy & { id: string },
  zdroje: ZdrojeZalohySpoluprace,
): Promise<VysledekObnovySpoluprace> {
  if (!maPotvrzeni(zadost)) {
    return { stav: "vyzadujePotvrzeni", hlaska: ZALOHA_SPOLUPRACE_HLASKY.vyzadujePotvrzeni };
  }
  if (!jeIdZalohySpoluprace(zadost.id)) {
    return { stav: "neplatneId", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neplatneId };
  }
  const soubor = await stahnoutZalohuSpoluprace(io, zadost.id);
  if (soubor.stav === "chybi") return { stav: "zalohaChybi", hlaska: ZALOHA_SPOLUPRACE_HLASKY.chybi };
  if (soubor.stav === "nekompatibilniVerze") {
    return { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze };
  }
  if (soubor.stav === "poskozena") return { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  if (soubor.stav !== "soubor") return { stav: "nedostupne", hlaska: ZALOHA_SPOLUPRACE_HLASKY.zalohaNedostupna };
  return dokoncitObnovu(io, soubor.zaloha, zadost, zdroje);
}

/** Místní soubor se neukládá jako další online záloha. Platí pro něj stejná pravidla. */
export async function obnovitSpolupraciZeSouboru(
  io: ZalohaSpolupraceIo,
  zadost: ZadostObnovy & { text: string },
  zdroje: ZdrojeZalohySpoluprace,
): Promise<VysledekObnovySpoluprace> {
  if (!maPotvrzeni(zadost)) {
    return { stav: "vyzadujePotvrzeni", hlaska: ZALOHA_SPOLUPRACE_HLASKY.vyzadujePotvrzeni };
  }
  const validace = validovatSouborZalohySpoluprace(zadost.text);
  if (!validace.ok) {
    return validace.duvod === "nekompatibilniVerze"
      ? { stav: "nekompatibilniVerze", hlaska: ZALOHA_SPOLUPRACE_HLASKY.nekompatibilniVerze }
      : { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  if (serializovatZalohuSpoluprace(validace.zaloha) !== zadost.text) {
    return { stav: "poskozenaZaloha", hlaska: ZALOHA_SPOLUPRACE_HLASKY.poskozena };
  }
  return dokoncitObnovu(io, validace.zaloha, zadost, zdroje);
}
