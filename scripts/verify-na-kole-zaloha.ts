/**
 * Ověření záloh NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-zaloha
 * Síť nevolá a soubor sit.ts nenačítá.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "../src/lib/na-kole/uloziste/klasifikace";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "../src/lib/na-kole/uloziste/smycka";
import {
  ID_BEZPECNOSTNI_ZALOHY_UKLIDU,
  ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY,
  NA_KOLE_PREFIX_ZALOH,
  NA_KOLE_VERZE_ZALOHY,
  NA_KOLE_ZALOHA_HLASKY,
  cestaZalohyNaKole,
  dokumentyPraktickeZkouskyZalohy,
  nacistSeznamZalohNaKole,
  obnovitNaKoleZeSouboru,
  obnovitNaKoleZeZalohy,
  otiskZalohy,
  popisZivehoDokumentu,
  serializovatZalohu,
  sestavitIdZalohy,
  sestavitPrehledZalohZkousky,
  smazatZalohuNaKole,
  spustitUklidBezpecnostniZalohy,
  spustitZkouskuZalohyNaKole,
  stahnoutZalohuNaKole,
  validovatSouborZalohy,
  vyhodnotitTeloGetPriPotvrzeniSmazani,
  vyhradneProSpravce,
  vytvoritZalohuNaKole,
  type UklidZalohyIo,
  type VstupZalohyPrehledu,
  type ZkouskaZalohyIo,
  type NacteniZivehoDokumentu,
  type VysledekZapisuZalohy,
  type VysledekZapisuZiveho,
  type ZalohaIo,
  type ZdrojeZalohy,
} from "../src/lib/na-kole/zaloha";

const zavreno: NaKoleStavDne = { stav: "zavreno" };

function overit(nazev: string, podminka: boolean, detail = ""): void {
  if (!podminka) throw new Error(detail ? `${nazev}: ${detail}` : nazev);
  console.log(`OK  ${nazev}`);
}

function otevreno(od: string, konec: string): NaKoleStavDne {
  return { stav: "otevreno", intervaly: [{ od, do: konec }] };
}

function tyden(sobota: NaKoleStavDne, nedele: NaKoleStavDne = zavreno) {
  return Object.fromEntries(
    NA_KOLE_DNY.map((den) => [
      den,
      den === "sobota" ? sobota : den === "nedele" ? nedele : zavreno,
    ]),
  );
}

function dokumentNeboChyba(vstup: unknown): NaKoleDokument {
  const vysledek = validovatNaKoleDokument(vstup);
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => `${chyba.cesta}: ${chyba.zprava}`).join(" | "));
  }
  return vysledek.dokument;
}

function kopie<T>(hodnota: T): T {
  return JSON.parse(JSON.stringify(hodnota)) as T;
}

function plnyDokument(): NaKoleDokument {
  return dokumentNeboChyba({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [
      {
        id: "fiktivni-hajenka",
        nazev: "Fiktivní hájenka",
        mistopis: "U fiktivního rybníka",
        odkazMapy: "https://mapy.com/s/fiktivnihajenka",
        verejne: false,
        vyber: { zarazeno: true, poradi: 2 },
        kategorieNarocnosti: 3,
        zdroje: [
          {
            id: "zdroj-hajenky",
            nazev: "Fiktivní vývěska",
            odkaz: "https://example.com/fiktivni-hajenka",
            poznamka: "Interní zdroj hájenky",
          },
        ],
        poznamka: "Interní poznámka hájenky",
        kontrola: {
          posledniOvereni: "2026-05-01",
          nejblizsiKontrola: "2026-05-15",
          pravidelnost: 14,
        },
        bezny: {
          platnost: { typ: "neomezena" },
          tyden: tyden(otevreno("11:00", "02:00")),
        },
        sezony: [
          {
            id: "sezona-leto",
            od: "2026-06-01",
            do: "2026-08-31",
            tyden: tyden(otevreno("10:00", "18:00")),
          },
        ],
        vyjimky: [
          {
            id: "vyjimka-stedry-den",
            od: "2026-12-24",
            do: "2026-12-24",
            udaj: zavreno,
          },
        ],
      },
      {
        id: "fiktivni-rybnik",
        nazev: "Fiktivní rybník",
        mistopis: null,
        odkazMapy: null,
        verejne: true,
        vyber: { zarazeno: true, poradi: 5 },
        kategorieNarocnosti: 1,
        zdroje: [],
        poznamka: "Poznámka rybníka",
        kontrola: {
          posledniOvereni: null,
          nejblizsiKontrola: null,
          pravidelnost: "individualni",
        },
        bezny: {
          platnost: { typ: "neomezena" },
          tyden: tyden(zavreno, otevreno("09:00", "12:00")),
        },
        sezony: [],
        vyjimky: [],
      },
    ],
  });
}

function prazdnyDokument(): NaKoleDokument {
  return dokumentNeboChyba({ verze: NA_KOLE_VERZE_DOKUMENTU, mista: [] });
}

function zdroje(casy: readonly string[], nahody: readonly string[]): ZdrojeZalohy {
  let cas = 0;
  let nahoda = 0;
  return {
    cas: () => new Date(casy[Math.min(cas++, casy.length - 1)] ?? casy[0] ?? ""),
    nahoda: () => nahody[Math.min(nahoda++, nahody.length - 1)] ?? "aaaaaaaa",
  };
}

function pamet(start: NaKoleDokument | null) {
  let dokument = start ? kopie(start) : null;
  let etag = "1";
  let rezim: "platny" | "nedostupne" | "neplatny" | "neexistuje" = start
    ? "platny"
    : "neexistuje";
  const soubory = new Map<string, string>();
  const pocty = { ziveZapisy: 0, zalohyZapisy: 0, smazani: 0, cteniZaloh: 0, cteniZive: 0 };
  let dalsiCteniZmeni: (() => void) | null = null;
  let vlastniZapisZalohy: ((id: string, text: string) => VysledekZapisuZalohy) | null = null;
  let vlastniZapisZivy: ((dokument: NaKoleDokument, etag: string) => VysledekZapisuZiveho) | null =
    null;

  const io: ZalohaIo = {
    async nacistZivy(): Promise<NacteniZivehoDokumentu> {
      pocty.cteniZive += 1;
      if (dalsiCteniZmeni && pocty.cteniZive > 1) dalsiCteniZmeni();
      if (rezim === "nedostupne") return { stav: "nedostupne" };
      if (rezim === "neplatny") return { stav: "neplatny", etag };
      if (rezim === "neexistuje" || !dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument: kopie(dokument), etag };
    },
    async ulozitZivy(novy, znacka) {
      pocty.ziveZapisy += 1;
      if (vlastniZapisZivy) return vlastniZapisZivy(novy, znacka);
      if (znacka !== etag) return { stav: "konflikt" };
      dokument = kopie(novy);
      etag = String(Number(etag) + 1);
      return { stav: "ulozeno", etag };
    },
    async nacistZalohu(id) {
      pocty.cteniZaloh += 1;
      const text = soubory.get(id);
      if (text === undefined) return { stav: "chybi" };
      return { stav: "nacteno", text };
    },
    async ulozitZalohu(id, text) {
      pocty.zalohyZapisy += 1;
      if (vlastniZapisZalohy) return vlastniZapisZalohy(id, text);
      if (soubory.has(id)) return { stav: "obsazeno" };
      soubory.set(id, text);
      return { stav: "ulozeno" };
    },
    async seznamId() {
      return { stav: "nacteno", id: [...soubory.keys()] };
    },
    async smazatZalohu(id) {
      pocty.smazani += 1;
      if (!soubory.has(id)) return { stav: "chybi" };
      soubory.delete(id);
      return { stav: "smazano" };
    },
  };

  return {
    io,
    pocty,
    soubory,
    stav: () => ({ dokument: dokument ? kopie(dokument) : null, etag, rezim }),
    nastavit(novy: NaKoleDokument, novaZnacka: string) {
      dokument = kopie(novy);
      etag = novaZnacka;
      rezim = "platny";
    },
    rezim(dalsi: typeof rezim) {
      rezim = dalsi;
    },
    priDalsimCteni(zmena: () => void) {
      dalsiCteniZmeni = zmena;
    },
    zapisZalohy(zapis: (id: string, text: string) => VysledekZapisuZalohy) {
      vlastniZapisZalohy = zapis;
    },
    zapisZivy(zapis: (dokument: NaKoleDokument, etag: string) => VysledekZapisuZiveho) {
      vlastniZapisZivy = zapis;
    },
  };
}

const klasifikaceZkousky = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

function spojenaZkouska(
  start: NaKoleDokument | null,
  rezim: { zaloha?: "nepotvrzena"; obnova?: "nepotvrzeno"; smazani?: "nepotvrzeno" } = {},
) {
  let dokument = start ? kopie(start) : null;
  let etag = start ? "1" : "0";
  const soubory = new Map<string, string>();
  const stazene: string[] = [];
  const pocty = { prikazy: 0, zalohy: 0, obnovy: 0, smazani: 0 };
  let poradi = 0;
  const zdrojeBeh: ZdrojeZalohy = {
    cas: () => new Date(Date.parse("2026-12-02T13:30:00.000Z") + poradi),
    nahoda: () => {
      poradi += 1;
      return poradi.toString(16).padStart(8, "0");
    },
  };
  const nacist = async (): Promise<NacteniZivehoDokumentu> => {
    if (!dokument) return { stav: "neexistuje" };
    return { stav: "platny", dokument: kopie(dokument), etag };
  };
  const ulozisteIo: NaKoleUlozisteIo = {
    nacist,
    async ulozit(novy, znacka) {
      if (znacka === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (znacka !== etag) {
        throw new BlobPreconditionFailedError();
      }
      dokument = kopie(novy);
      etag = String(Number(etag) + 1);
      return { etag };
    },
  };
  const zalohaIo: ZalohaIo = {
    nacistZivy: nacist,
    async ulozitZivy(novy, znacka) {
      try {
        const vysledek = await ulozisteIo.ulozit(novy, znacka);
        return { stav: "ulozeno", etag: vysledek.etag };
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) return { stav: "konflikt" };
        throw error;
      }
    },
    async nacistZalohu(id) {
      const text = soubory.get(id);
      return text === undefined ? { stav: "chybi" } : { stav: "nacteno", text };
    },
    async ulozitZalohu(id, text) {
      if (soubory.has(id)) return { stav: "obsazeno" };
      soubory.set(id, text);
      return { stav: "ulozeno" };
    },
    async seznamId() {
      return { stav: "nacteno", id: [...soubory.keys()] };
    },
    async smazatZalohu(id) {
      if (!soubory.has(id)) return { stav: "chybi" };
      soubory.delete(id);
      return { stav: "smazano" };
    },
  };
  const io: ZkouskaZalohyIo = {
    nacist,
    ulozitPrikaz: (prikaz) => {
      pocty.prikazy += 1;
      return provestNaKolePrikaz(ulozisteIo, prikaz, klasifikaceZkousky);
    },
    vytvoritZalohu: () => {
      pocty.zalohy += 1;
      if (rezim.zaloha === "nepotvrzena") {
        return Promise.resolve({
          stav: "nepotvrzena",
          id: "20261202T133000000Z-00000001",
          hlaska: NA_KOLE_ZALOHA_HLASKY.nepotvrzena,
        });
      }
      return vytvoritZalohuNaKole(zalohaIo, zdrojeBeh);
    },
    stahnoutZalohu: async (id) => {
      const vysledek = await stahnoutZalohuNaKole(zalohaIo, id);
      if (vysledek.stav === "soubor") stazene.push(vysledek.obsah);
      return vysledek;
    },
    obnovit: (vstup) => {
      pocty.obnovy += 1;
      if (rezim.obnova === "nepotvrzeno") {
        return Promise.resolve({
          stav: "nepotvrzeno",
          hlaska: NA_KOLE_ZALOHA_HLASKY.obnovaNepotvrzena,
        });
      }
      return obnovitNaKoleZeZalohy(zalohaIo, vstup, zdrojeBeh);
    },
    smazatZalohu: (id) => {
      pocty.smazani += 1;
      if (rezim.smazani === "nepotvrzeno") {
        return Promise.resolve({
          stav: "nepotvrzeno",
          hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno,
        });
      }
      return smazatZalohuNaKole(zalohaIo, id);
    },
  };
  return {
    io,
    pocty,
    soubory,
    stazene,
    stav: () => ({ dokument: dokument ? kopie(dokument) : null, etag }),
  };
}

function cestySouboru(adresar: string): string[] {
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (polozka.isDirectory()) nalezene.push(...cestySouboru(cesta));
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) nalezene.push(cesta);
  }
  return nalezene;
}

function textZalohy(dokument: NaKoleDokument, vytvoreno: string): string {
  return serializovatZalohu({ verzeZalohy: NA_KOLE_VERZE_ZALOHY, vytvoreno, dokument });
}

function idZalohy(cas: string, nahoda: string): string {
  const id = sestavitIdZalohy(new Date(cas), nahoda);
  if (!id) throw new Error(`id ${cas} ${nahoda}`);
  return id;
}

function cteniPodleGet(vysledek: { stream: ReadableStream<Uint8Array> | null } | null) {
  const telo = vyhodnotitTeloGetPriPotvrzeniSmazani(vysledek);
  if (telo === "chybi") return { stav: "chybi" as const };
  if (telo === "nedostupne") return { stav: "nedostupne" as const };
  return { stav: "nacteno" as const, text: "stále uloženo" };
}

async function smazaniPoGet(
  cteni: () => Promise<
    { stav: "chybi" } | { stav: "nedostupne" } | { stav: "nacteno"; text: string }
  >,
) {
  const selhani = async () => {
    throw new Error("mimo potvrzení smazání");
  };
  return smazatZalohuNaKole(
    {
      nacistZivy: selhani,
      ulozitZivy: selhani,
      ulozitZalohu: selhani,
      seznamId: selhani,
      smazatZalohu: async () => ({ stav: "smazano" }),
      nacistZalohu: cteni,
    },
    idZalohy("2026-12-02T12:00:00.000Z", "abcd1234"),
  );
}

async function overitPotvrzeniAPrehled(): Promise<void> {
  const prazdnyTok = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.close();
    },
  });
  overit(
    "null z get znamená absenci souboru",
    vyhodnotitTeloGetPriPotvrzeniSmazani(null) === "chybi" &&
      vyhodnotitTeloGetPriPotvrzeniSmazani({ stream: null }) === "nedostupne" &&
      vyhodnotitTeloGetPriPotvrzeniSmazani({ stream: prazdnyTok }) === "telo",
  );

  const poNull = await smazaniPoGet(async () => cteniPodleGet(null));
  const poPrazdnemTele = await smazaniPoGet(async () => cteniPodleGet({ stream: null }));
  const poTele = await smazaniPoGet(async () => cteniPodleGet({ stream: prazdnyTok }));
  const poChybe = await smazaniPoGet(async () => {
    throw new Error("čtení selhalo");
  });
  overit(
    "potvrzené smazání přijme jen absenci",
    poNull.stav === "smazano" &&
      poNull.hlaska === NA_KOLE_ZALOHA_HLASKY.smazano &&
      poPrazdnemTele.stav === "nepotvrzeno" &&
      poPrazdnemTele.hlaska === NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno &&
      poTele.stav === "nepotvrzeno" &&
      poChybe.stav === "nepotvrzeno" &&
      poChybe.hlaska === NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno,
  );

  const ocekavane = dokumentyPraktickeZkouskyZalohy();
  if (!ocekavane) throw new Error("obsah praktické zkoušky");
  const bezpecnostniId = idZalohy("2026-12-02T13:50:00.000Z", "bbbbbbbb");
  const pozdejsiId = idZalohy("2026-12-02T16:00:00.000Z", "cccccccc");
  const druhaShoda = idZalohy("2026-12-02T17:00:00.000Z", "dddddddd");
  const rybnik = ocekavane.predObnovou.mista[0];
  overit(
    "obsah zkoušky rozliší původní a bezpečnostní zálohu",
    ocekavane.puvodni.mista.length === 2 &&
      ocekavane.predObnovou.mista.length === 1 &&
      rybnik?.id === "fiktivni-rybnik" &&
      rybnik?.nazev === "Změněný rybník" &&
      !ocekavane.predObnovou.mista.some((misto) => misto.id === "fiktivni-hajenka"),
  );

  const puvodniVstup: VstupZalohyPrehledu = {
    id: ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY,
    vSeznamu: true,
    casSouboru: "2026-12-02T13:49:40.000Z",
    cteni: { stav: "nacteno", text: textZalohy(ocekavane.puvodni, "2026-12-02T13:49:39.661Z") },
  };
  const bezpecnostniVstup: VstupZalohyPrehledu = {
    id: bezpecnostniId,
    vSeznamu: true,
    casSouboru: "2026-12-02T16:30:00.000Z",
    cteni: { stav: "nacteno", text: textZalohy(ocekavane.predObnovou, "2026-12-02T13:50:00.000Z") },
  };
  const pozdejsiVstup: VstupZalohyPrehledu = {
    id: pozdejsiId,
    vSeznamu: true,
    casSouboru: "2026-12-02T16:00:01.000Z",
    cteni: { stav: "nacteno", text: textZalohy(ocekavane.puvodni, "2026-12-02T16:00:00.000Z") },
  };
  const prehled = sestavitPrehledZalohZkousky(
    [pozdejsiVstup, puvodniVstup, bezpecnostniVstup],
    true,
  );
  const radekBezpecnostni = prehled.radky.find((radek) => radek.id === bezpecnostniId);
  overit(
    "bezpečnostní zálohu určuje obsah, ne pozdější čas",
    prehled.puvodni ===
      `Původní záloha ${ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY} existuje. Její obsah odpovídá dvěma fiktivním místům z praktické zkoušky, ještě před změnou.` &&
      prehled.bezpecnostni ===
        `Bezpečnostní záloha praktické zkoušky je ${bezpecnostniId}. Je v ní jen změněný rybník, hájenka v ní není.` &&
      radekBezpecnostni?.zarazeni ===
        "Bezpečnostní záloha praktické zkoušky. Zařazeno podle obsahu." &&
      radekBezpecnostni?.casVytvoreni === "2026-12-02T13:50:00.000Z" &&
      prehled.radky.find((radek) => radek.id === pozdejsiId)?.zarazeni ===
        "Má obsah původní zálohy, ale jiný identifikátor. Bezpečnostní záloha to není.",
  );

  const chybejici = sestavitPrehledZalohZkousky(
    [
      {
        id: ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY,
        vSeznamu: false,
        casSouboru: null,
        cteni: { stav: "chybi" },
      },
      bezpecnostniVstup,
    ],
    true,
  );
  overit(
    "chybějící původní záloha se hlásí jen při potvrzené absenci",
    chybejici.puvodni ===
      `Původní záloha ${ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY} v seznamu není a čtení souboru hlásí, že neexistuje.` &&
      chybejici.bezpecnostni.includes(bezpecnostniId),
  );

  const neoverena = sestavitPrehledZalohZkousky(
    [
      {
        ...puvodniVstup,
        cteni: { stav: "nedostupne" },
      },
      bezpecnostniVstup,
    ],
    true,
  );
  overit(
    "neúspěšné čtení není absence a neuzavře bezpečnostní zálohu",
    neoverena.puvodni ===
      `Původní zálohu ${ID_PUVODNI_ZALOHY_PRAKTICKE_ZKOUSKY} se nepodařilo načíst. Není tím potvrzeno, že soubor chybí.` &&
      neoverena.bezpecnostni ===
        `Záloha ${bezpecnostniId} má obsah stavu před obnovou, ale jinou zálohu se nepodařilo načíst. Jednoznačně ji proto neoznačuji.`,
  );

  const dve = sestavitPrehledZalohZkousky(
    [
      puvodniVstup,
      bezpecnostniVstup,
      {
        id: druhaShoda,
        vSeznamu: true,
        casSouboru: "2026-12-02T17:00:01.000Z",
        cteni: {
          stav: "nacteno",
          text: textZalohy(ocekavane.predObnovou, "2026-12-02T17:00:00.000Z"),
        },
      },
    ],
    true,
  );
  overit(
    "dvě stejné zálohy se neoznačí jako jedna bezpečnostní",
    dve.bezpecnostni.includes(bezpecnostniId) &&
      dve.bezpecnostni.includes(druhaShoda) &&
      dve.bezpecnostni.endsWith("Jednu bezpečnostní zálohu z nich nelze určit.") &&
      dve.radky.every((radek) => !radek.zarazeni.startsWith("Bezpečnostní záloha praktické zkoušky.")),
  );

  const neuplny = sestavitPrehledZalohZkousky([bezpecnostniVstup], false);
  overit(
    "neúplný seznam neurčí bezpečnostní zálohu",
    neuplny.bezpecnostni ===
      "Úplný seznam záloh se nepodařilo načíst. Bezpečnostní zálohu podle toho nelze určit.",
  );

  overit(
    "prázdný živý dokument se v přehledu popíše",
    popisZivehoDokumentu({ stav: "platny", dokument: prazdnyDokument(), etag: "znacka" }) ===
      "Živý dokument je platný. Verze 1, míst: 0. Je to platný prázdný dokument.",
  );
}

function pripravitUklid(volby: {
  dokument?: NaKoleDokument;
  ids?: readonly string[];
  text?: string | null;
  vysledekSmazani?: "smazano" | "nepotvrzeno" | "selhalo";
  absence?: "chybi" | "existuje" | "nedostupne";
  idsPo?: readonly string[];
  etagPo?: string;
}) {
  const dokument = volby.dokument ?? prazdnyDokument();
  const ids = volby.ids ?? [ID_BEZPECNOSTNI_ZALOHY_UKLIDU];
  let hotovo = false;
  const smazane: string[] = [];
  const io: UklidZalohyIo = {
    nacist: async () => ({
      stav: "platny",
      dokument,
      etag: hotovo ? (volby.etagPo ?? "e1") : "e1",
    }),
    seznam: async () => ({
      stav: "nacteno",
      hlaska: NA_KOLE_ZALOHA_HLASKY.seznam,
      polozky: (hotovo ? (volby.idsPo ?? []) : ids).map((polozka) => ({
        id: polozka,
        stav: "platna" as const,
        vytvoreno: "2026-12-02T13:49:42.441Z",
        pocetMist: 0,
        velikostBajtu: 1,
      })),
    }),
    stahnout: async (zadane) => {
      if (volby.text === null || zadane !== ID_BEZPECNOSTNI_ZALOHY_UKLIDU || !volby.text) {
        return { stav: "chybi", hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
      }
      const validace = validovatSouborZalohy(volby.text);
      if (!validace.ok) return { stav: "poskozena", hlaska: NA_KOLE_ZALOHA_HLASKY.poskozena };
      return {
        stav: "soubor",
        id: zadane,
        nazev: `na-kole-zaloha-${zadane}.json`,
        obsah: volby.text,
        zaloha: validace.zaloha,
        hlaska: NA_KOLE_ZALOHA_HLASKY.soubor,
      };
    },
    smazat: async (zadane) => {
      smazane.push(zadane);
      if (volby.vysledekSmazani === "nepotvrzeno") {
        return { stav: "nepotvrzeno", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniNepotvrzeno };
      }
      if (volby.vysledekSmazani === "selhalo") {
        return { stav: "selhalo", hlaska: NA_KOLE_ZALOHA_HLASKY.smazaniSelhalo };
      }
      hotovo = true;
      return { stav: "smazano", id: zadane, hlaska: NA_KOLE_ZALOHA_HLASKY.smazano };
    },
    overitAbsenci: async () => {
      if (volby.absence === "existuje") {
        return { stav: "existuje", hlaska: "Záloha je pořád v úložišti." };
      }
      if (volby.absence === "nedostupne") {
        return {
          stav: "nedostupne",
          hlaska: "Čtení zálohy se nepodařilo. Není tím potvrzeno, že soubor chybí.",
        };
      }
      return { stav: "chybi", hlaska: NA_KOLE_ZALOHA_HLASKY.chybi };
    },
  };
  return { io, smazane };
}

async function overitUklid(): Promise<void> {
  const ocekavane = dokumentyPraktickeZkouskyZalohy();
  if (!ocekavane) throw new Error("obsah úklidu");
  const id = ID_BEZPECNOSTNI_ZALOHY_UKLIDU;
  const text = textZalohy(ocekavane.predObnovou, "2026-12-02T13:49:42.441Z");
  const jinyText = textZalohy(ocekavane.puvodni, "2026-12-02T13:49:42.441Z");
  const jineId = idZalohy("2026-12-02T18:00:00.000Z", "eeeeeeee");

  const uspech = pripravitUklid({ text });
  const vysledek = await spustitUklidBezpecnostniZalohy(uspech.io);
  overit(
    "úklid smaže jen ověřenou bezpečnostní zálohu",
    vysledek.vysledek === "prosel" &&
      uspech.smazane.length === 1 &&
      uspech.smazane[0] === id &&
      vysledek.zaver.includes(id) &&
      vysledek.zaver.includes("Seznam záloh je prázdný") &&
      vysledek.skutecnyStav ===
        "Živý dokument je platný. Verze 1, míst: 0. Je to platný prázdný dokument.",
  );

  const sMistem = pripravitUklid({ text, dokument: ocekavane.predObnovou });
  const zastavenoMistem = await spustitUklidBezpecnostniZalohy(sMistem.io);
  const jinySeznam = pripravitUklid({ text, ids: [id, jineId] });
  const zastavenoSeznamem = await spustitUklidBezpecnostniZalohy(jinySeznam.io);
  const jinyObsah = pripravitUklid({ text: jinyText });
  const zastavenoObsahem = await spustitUklidBezpecnostniZalohy(jinyObsah.io);
  const jinaZaloha = pripravitUklid({ text, ids: [jineId] });
  const zastavenoJinou = await spustitUklidBezpecnostniZalohy(jinaZaloha.io);
  overit(
    "úklid se nespustí mimo ověřenou jedinou zálohu",
    zastavenoMistem.vysledek === "zastaveno" &&
      sMistem.smazane.length === 0 &&
      zastavenoSeznamem.vysledek === "zastaveno" &&
      jinySeznam.smazane.length === 0 &&
      zastavenoObsahem.vysledek === "zastaveno" &&
      jinyObsah.smazane.length === 0 &&
      zastavenoJinou.vysledek === "zastaveno" &&
      jinaZaloha.smazane.length === 0,
  );

  const nepotvrzeno = pripravitUklid({ text, vysledekSmazani: "nepotvrzeno" });
  const nejasne = await spustitUklidBezpecnostniZalohy(nepotvrzeno.io);
  const staleTu = pripravitUklid({ text, absence: "existuje" });
  const neshoda = await spustitUklidBezpecnostniZalohy(staleTu.io);
  const zbytek = pripravitUklid({ text, idsPo: [jineId] });
  const dalsiSoubor = await spustitUklidBezpecnostniZalohy(zbytek.io);
  const jinaZnacka = pripravitUklid({ text, etagPo: "e2" });
  const zmenenyDokument = await spustitUklidBezpecnostniZalohy(jinaZnacka.io);
  overit(
    "nejasný nebo nesedící úklid nemaže dál",
    nejasne.vysledek === "nepotvrzeno" &&
      nepotvrzeno.smazane.length === 1 &&
      neshoda.vysledek === "neshoda" &&
      staleTu.smazane.length === 1 &&
      dalsiSoubor.vysledek === "neshoda" &&
      zbytek.smazane.length === 1 &&
      zbytek.smazane[0] === id &&
      zmenenyDokument.vysledek === "neshoda" &&
      jinaZnacka.smazane.length === 1,
  );
}

async function hlavni(): Promise<void> {
  const puvodni = plnyDokument();
  const rybnik = puvodni.mista[1];
  if (!puvodni.mista[0] || !rybnik) throw new Error("Testovací dokument nemá obě místa.");
  const prvniCas = "2026-12-02T13:16:00.123Z";
  const druhyCas = "2026-12-02T13:20:00.456Z";
  const tretiCas = "2026-12-02T13:25:00.789Z";

  const uplna = pamet(puvodni);
  const vytvorena = await vytvoritZalohuNaKole(
    uplna.io,
    zdroje([prvniCas], ["aaaaaaaa"]),
  );
  const idUplne = sestavitIdZalohy(new Date(prvniCas), "aaaaaaaa");
  overit(
    "vytvoření úplné zálohy",
    vytvorena.stav === "vytvorena" &&
      vytvorena.id === idUplne &&
      vytvorena.vytvoreno === prvniCas &&
      uplna.pocty.ziveZapisy === 0 &&
      uplna.soubory.size === 1,
  );

  const ulozenyText = idUplne ? uplna.soubory.get(idUplne) ?? "" : "";
  const nactena = validovatSouborZalohy(ulozenyText);
  const misto = nactena.ok ? nactena.zaloha.dokument.mista[0] : undefined;
  const druhe = nactena.ok ? nactena.zaloha.dokument.mista[1] : undefined;
  const poradiHajenky = misto?.vyber.zarazeno === true ? misto.vyber.poradi : null;
  const poradiRybniku = druhe?.vyber.zarazeno === true ? druhe.vyber.poradi : null;
  const sobota = misto?.bezny.tyden.sobota;
  const sobotniInterval = sobota?.stav === "otevreno" ? sobota.intervaly[0] : undefined;
  overit(
    "zachování všech údajů",
    nactena.ok &&
      nactena.zaloha.verzeZalohy === NA_KOLE_VERZE_ZALOHY &&
      JSON.stringify(nactena.zaloha.dokument) === JSON.stringify(puvodni) &&
      misto?.verejne === false &&
      poradiHajenky === 2 &&
      misto?.poznamka === "Interní poznámka hájenky" &&
      misto?.zdroje[0]?.nazev === "Fiktivní vývěska" &&
      misto?.zdroje[0]?.poznamka === "Interní zdroj hájenky" &&
      misto?.kontrola.posledniOvereni === "2026-05-01" &&
      misto?.kontrola.nejblizsiKontrola === "2026-05-15" &&
      misto?.kontrola.pravidelnost === 14 &&
      sobota?.stav === "otevreno" &&
      sobotniInterval?.od === "11:00" &&
      sobotniInterval?.do === "02:00" &&
      misto?.bezny.tyden.nedele.stav === "zavreno" &&
      misto?.sezony[0]?.id === "sezona-leto" &&
      misto?.vyjimky[0]?.id === "vyjimka-stedry-den" &&
      misto?.odkazMapy === "https://mapy.com/s/fiktivnihajenka" &&
      misto?.kategorieNarocnosti === 3 &&
      druhe?.id === "fiktivni-rybnik" &&
      poradiRybniku === 5 &&
      !ulozenyText.includes("BLOB_READ_WRITE_TOKEN") &&
      !ulozenyText.includes("vercel_blob_rw") &&
      !ulozenyText.includes("ADMIN_HESLO"),
  );

  const prazdna = pamet(prazdnyDokument());
  const zalohaPrazdna = await vytvoritZalohuNaKole(prazdna.io, zdroje([prvniCas], ["cccccccc"]));
  const textPrazdne = zalohaPrazdna.stav === "vytvorena" ? prazdna.soubory.get(zalohaPrazdna.id) : "";
  const nactenaPrazdna = validovatSouborZalohy(textPrazdne || "");
  overit(
    "platný prázdný dokument lze zálohovat",
    zalohaPrazdna.stav === "vytvorena" &&
      nactenaPrazdna.ok &&
      nactenaPrazdna.zaloha.dokument.mista.length === 0 &&
      nactenaPrazdna.zaloha.dokument.verze === 1,
  );

  const bezCteni = pamet(puvodni);
  bezCteni.rezim("nedostupne");
  const chybaCteni = await vytvoritZalohuNaKole(bezCteni.io, zdroje([prvniCas], ["dddddddd"]));
  overit(
    "chyba čtení nevytvoří prázdnou zálohu",
    chybaCteni.stav === "nedostupne" && bezCteni.pocty.zalohyZapisy === 0 && bezCteni.soubory.size === 0,
  );

  const neplatny = pamet(puvodni);
  neplatny.rezim("neplatny");
  const chybaObsahu = await vytvoritZalohuNaKole(neplatny.io, zdroje([prvniCas], ["eeeeeeee"]));
  overit(
    "neplatný dokument nevytvoří prázdnou zálohu",
    chybaObsahu.stav === "neplatnyDokument" && neplatny.pocty.zalohyZapisy === 0,
  );

  const chybejici = pamet(null);
  const bezDokumentu = await vytvoritZalohuNaKole(chybejici.io, zdroje([prvniCas], ["ffffffff"]));
  overit(
    "chybějící dokument nevytvoří prázdnou zálohu",
    bezDokumentu.stav === "neexistuje" && chybejici.pocty.zalohyZapisy === 0,
  );

  const selhani = pamet(puvodni);
  selhani.zapisZalohy(() => ({ stav: "selhalo" }));
  const nevytvorena = await vytvoritZalohuNaKole(selhani.io, zdroje([prvniCas], ["aaaaaaaa"]));
  overit(
    "chyba při vytváření zálohy",
    nevytvorena.stav === "selhala" && selhani.soubory.size === 0 && selhani.pocty.ziveZapisy === 0,
  );

  const neoverena = pamet(puvodni);
  neoverena.zapisZalohy((id) => {
    neoverena.soubory.set(id, "{\"jiny\":true}");
    return { stav: "ulozeno" };
  });
  const nepotvrzena = await vytvoritZalohuNaKole(neoverena.io, zdroje([prvniCas], ["aaaaaaaa"]));
  overit("nepotvrzené uložení není úspěch", nepotvrzena.stav === "nepotvrzena");

  const obsazena = pamet(puvodni);
  const stareId = sestavitIdZalohy(new Date(prvniCas), "aaaaaaaa");
  if (!stareId) throw new Error("Starší záloha nemá platné id.");
  obsazena.soubory.set(stareId, "STAVAJICI");
  const nova = await vytvoritZalohuNaKole(
    obsazena.io,
    zdroje([prvniCas, prvniCas], ["aaaaaaaa", "bbbbbbbb"]),
  );
  overit(
    "nová záloha nepřepíše starší",
    nova.stav === "vytvorena" &&
      nova.id.endsWith("-bbbbbbbb") &&
      obsazena.soubory.get(stareId) === "STAVAJICI" &&
      obsazena.soubory.size === 2,
  );

  const vice = pamet(puvodni);
  const prvni = await vytvoritZalohuNaKole(vice.io, zdroje([prvniCas], ["aaaaaaaa"]));
  vice.nastavit(prazdnyDokument(), "2");
  const druha = await vytvoritZalohuNaKole(vice.io, zdroje([druhyCas], ["bbbbbbbb"]));
  const seznam = await nacistSeznamZalohNaKole(vice.io);
  overit(
    "více samostatných záloh",
    prvni.stav === "vytvorena" &&
      druha.stav === "vytvorena" &&
      prvni.id !== druha.id &&
      seznam.stav === "nacteno" &&
      seznam.polozky.length === 2,
  );
  overit(
    "seznam záloh ukazuje čas vytvoření",
    seznam.stav === "nacteno" &&
      seznam.polozky[0]?.stav === "platna" &&
      seznam.polozky[0].vytvoreno === druhyCas &&
      seznam.polozky[1]?.stav === "platna" &&
      seznam.polozky[1].vytvoreno === prvniCas,
  );
  overit(
    "seznam platné zálohy uvádí počet míst a velikost",
    seznam.stav === "nacteno" &&
      seznam.polozky[0]?.stav === "platna" &&
      seznam.polozky[0].pocetMist === 0 &&
      seznam.polozky[0].velikostBajtu > 0 &&
      seznam.polozky[1]?.stav === "platna" &&
      seznam.polozky[1].pocetMist === puvodni.mista.length &&
      seznam.polozky[1].velikostBajtu > 0,
  );

  if (prvni.stav !== "vytvorena") throw new Error("První záloha nevznikla.");
  const stazena = await stahnoutZalohuNaKole(vice.io, prvni.id);
  const znovuNactena = stazena.stav === "soubor" ? validovatSouborZalohy(stazena.obsah) : null;
  overit(
    "stažení a opětovné načtení souboru",
    stazena.stav === "soubor" &&
      stazena.nazev === `na-kole-zaloha-${prvni.id}.json` &&
      znovuNactena !== null &&
      znovuNactena.ok === true &&
      JSON.stringify(znovuNactena.zaloha.dokument) === JSON.stringify(puvodni) &&
      znovuNactena.zaloha.vytvoreno === prvniCas,
  );

  const externi = stazena.stav === "soubor" ? validovatSouborZalohy(stazena.obsah) : null;
  const sCizimKlicem = stazena.stav === "soubor"
    ? validovatSouborZalohy(stazena.obsah.replace("{", "{\"heslo\":\"tajne\","))
    : null;
  overit(
    "validace zálohy z externího souboru",
    externi?.ok === true && sCizimKlicem?.ok === false && sCizimKlicem?.duvod === "poskozena",
  );

  const poskozena = pamet(puvodni);
  const idPoskozene = sestavitIdZalohy(new Date(prvniCas), "aaaaaaaa");
  if (!idPoskozene) throw new Error("Poškozená záloha nemá id.");
  poskozena.soubory.set(idPoskozene, "{");
  const odmitnuta = await obnovitNaKoleZeZalohy(
    poskozena.io,
    { id: idPoskozene, potvrzeni: true, ocekavanaZnacka: "1" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  overit(
    "odmítnutí poškozené zálohy",
    odmitnuta.stav === "poskozenaZaloha" && poskozena.pocty.ziveZapisy === 0 && poskozena.pocty.zalohyZapisy === 0,
  );

  const verze = pamet(puvodni);
  const idVerze = sestavitIdZalohy(new Date(prvniCas), "aaaaaaaa");
  if (!idVerze || !idUplne) throw new Error("Záloha verze nemá id.");
  verze.soubory.set(idVerze, ulozenyText.replace("\"verzeZalohy\":1", "\"verzeZalohy\":2"));
  const jinaVerze = await obnovitNaKoleZeZalohy(
    verze.io,
    { id: idVerze, potvrzeni: true, ocekavanaZnacka: "1" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  const dokumentJineVerze = ulozenyText.replace("\"verze\":1", "\"verze\":9");
  const validaceDokumentu = validovatSouborZalohy(dokumentJineVerze);
  overit(
    "odmítnutí nekompatibilní verze",
    jinaVerze.stav === "nekompatibilniVerze" &&
      verze.pocty.ziveZapisy === 0 &&
      validaceDokumentu.ok === false &&
      validaceDokumentu.duvod === "nekompatibilniVerze",
  );

  const bezPotvrzeni = pamet(puvodni);
  const ceka = await obnovitNaKoleZeZalohy(
    bezPotvrzeni.io,
    { id: idUplne, potvrzeni: false, ocekavanaZnacka: "1" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  overit(
    "obnova bez potvrzení nic nezmění",
    ceka.stav === "vyzadujePotvrzeni" &&
      bezPotvrzeni.pocty.cteniZive === 0 &&
      bezPotvrzeni.pocty.cteniZaloh === 0 &&
      bezPotvrzeni.pocty.ziveZapisy === 0 &&
      bezPotvrzeni.pocty.zalohyZapisy === 0,
  );

  const obnova = pamet(puvodni);
  const zalohaPredZmenou = await vytvoritZalohuNaKole(obnova.io, zdroje([prvniCas], ["aaaaaaaa"]));
  if (zalohaPredZmenou.stav !== "vytvorena") throw new Error("Záloha před změnou nevznikla.");
  const zmeneny = dokumentNeboChyba({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [{ ...kopie(rybnik), nazev: "Změněný rybník", poznamka: "Dočasná změna" }],
  });
  obnova.nastavit(zmeneny, "2");
  const obnoveno = await obnovitNaKoleZeZalohy(
    obnova.io,
    { id: zalohaPredZmenou.id, potvrzeni: true, ocekavanaZnacka: "2" },
    zdroje([tretiCas], ["cccccccc"]),
  );
  const bezpecnostniId = obnoveno.stav === "obnoveno" ? obnoveno.bezpecnostniZalohaId : "";
  const bezpecnostni = validovatSouborZalohy(obnova.soubory.get(bezpecnostniId) ?? "");
  overit(
    "bezpečnostní záloha před obnovou",
    obnoveno.stav === "obnoveno" &&
      bezpecnostni.ok &&
      JSON.stringify(bezpecnostni.zaloha.dokument) === JSON.stringify(zmeneny) &&
      bezpecnostniId !== zalohaPredZmenou.id,
  );
  overit(
    "úplná obnova původních údajů",
    obnoveno.stav === "obnoveno" &&
      JSON.stringify(obnova.stav().dokument) === JSON.stringify(puvodni) &&
      JSON.stringify(obnoveno.dokument) === JSON.stringify(puvodni),
  );
  const kontrola = await stahnoutZalohuNaKole(obnova.io, zalohaPredZmenou.id);
  overit(
    "ověření výsledku po obnově",
    kontrola.stav === "soubor" &&
      JSON.stringify(kontrola.zaloha.dokument) === JSON.stringify(obnova.stav().dokument) &&
      obnova.soubory.get(zalohaPredZmenou.id) === vice.soubory.get(prvni.id),
  );

  const bezZalohy = pamet(puvodni);
  if (!idUplne) throw new Error("Chybí id zálohy.");
  bezZalohy.soubory.set(idUplne, ulozenyText);
  bezZalohy.zapisZalohy(() => ({ stav: "selhalo" }));
  const zastavena = await obnovitNaKoleZeZalohy(
    bezZalohy.io,
    { id: idUplne, potvrzeni: true, ocekavanaZnacka: "1" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  overit(
    "zastavení obnovy při selhání zálohy",
    zastavena.stav === "bezpecnostniZalohaSelhala" &&
      bezZalohy.pocty.ziveZapisy === 0 &&
      JSON.stringify(bezZalohy.stav().dokument) === JSON.stringify(puvodni),
  );

  const soubeh = pamet(puvodni);
  soubeh.soubory.set(idUplne, ulozenyText);
  const konflikt = await obnovitNaKoleZeZalohy(
    soubeh.io,
    { id: idUplne, potvrzeni: true, ocekavanaZnacka: "stara-znacka" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  overit(
    "konflikt při souběžné změně",
    konflikt.stav === "konflikt" && soubeh.pocty.ziveZapisy === 0 && soubeh.pocty.zalohyZapisy === 0,
  );

  const soubehPoZaloze = pamet(puvodni);
  soubehPoZaloze.soubory.set(idUplne, ulozenyText);
  soubehPoZaloze.priDalsimCteni(() => soubehPoZaloze.nastavit(zmeneny, "9"));
  const konfliktPozdeji = await obnovitNaKoleZeZalohy(
    soubehPoZaloze.io,
    { id: idUplne, potvrzeni: true, ocekavanaZnacka: "1" },
    zdroje([druhyCas], ["bbbbbbbb"]),
  );
  overit(
    "konflikt po bezpečnostní záloze zastaví přepis",
    konfliktPozdeji.stav === "konflikt" &&
      konfliktPozdeji.bezpecnostniZalohaId !== undefined &&
      soubehPoZaloze.pocty.ziveZapisy === 0 &&
      soubehPoZaloze.stav().etag === "9",
  );

  let volano = false;
  const neprihlaseno = await vyhradneProSpravce(
    async () => false,
    async () => {
      volano = true;
      return "spusteno";
    },
  );
  const prihlaseno = await vyhradneProSpravce(async () => true, async () => "spusteno");
  overit(
    "ochrana před nepřihlášeným přístupem",
    typeof neprihlaseno !== "string" &&
      neprihlaseno.stav === "neprihlaseno" &&
      volano === false &&
      prihlaseno === "spusteno",
  );

  const uklid = pamet(puvodni);
  const prvniUklid = await vytvoritZalohuNaKole(uklid.io, zdroje([prvniCas], ["aaaaaaaa"]));
  const druhaUklid = await vytvoritZalohuNaKole(uklid.io, zdroje([druhyCas], ["bbbbbbbb"]));
  if (prvniUklid.stav !== "vytvorena" || druhaUklid.stav !== "vytvorena") {
    throw new Error("Zálohy pro smazání nevznikly.");
  }
  const predSmazanim = uklid.stav();
  const smazana = await smazatZalohuNaKole(uklid.io, prvniUklid.id);
  const cizí = await smazatZalohuNaKole(uklid.io, "../na-kole/dokument");
  overit(
    "smazání jen zvolené zálohy",
    smazana.stav === "smazano" &&
      !uklid.soubory.has(prvniUklid.id) &&
      uklid.soubory.has(druhaUklid.id) &&
      cizí.stav === "neplatneId" &&
      uklid.pocty.smazani === 1 &&
      JSON.stringify(uklid.stav().dokument) === JSON.stringify(predSmazanim.dokument),
  );

  const starsiId = sestavitIdZalohy(new Date("2026-12-02T12:00:00.000Z"), "ffffffff");
  if (!starsiId) throw new Error("Starší záloha zkoušky nemá id.");
  const cela = spojenaZkouska(prazdnyDokument());
  cela.soubory.set(starsiId, "STAVAJICI");
  const celaZkouska = await spustitZkouskuZalohyNaKole(cela.io);
  const bezpecnostniSoubor = cela.stazene.find((text) => text.includes("Změněný rybník"));
  const puvodniSoubor = cela.stazene.find((text) => text.includes("Fiktivní hájenka"));
  overit(
    "praktická zkouška zálohy projde na prázdném dokumentu",
    celaZkouska.vysledek === "prosel" &&
      celaZkouska.kroky.every((krok) => krok.stav === "prosel") &&
      celaZkouska.kroky.some((krok) => krok.nazev === "Stažení a opětovné načtení souboru") &&
      celaZkouska.kroky.some((krok) => krok.nazev === "Bezpečnostní záloha z obnovy") &&
      cela.pocty.zalohy === 1 &&
      cela.pocty.obnovy === 1 &&
      cela.pocty.smazani === 2 &&
      cela.stav().dokument?.mista.length === 0 &&
      cela.stav().dokument?.verze === 1 &&
      cela.soubory.size === 1 &&
      cela.soubory.get(starsiId) === "STAVAJICI" &&
      puvodniSoubor !== undefined &&
      validovatSouborZalohy(puvodniSoubor).ok === true &&
      bezpecnostniSoubor !== undefined &&
      !bezpecnostniSoubor.includes("fiktivni-hajenka") &&
      validovatSouborZalohy(bezpecnostniSoubor).ok === true,
  );

  const obsazenaZkouska = spojenaZkouska(plnyDokument());
  const zastavenaZkouska = await spustitZkouskuZalohyNaKole(obsazenaZkouska.io);
  overit(
    "praktická zkouška zálohy se zastaví, když dokument už obsahuje místo",
    zastavenaZkouska.vysledek === "zastaveno" &&
      obsazenaZkouska.pocty.prikazy === 0 &&
      obsazenaZkouska.pocty.zalohy === 0 &&
      obsazenaZkouska.pocty.obnovy === 0 &&
      obsazenaZkouska.pocty.smazani === 0,
  );

  const bezDokumentuZkouska = spojenaZkouska(null);
  const bezDokumentuVysledek = await spustitZkouskuZalohyNaKole(bezDokumentuZkouska.io);
  overit(
    "praktická zkouška zálohy bez platného dokumentu nezapisuje",
    bezDokumentuVysledek.vysledek === "selhaniPredZapisem" &&
      bezDokumentuZkouska.pocty.prikazy === 0 &&
      bezDokumentuZkouska.pocty.zalohy === 0,
  );

  const nepotvrzenaZaloha = spojenaZkouska(prazdnyDokument(), { zaloha: "nepotvrzena" });
  const nepotvrzenaZalohaVysledek = await spustitZkouskuZalohyNaKole(nepotvrzenaZaloha.io);
  overit(
    "nepotvrzená záloha nezahájí obnovu ani úklid",
    nepotvrzenaZalohaVysledek.vysledek === "nepotvrzeno" &&
      nepotvrzenaZaloha.pocty.obnovy === 0 &&
      nepotvrzenaZaloha.pocty.smazani === 0 &&
      nepotvrzenaZaloha.stav().dokument?.mista.length === 2,
  );

  const nepotvrzenaObnova = spojenaZkouska(prazdnyDokument(), { obnova: "nepotvrzeno" });
  const nepotvrzenaObnovaVysledek = await spustitZkouskuZalohyNaKole(nepotvrzenaObnova.io);
  overit(
    "nepotvrzená obnova nepokračuje úklidem",
    nepotvrzenaObnovaVysledek.vysledek === "nepotvrzeno" &&
      nepotvrzenaObnova.pocty.smazani === 0 &&
      nepotvrzenaObnova.stav().dokument?.mista.length === 1,
  );

  const nepotvrzenyUklid = spojenaZkouska(prazdnyDokument(), { smazani: "nepotvrzeno" });
  const nepotvrzenyUklidVysledek = await spustitZkouskuZalohyNaKole(nepotvrzenyUklid.io);
  overit(
    "po nepotvrzeném smazání zůstane druhá záloha",
    nepotvrzenyUklidVysledek.vysledek === "nepotvrzeno" &&
      nepotvrzenyUklid.pocty.smazani === 1 &&
      nepotvrzenyUklid.soubory.size === 2 &&
      nepotvrzenyUklid.stav().dokument?.mista.length === 0,
  );

  await overitPotvrzeniAPrehled();
  await overitUklid();

  const souborText = serializovatZalohu({
    verzeZalohy: NA_KOLE_VERZE_ZALOHY,
    vytvoreno: prvniCas,
    dokument: prazdnyDokument(),
  });
  const souborOtisk = otiskZalohy({
    verzeZalohy: NA_KOLE_VERZE_ZALOHY,
    vytvoreno: prvniCas,
    dokument: prazdnyDokument(),
  });
  const zeSouboru = pamet(puvodni);
  const spatnyOtisk = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    { text: souborText, potvrzeni: true, ocekavanaZnacka: "1", otisk: "jiny-otisk" },
    zdroje([druhyCas], ["dddddddd"]),
  );
  const poskozenySoubor = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    { text: "{", potvrzeni: true, ocekavanaZnacka: "1", otisk: "{" },
    zdroje([druhyCas], ["dddddddd"]),
  );
  const ciziKlic = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    {
      text: souborText.replace(/}$/, ',"heslo":"tajne"}'),
      potvrzeni: true,
      ocekavanaZnacka: "1",
      otisk: souborOtisk,
    },
    zdroje([druhyCas], ["dddddddd"]),
  );
  const jinaVerzeSouboru = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    {
      text: souborText.replace('"verzeZalohy":1', '"verzeZalohy":2'),
      potvrzeni: true,
      ocekavanaZnacka: "1",
      otisk: souborOtisk,
    },
    zdroje([druhyCas], ["dddddddd"]),
  );
  const bezPotvrzeniSouboru = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    { text: souborText, potvrzeni: false, ocekavanaZnacka: "1", otisk: souborOtisk },
    zdroje([druhyCas], ["dddddddd"]),
  );
  const staraZnacka = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    { text: souborText, potvrzeni: true, ocekavanaZnacka: "stara", otisk: souborOtisk },
    zdroje([druhyCas], ["dddddddd"]),
  );
  overit(
    "poškozený nebo nepotvrzený soubor se neobnovuje",
    spatnyOtisk.stav === "jinyObsah" &&
      poskozenySoubor.stav === "poskozenaZaloha" &&
      ciziKlic.stav === "poskozenaZaloha" &&
      jinaVerzeSouboru.stav === "nekompatibilniVerze" &&
      bezPotvrzeniSouboru.stav === "vyzadujePotvrzeni" &&
      staraZnacka.stav === "konflikt" &&
      zeSouboru.pocty.zalohyZapisy === 0 &&
      zeSouboru.pocty.ziveZapisy === 0 &&
      zeSouboru.soubory.size === 0 &&
      JSON.stringify(zeSouboru.stav().dokument) === JSON.stringify(puvodni),
  );

  const obnovaSouboru = await obnovitNaKoleZeSouboru(
    zeSouboru.io,
    { text: souborText, potvrzeni: true, ocekavanaZnacka: "1", otisk: souborOtisk },
    zdroje([tretiCas], ["eeeeeeee"]),
  );
  const ulozenaBezpecnost = [...zeSouboru.soubory.values()];
  const overenaBezpecnost =
    ulozenaBezpecnost.length === 1 ? validovatSouborZalohy(ulozenaBezpecnost[0] ?? "") : null;
  overit(
    "obnova z místního souboru neukládá jeho kopii",
    obnovaSouboru.stav === "obnoveno" &&
      zeSouboru.pocty.zalohyZapisy === 1 &&
      zeSouboru.pocty.ziveZapisy === 1 &&
      zeSouboru.soubory.size === 1 &&
      !ulozenaBezpecnost.includes(souborText) &&
      overenaBezpecnost?.ok === true &&
      JSON.stringify(overenaBezpecnost.zaloha.dokument) === JSON.stringify(puvodni) &&
      JSON.stringify(zeSouboru.stav().dokument) === JSON.stringify(prazdnyDokument()) &&
      obnovaSouboru.bezpecnostniZalohaId !== undefined,
  );

  const online = pamet(puvodni);
  const onlineZaloha = await vytvoritZalohuNaKole(online.io, zdroje([prvniCas], ["ffffffff"]));
  if (onlineZaloha.stav !== "vytvorena") throw new Error("Online záloha pro otisk nevznikla.");
  const stazeny = await stahnoutZalohuNaKole(online.io, onlineZaloha.id);
  if (stazeny.stav !== "soubor") throw new Error("Online záloha pro otisk nejde stáhnout.");
  const zapisyPredOdmítnutim = online.pocty.ziveZapisy;
  const zalohyPredOdmítnutim = online.pocty.zalohyZapisy;
  const odmitnutyObsah = await obnovitNaKoleZeZalohy(
    online.io,
    {
      id: onlineZaloha.id,
      potvrzeni: true,
      ocekavanaZnacka: online.stav().etag,
      otisk: "jiny-otisk",
    },
    zdroje([druhyCas], ["11111111"]),
  );
  overit(
    "obnova s jiným obsahem nic nezapíše a nezkouší novější verzi",
    odmitnutyObsah.stav === "jinyObsah" &&
      online.pocty.ziveZapisy === zapisyPredOdmítnutim &&
      online.pocty.zalohyZapisy === zalohyPredOdmítnutim &&
      online.soubory.size === 1,
  );

  const root = fileURLToPath(new URL("..", import.meta.url));
  const slozka = cestySouboru(join(root, "src/lib/na-kole/zaloha"))
    .map((cesta) => readFileSync(cesta, "utf8"))
    .join("\n");
  const sit = readFileSync(join(root, "src/lib/na-kole/zaloha/sit.ts"), "utf8");
  const docasnaZkouska = join(root, "src/app/na-kole/admin/zkouska-zalohy");
  const cteniStavu = join(root, "src/app/na-kole/admin/stav-zaloh");
  const slozkaUklidu = join(root, "src/app/na-kole/admin/uklid-zalohy");
  const aplikace = cestySouboru(join(root, "src/app")).filter((cesta) =>
    readFileSync(cesta, "utf8").includes("na-kole/zaloha"),
  );
  const povolenaAdministrace = aplikace.every((cesta) => {
    const normalni = cesta.replaceAll("\\", "/");
    const text = readFileSync(cesta, "utf8");
    return (
      (normalni.includes("/na-kole/admin/sprava/zaloha/") ||
        normalni.includes("/api/na-kole/zaloha/")) &&
      !text.includes("brana-uceni") &&
      !text.includes("BLOB_READ_WRITE_TOKEN") &&
      !text.includes("na-kole/uloziste")
    );
  });
  const rozhrani = readFileSync(
    join(root, "src/components/na-kole/admin/NaKoleZalohyPrehled.tsx"),
    "utf8",
  );
  const akceZaloh = readFileSync(
    join(root, "src/app/na-kole/admin/sprava/zaloha/zalohy-akce.ts"),
    "utf8",
  );
  const obnovaSouboruVAkci = akceZaloh.slice(
    akceZaloh.indexOf("export async function obnovitZalohuZeSouboruAkce"),
    akceZaloh.indexOf("export async function odstranitZalohuAkce"),
  );
  const obnovaSouboruVSiti = sit.slice(
    sit.indexOf("export function obnovitDokumentNaKoleZeSouboru"),
    sit.indexOf("export function nacistZnackuZivehoDokumentuNaKole"),
  );
  const textUklidu = readFileSync(join(root, "src/lib/na-kole/zaloha/uklid.ts"), "utf8");
  const bezneCteni = sit.slice(sit.indexOf("nacistZalohu: async"), sit.indexOf("ulozitZalohu:"));
  const cteniSdk = sit.slice(
    sit.indexOf("async function cistZalohuPodleSdk"),
    sit.indexOf("async function cistZalohuProPotvrzeniSmazani"),
  );
  const sdk = readFileSync(join(root, "node_modules/@vercel/blob/dist/index.js"), "utf8");
  const getSdk = sdk.slice(sdk.indexOf("// src/get.ts"), sdk.indexOf("// src/list.ts"));
  const cestaZiveho = "na-kole/dokument.json";
  const cestaZalohy = cestaZalohyNaKole(idUplne);
  const volbyPred = (od: string, kam: string, volani: string) => {
    const cast = sit.slice(sit.indexOf(od), sit.indexOf(kam));
    const volby = cast.indexOf("volbySoukromychZaloh()");
    const sitni = cast.indexOf(volani);
    return volby >= 0 && sitni > volby;
  };
  overit(
    "oddělení od živého dokumentu a kulturních dat",
    povolenaAdministrace &&
      aplikace.length > 0 &&
      obnovaSouboruVSiti.includes("sPrihlasenim") &&
      obnovaSouboruVSiti.includes("obnovitNaKoleZeSouboru") &&
      !obnovaSouboruVSiti.includes("ulozitZalohu") &&
      !obnovaSouboruVSiti.includes("put(") &&
      !obnovaSouboruVAkci.includes("vytvoritZalohu") &&
      !sit.includes("zaznamenatNaKoleHistorii") &&
      !sit.includes("ulozitNaKolePrikaz") &&
      rozhrani.includes("Záchranné zálohy") &&
      rozhrani.includes("Vytvořit zálohu") &&
      rozhrani.includes("Obnovit ze souboru") &&
      rozhrani.includes("Opravdu obnovit") &&
      rozhrani.includes("Opravdu odstranit") &&
      rozhrani.includes("Ponechat") &&
      rozhrani.includes("nahradí aktuální stav míst") &&
      rozhrani.includes("bezpečnostní záloha") &&
      !rozhrani.includes("window.confirm") &&
      !rozhrani.includes("nk-chyba") &&
      !slozka.includes("ukazkova") &&
      !slozka.includes("BLOB_READ_WRITE_TOKEN") &&
      !slozka.includes("vercel_blob") &&
      !slozka.includes("@vercel/blob") &&
      !slozka.includes("brana-") &&
      sit.includes("allowOverwrite: false") &&
      !sit.includes("allowOverwrite: true") &&
      sit.includes("useCache: false") &&
      sit.includes("vyhradneProSpravce") &&
      sit.includes("jeNaKoleTestovaciBeh") &&
      sit.includes('prostrediNaKole() !== "produkce"') &&
      sit.includes("volbySoukromehoUlozisteNaKole()") &&
      sit.includes("nacistDokumentMistProSpravu") &&
      sit.includes("vytvoritBlobUlozisteNaKoleProSpravu().ulozit") &&
      !sit.includes("nacistUlozenyNaKoleDokument") &&
      !sit.includes("vytvoritBlobUlozisteNaKole()") &&
      !sit.includes(", {}") &&
      !sit.includes("BLOB_READ_WRITE_TOKEN") &&
      !sit.includes('access: "public"') &&
      volbyPred("nacistZalohu: async", "ulozitZalohu:", "get(") &&
      volbyPred("ulozitZalohu: async", "seznamId:", "put(") &&
      volbyPred("seznamId: async", "smazatZalohu:", "list(") &&
      volbyPred("smazatZalohu: async", "async function sPrihlasenim", "del(") &&
      volbyPred("async function cistZalohuPodleSdk", "async function cistZalohuProPotvrzeniSmazani", "get(") &&
      !sit.includes(cestaZiveho) &&
      !existsSync(docasnaZkouska) &&
      !existsSync(cteniStavu) &&
      !existsSync(slozkaUklidu) &&
      !existsSync(join(root, "src/lib/na-kole/zaloha/zkouska-sit.ts")) &&
      !existsSync(join(root, "src/lib/na-kole/zaloha/uklid-sit.ts")) &&
      readFileSync(join(root, "src/lib/na-kole/zaloha/obalka.ts"), "utf8").includes(
        ID_BEZPECNOSTNI_ZALOHY_UKLIDU,
      ) &&
      textUklidu.includes("ID_BEZPECNOSTNI_ZALOHY_UKLIDU") &&
      textUklidu.includes("io.smazat(id)") &&
      !textUklidu.includes("vytvoritZalohu") &&
      !textUklidu.includes("ulozitZivy") &&
      !textUklidu.includes("put(") &&
      sit.includes("cistZalohuPodleSdk(id)") &&
      !sit.includes("nacistPrehledZalohNaKole") &&
      !sit.includes("overitAbsenciZalohyNaKole") &&
      bezneCteni.includes("vysledek === null || !vysledek.stream") &&
      bezneCteni.includes('return { stav: "nedostupne" }') &&
      !bezneCteni.includes("vyhodnotitTeloGetPriPotvrzeniSmazani") &&
      cteniSdk.includes("vyhodnotitTeloGetPriPotvrzeniSmazani") &&
      cteniSdk.includes('if (telo === "chybi") return { stav: "chybi" };') &&
      cteniSdk.includes("instanceof BlobNotFoundError") &&
      sit.includes("nacistZalohu: cistZalohuProPotvrzeniSmazani") &&
      !sit
        .slice(
          sit.indexOf("export function vytvoritZalohuDokumentuNaKole"),
          sit.indexOf("async function cistZalohuPodleSdk"),
        )
        .includes("cistZalohuPodleSdk") &&
      sit.includes("vytvoritZalohuDokumentuNaKole") &&
      sit.includes("obnovitDokumentNaKoleZeZalohy") &&
      sit.includes("smazatJednuZalohuNaKole") &&
      sit.includes("nacistDokumentMistProSpravu") &&
      getSdk.includes("if (response.status === 404)") &&
      getSdk.includes("return null;") &&
      getSdk.includes("if (response.status === 304)") &&
      getSdk.includes("stream: null") &&
      getSdk.includes('throw new BlobError("Response body is null")') &&
      cestaZalohy === `${NA_KOLE_PREFIX_ZALOH}${idUplne}.json` &&
      !cestaZiveho.startsWith(NA_KOLE_PREFIX_ZALOH),
  );

  console.log("Všechna ověření záloh prošla.");
}

void hlavni().then(
  () => undefined,
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
