/**
 * Ověření záloh NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-zaloha
 * Síť nevolá a soubor sit.ts nenačítá.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import {
  NA_KOLE_PREFIX_ZALOH,
  NA_KOLE_VERZE_ZALOHY,
  cestaZalohyNaKole,
  nacistSeznamZalohNaKole,
  obnovitNaKoleZeZalohy,
  sestavitIdZalohy,
  smazatZalohuNaKole,
  stahnoutZalohuNaKole,
  validovatSouborZalohy,
  vyhradneProSpravce,
  vytvoritZalohuNaKole,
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

function cestySouboru(adresar: string): string[] {
  const nalezene: string[] = [];
  for (const polozka of readdirSync(adresar, { withFileTypes: true })) {
    const cesta = join(adresar, polozka.name);
    if (polozka.isDirectory()) nalezene.push(...cestySouboru(cesta));
    else if (polozka.name.endsWith(".ts") || polozka.name.endsWith(".tsx")) nalezene.push(cesta);
  }
  return nalezene;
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

  const root = fileURLToPath(new URL("..", import.meta.url));
  const slozka = cestySouboru(join(root, "src/lib/na-kole/zaloha"))
    .map((cesta) => readFileSync(cesta, "utf8"))
    .join("\n");
  const sit = readFileSync(join(root, "src/lib/na-kole/zaloha/sit.ts"), "utf8");
  const aplikace = cestySouboru(join(root, "src/app")).filter((cesta) =>
    readFileSync(cesta, "utf8").includes("na-kole/zaloha"),
  );
  const cestaZiveho = "na-kole/dokument.json";
  const cestaZalohy = cestaZalohyNaKole(idUplne);
  overit(
    "oddělení od živého dokumentu a kulturních dat",
    aplikace.length === 0 &&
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
      !sit.includes(cestaZiveho) &&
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
