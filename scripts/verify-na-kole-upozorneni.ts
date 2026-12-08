/**
 * Nastavitelný roční termín kontroly kontaktů.
 * Spuštění: npm run test:na-kole-upozorneni
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BranaDatum } from "@/lib/brana/cas";
import {
  jenProSpravce,
  NA_KOLE_ADMIN_ODMITNUTI,
  type OdmitnutyPristupAdmin,
} from "@/lib/na-kole/admin/pristup";
import { NA_KOLE_DNY, type NaKoleMisto, type NaKoleStavDne, type NaKoleTyden } from "@/lib/na-kole/model";
import {
  NA_KOLE_PRODUKCNI_ULOZISTE,
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
  uplatnitPojistkuVolby,
  volbySoukromehoUlozisteNaKole,
} from "@/lib/na-kole/pojistka-blob";
import { sestavitPozornost, type PodkladSpolupracePozornosti } from "@/lib/na-kole/pozornost/vypocet";
import { terminProVypocet, ulozitTermin, type CteniUpozorneni, type UpozorneniIo } from "@/lib/na-kole/upozorneni/smycka";
import { HLASKA_TERMIN_POSKOZENY, UPOZORNENI_CESTA, type UpozorneniDokument } from "@/lib/na-kole/upozorneni/typy";
import { dokumentTerminu, jePlatnyTerminKontaktu, sestavitDokumentUpozorneni } from "@/lib/na-kole/upozorneni/validace";

const DNES = datum(2026, 4, 1);
const ZAVRENO: NaKoleStavDne = { stav: "zavreno" };
const SPOLUPRACE = '{"verze":1,"zaznamy":[]}';

function datum(rok: number, mesic: number, den: number): BranaDatum {
  return { rok, mesic, den };
}

function tyden(stav: NaKoleStavDne): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, stav])) as NaKoleTyden;
}

function misto(id: string, cast: Partial<NaKoleMisto> = {}): NaKoleMisto {
  return {
    id,
    nazev: id,
    interniLokalita: null,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 2,
    zdroje: [],
    poznamka: null,
    kontrola: { posledniOvereni: null, nejblizsiKontrola: "2099-06-01", pravidelnost: "individualni" },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden(ZAVRENO) },
    sezony: [],
    vyjimky: [],
    ...cast,
  };
}

function telefon(mistoId: string, overeniKontaktu: string | null = null): PodkladSpolupracePozornosti {
  return { mistoId, generace: "g", telefon: "123", overeniKontaktu, odkazy: [] };
}

function typy(zastavka: NaKoleMisto, kontakty: PodkladSpolupracePozornosti[], dnes: BranaDatum, mesic: number, den: number) {
  return sestavitPozornost([zastavka], kontakty, dnes, { mesic, den }).flatMap((polozka) =>
    polozka.duvody.map((duvod) => duvod.typ),
  );
}

function pamet(pocatek: CteniUpozorneni): UpozorneniIo & { stav: () => CteniUpozorneni; zapisu: () => number } {
  let aktualni = pocatek;
  let pocet = 0;
  return {
    stav: () => aktualni,
    zapisu: () => pocet,
    nacist: async () => aktualni,
    ulozit: async (dokument, etag) => {
      pocet += 1;
      if (aktualni.stav === "platny" && aktualni.etag !== etag) {
        throw new Error("precondition failed");
      }
      if (aktualni.stav === "neexistuje" && etag !== null) throw new Error("precondition failed");
      if (aktualni.stav !== "neexistuje" && etag === null) throw new Error("already exists");
      const dalsi = `e-${pocet}`;
      aktualni = { stav: "platny", dokument, etag: dalsi };
      return { etag: dalsi };
    },
  };
}

function stejne(nazev: string, skutecnost: unknown, ocekavano: unknown) {
  const a = JSON.stringify(skutecnost);
  const b = JSON.stringify(ocekavano);
  if (a !== b) {
    console.error(`\n${nazev}\n  skutečnost: ${a}\n  očekáváno:  ${b}`);
    process.exitCode = 1;
  }
}

async function overitUlozeni() {
  const chybi = pamet({ stav: "neexistuje" });
  stejne("čtení chybějícího dokumentu nezakládá soubor", terminProVypocet(await chybi.nacist()), {
    ok: true,
    termin: { mesic: 3, den: 1 },
    etag: null,
  });
  stejne("čtení samo nezapisuje", chybi.zapisu(), 0);

  const prvni = await ulozitTermin(chybi, 4, 15, null);
  stejne("uložení 15. dubna", prvni.stav === "ulozeno" && prvni.dokument.terminKontaktu, { mesic: 4, den: 15 });
  const nacteno = await chybi.nacist();
  stejne("po uložení je termín v dokumentu", nacteno.stav === "platny" && nacteno.dokument.terminKontaktu, {
    mesic: 4,
    den: 15,
  });

  const poUlozeni = chybi.stav();
  const etag = poUlozeni.stav === "platny" ? poUlozeni.etag : null;
  const zpet = await ulozitTermin(chybi, 1, 1, etag);
  stejne("posun termínu dozadu", zpet.stav === "ulozeno" && zpet.dokument.terminKontaktu, { mesic: 1, den: 1 });
  const dopredu = await ulozitTermin(chybi, 6, 1, zpet.stav === "ulozeno" ? zpet.etag : null);
  stejne("posun termínu dopředu", dopredu.stav === "ulozeno" && dopredu.dokument.terminKontaktu, { mesic: 6, den: 1 });

  const zastavka = misto("a");
  const kontakt = telefon("a");
  const pred = JSON.stringify(kontakt);
  stejne("1. března už nastal", typy(zastavka, [kontakt], DNES, 3, 1), ["kontakt"]);
  const vychoziTermin = terminProVypocet({ stav: "neexistuje" });
  stejne(
    "Pozornost z chybějícího dokumentu dostane 1. březen a čtení nic nezaloží",
    vychoziTermin.ok === true &&
      vychoziTermin.etag === null &&
      typy(
        zastavka,
        [kontakt],
        DNES,
        vychoziTermin.ok ? vychoziTermin.termin.mesic : 0,
        vychoziTermin.ok ? vychoziTermin.termin.den : 0,
      ),
    ["kontakt"],
  );
  stejne("15. duben ještě nenastal", typy(zastavka, [kontakt], DNES, 4, 15), []);
  stejne("1. leden už nastal", typy(zastavka, [kontakt], datum(2026, 2, 15), 1, 1), ["kontakt"]);
  stejne("březen v únoru ještě nenastal", typy(zastavka, [kontakt], datum(2026, 2, 15), 3, 1), []);
  stejne("ověřený kontakt zůstává čistý", typy(zastavka, [telefon("a", "2026-01-15")], DNES, 1, 1), []);
  stejne("ověření kontaktu se zápisem termínu nemění", JSON.parse(pred), kontakt);

  const skryta = misto("s", { verejne: false });
  stejne("skrytá zastávka se dál počítá", typy(skryta, [telefon("s")], DNES, 3, 1), ["kontakt"]);

  const sPlatnosti = misto("p", {
    bezny: {
      platnost: { typ: "omezena", od: "2026-01-01", do: "2026-03-31" },
      tyden: tyden(ZAVRENO),
    },
    kontrola: { posledniOvereni: null, nejblizsiKontrola: "2026-03-01", pravidelnost: "individualni" },
  });
  stejne(
    "ostatní důvody zůstávají, když Kontakt zmizí",
    typy(sPlatnosti, [telefon("p")], DNES, 4, 15).sort(),
    ["kontrola", "platnost"],
  );

  stejne("29. únor neexistuje", jePlatnyTerminKontaktu(2, 29), false);
  stejne("28. únor existuje", jePlatnyTerminKontaktu(2, 28), true);
  stejne("31. duben neexistuje", jePlatnyTerminKontaktu(4, 31), false);
  for (const [mesic, den] of [
    [0, 1],
    [13, 1],
    [1, 0],
    [1, 32],
  ] as const) {
    const odmitnuto = await ulozitTermin(pamet({ stav: "neexistuje" }), mesic, den, null);
    stejne(`odmítnuté datum ${den}.${mesic}.`, odmitnuto.stav, "neplatne");
  }

  const poskozeny = pamet({ stav: "neplatny", etag: "e-poskozeny" });
  const cteniPoskozeneho = await poskozeny.nacist();
  stejne("poškozené nastavení nejde použít jako 1. březen", terminProVypocet(cteniPoskozeneho), {
    ok: false,
    hlaska: HLASKA_TERMIN_POSKOZENY,
  });
  const zapisPresPoskozeni = await ulozitTermin(poskozeny, 3, 1, "e-poskozeny");
  stejne("poškozený dokument se nepřepíše", zapisPresPoskozeni.stav, "neplatnyDokument");
  stejne("poškozené čtení nezapisuje", poskozeny.zapisu(), 0);

  const vypadek = pamet({ stav: "neexistuje" });
  vypadek.nacist = async () => {
    throw new Error("výpadek čtení");
  };
  stejne("chyba čtení nezapisuje", (await ulozitTermin(vypadek, 3, 1, null)).stav, "nedostupne");
  stejne("chyba čtení nenechá zápis", vypadek.zapisu(), 0);

  const zapisSelze = pamet({ stav: "neexistuje" });
  zapisSelze.ulozit = async () => {
    throw new Error("výpadek zápisu");
  };
  stejne("chyba zápisu nic nepotvrdí", (await ulozitTermin(zapisSelze, 5, 1, null)).stav, "nedostupne");
  stejne("po chybě zápisu dokument dál chybí", zapisSelze.stav().stav, "neexistuje");

  const soubezny = pamet({ stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" });
  soubezny.ulozit = async () => {
    const dalsi = dokumentTerminu(6, 2);
    const nosic = soubezny as UpozorneniIo & { stav: () => CteniUpozorneni };
    nosic.nacist = async () => ({ stav: "platny", dokument: dalsi, etag: "e2" });
    (nosic as { stav: () => CteniUpozorneni }).stav = () => ({ stav: "platny", dokument: dalsi, etag: "e2" });
    throw new Error("precondition failed");
  };
  const konflikt = await ulozitTermin(soubezny, 4, 15, "e1");
  stejne("souběh nic nepřepíše", konflikt.stav, "konflikt");
  stejne("zůstane novější termín", soubezny.stav(), {
    stav: "platny",
    dokument: dokumentTerminu(6, 2),
    etag: "e2",
  });

  const evidence = { slot: "2026-04-06", stav: "odeslano" as const };
  const jenSouhrn = pamet({ stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" });
  let cteniSouhrnu = 0;
  const zapisySouhrnu: { dokument: UpozorneniDokument; etag: string | null }[] = [];
  jenSouhrn.nacist = async () => {
    cteniSouhrnu += 1;
    if (cteniSouhrnu === 1) return { stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" };
    return {
      stav: "platny",
      dokument: sestavitDokumentUpozorneni(3, 1, evidence),
      etag: "e2",
    };
  };
  jenSouhrn.ulozit = async (dokument, etag) => {
    zapisySouhrnu.push({ dokument, etag });
    if (zapisySouhrnu.length === 1) throw new Error("precondition failed");
    return { etag: "e3" };
  };
  const ulozenyPoSouhrnu = await ulozitTermin(jenSouhrn, 4, 15, "e1");
  stejne(
    "změna jen evidence umožní uložit nový termín a evidenci ponechá",
    ulozenyPoSouhrnu.stav === "ulozeno" &&
      zapisySouhrnu.length === 2 &&
      zapisySouhrnu[1]?.etag === "e2" &&
      zapisySouhrnu[1]?.dokument.terminKontaktu.mesic === 4 &&
      zapisySouhrnu[1]?.dokument.terminKontaktu.den === 15 &&
      zapisySouhrnu[1]?.dokument.posledniSouhrn?.slot === evidence.slot &&
      zapisySouhrnu[1]?.dokument.posledniSouhrn?.stav === evidence.stav,
    true,
  );

  const ciziTermin = pamet({ stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" });
  let cteniCiziho = 0;
  let zapisuCiziho = 0;
  ciziTermin.nacist = async () => {
    cteniCiziho += 1;
    if (cteniCiziho === 1) return { stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" };
    return { stav: "platny", dokument: dokumentTerminu(6, 2), etag: "e2" };
  };
  ciziTermin.ulozit = async () => {
    zapisuCiziho += 1;
    throw new Error("precondition failed");
  };
  const odmitnutyCizi = await ulozitTermin(ciziTermin, 4, 15, "e1");
  stejne(
    "změna samotného termínu novější údaj nepřepíše",
    odmitnutyCizi.stav === "konflikt" && zapisuCiziho === 1 && cteniCiziho >= 2,
    true,
  );

  const vycerpany = pamet({ stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" });
  let cteniVycerpaneho = 0;
  let zapisuVycerpaneho = 0;
  vycerpany.nacist = async () => {
    cteniVycerpaneho += 1;
    if (cteniVycerpaneho === 1) return { stav: "platny", dokument: dokumentTerminu(3, 1), etag: "e1" };
    return {
      stav: "platny",
      dokument: sestavitDokumentUpozorneni(3, 1, evidence),
      etag: `e-${cteniVycerpaneho}`,
    };
  };
  vycerpany.ulozit = async () => {
    zapisuVycerpaneho += 1;
    throw new Error("precondition failed");
  };
  const poCtyrech = await ulozitTermin(vycerpany, 4, 15, "e1");
  stejne("souběh evidence se po čtyřech pokusech vzdá", poCtyrech.stav === "konflikt" && zapisuVycerpaneho === 4, true);
  stejne("dokument spolupráce se nemění", SPOLUPRACE, '{"verze":1,"zaznamy":[]}');
}

function overitZdroje() {
  const koren = join(fileURLToPath(new URL(".", import.meta.url)), "..");
  const slozka = readFileSync(join(koren, "src/lib/na-kole/upozorneni/typy.ts"), "utf8");
  const smycka = readFileSync(join(koren, "src/lib/na-kole/upozorneni/smycka.ts"), "utf8");
  const blob = readFileSync(join(koren, "src/lib/na-kole/upozorneni/blob.ts"), "utf8");
  const sit = readFileSync(join(koren, "src/lib/na-kole/upozorneni/sit.ts"), "utf8");
  const akce = readFileSync(join(koren, "src/app/na-kole/admin/sprava/upozorneni/actions.ts"), "utf8");
  const stranka = readFileSync(join(koren, "src/app/na-kole/admin/sprava/upozorneni/page.tsx"), "utf8");
  const formular = readFileSync(join(koren, "src/components/na-kole/admin/FormularTerminKontaktu.tsx"), "utf8");
  const pozornost = readFileSync(join(koren, "src/app/na-kole/admin/sprava/pozornost/page.tsx"), "utf8");
  const vypocet = readFileSync(join(koren, "src/lib/na-kole/pozornost/vypocet.ts"), "utf8");
  const css = readFileSync(join(koren, "src/app/na-kole/admin/na-kole-admin.css"), "utf8");
  const cele = [slozka, smycka, blob, sit, akce, stranka, formular].join("\n");
  stejne(
    "nastavení nemá cron, web-push ani kulturní bránu",
    cele.includes("web-push") || cele.includes("casovy-plan") || cele.includes("ulozitBranaPush") || cele.includes("cron"),
    false,
  );
  stejne("cesta dokumentu", slozka.includes("na-kole/upozorneni.json"), true);
  stejne("únor má strop 28", readFileSync(join(koren, "src/lib/na-kole/upozorneni/validace.ts"), "utf8").includes("31, 28, 31"), true);
  stejne(
    "formulář má den, měsíc a uložení",
    formular.includes("Každoroční kontrola kontaktů") &&
      formular.includes("Den") &&
      formular.includes("Měsíc") &&
      formular.includes("Uložit") &&
      slozka.includes("březen"),
    true,
  );
  const denPole = formular.slice(formular.indexOf("<input"), formular.indexOf("<select"));
  stejne(
    "den používá stejné označení celé hodnoty jako ostatní číselná pole",
    formular.includes("useOznaceniHodnoty") &&
      denPole.includes("onFocus={oznaceniDne.onFocus}") &&
      denPole.includes("onMouseUp={oznaceniDne.onMouseUp}") &&
      denPole.includes("onBlur={oznaceniDne.onBlur}") &&
      !formular.slice(formular.indexOf("<select")).includes("useOznaceniHodnoty"),
    true,
  );
  stejne("stránka říká pražské datum", stranka.includes("Europe/Prague"), true);
  stejne("pozornost dostává uložený termín", pozornost.includes("nastaveni.termin"), true);
  stejne("výpočet se nemění o zápis", vypocet.includes("ulozit"), false);
  const zapis = akce.slice(akce.indexOf("export async function ulozitTerminKontaktuAkce"));
  stejne("obnova seznamů je až po uložení", zapis.indexOf("revalidatePath") > zapis.indexOf('vysledek.stav === "ulozeno"'), true);
  stejne("den a měsíc jsou vedle sebe", css.includes(".nk-termin-rada") && css.includes("flex-wrap: nowrap"), true);
  stejne("souběh má čtyři pokusy", smycka.includes("for (let pokus = 1; pokus <= 4; pokus += 1)"), true);
  const rezBlobu = blob.indexOf("/** Správa podle společných voleb. */");
  const starsiBlob = blob.slice(0, rezBlobu);
  const spravaBlobu = blob.slice(rezBlobu);
  stejne(
    "správcovská továrna předá společné volby a první zápis nepřepíše",
    UPOZORNENI_CESTA === "na-kole/upozorneni.json" &&
      rezBlobu > 0 &&
      starsiBlob.includes("export function vytvoritBlobUpozorneni()") &&
      starsiBlob.indexOf("vyzadovatTestovaciBeh()") < starsiBlob.indexOf("put(") &&
      !starsiBlob.includes("volbySoukromehoUlozisteNaKole()") &&
      spravaBlobu.indexOf("volbySoukromehoUlozisteNaKole()") < spravaBlobu.indexOf("head(") &&
      spravaBlobu.indexOf("volbySoukromehoUlozisteNaKole()") < spravaBlobu.indexOf("put(") &&
      spravaBlobu.includes("allowOverwrite: etag !== null") &&
      spravaBlobu.includes("...(etag !== null ? { ifMatch: etag } : {})") &&
      spravaBlobu.includes("UPOZORNENI_CESTA") &&
      sit.includes("jenProSpravce(jeAdminPrihlasen") &&
      sit.indexOf("jenProSpravce(") < sit.indexOf("prostrediNaKole()") &&
      sit.indexOf("prostrediNaKole()") < sit.indexOf("vytvoritBlobUpozorneniProSpravu()") &&
      sit.includes("nacistUpozorneniProSpravu") &&
      sit.includes("terminUpozorneniProSpravu") &&
      sit.includes("ulozitTerminProSpravu") &&
      !sit.includes("vytvoritBlobUpozorneni()") &&
      !sit.includes("vyhodnotitSouhrn"),
    true,
  );
  const korenSrc = join(koren, "src");
  const volajiciSouhrnu = souboryZdroju(korenSrc).filter((cesta) =>
    readFileSync(cesta, "utf8").includes("vyhodnotitSouhrn"),
  );
  const volajiciTovarny = souboryZdroju(korenSrc).filter((cesta) =>
    readFileSync(cesta, "utf8").includes("vytvoritBlobUpozorneniProSpravu"),
  );
  const cestaSouhrnu = join("upozorneni", "souhrn.ts");
  const cestaPlanu = join("api", "na-kole", "pozornost", "souhrn", "route.ts");
  stejne(
    "automatický souhrn volá jen chráněná cesta a rozhodnutí zůstává bez úložiště",
    volajiciSouhrnu.length === 2 &&
      volajiciSouhrnu.some((cesta) => cesta.endsWith(cestaSouhrnu)) &&
      volajiciSouhrnu.some((cesta) => cesta.endsWith(cestaPlanu)) &&
      !readFileSync(join(koren, "src/lib/na-kole/upozorneni/souhrn.ts"), "utf8").includes("vytvoritBlobUpozorneniProSpravu") &&
      !readFileSync(join(koren, "src/lib/na-kole/upozorneni/souhrn.ts"), "utf8").includes("volbySoukromehoUlozisteNaKole") &&
      volajiciTovarny.length === 3 &&
      volajiciTovarny.some((cesta) => cesta.endsWith(cestaPlanu)) &&
      volajiciTovarny.filter((cesta) => cesta.endsWith(cestaPlanu)).length === 1,
    true,
  );
}

const TOKEN_PRODUKCE = `vercel_blob_rw_${NA_KOLE_PRODUKCNI_ULOZISTE}_pouzeProTest`;
const TOKEN_KULTURNI = "vercel_blob_rw_8l4CDeJsxUEt11AJ_pouzeProTest";
const KULTURNI_ID = "8l4CDeJsxUEt11AJ";

function jeOdmitnutyPristup(
  vysledek: string | OdmitnutyPristupAdmin,
): vysledek is OdmitnutyPristupAdmin {
  return typeof vysledek !== "string";
}

function souboryZdroju(adresar: string, vysledek: string[] = []): string[] {
  for (const nazev of readdirSync(adresar)) {
    const cesta = join(adresar, nazev);
    if (statSync(cesta).isDirectory()) souboryZdroju(cesta, vysledek);
    else if (nazev.endsWith(".ts") || nazev.endsWith(".tsx")) vysledek.push(cesta);
  }
  return vysledek;
}

async function overitVolbyAPrihlaseni() {
  let volani = 0;
  const neprihlaseny = await jenProSpravce(
    async () => false,
    async () => {
      volani += 1;
      return "zapis";
    },
  );
  const chybaPrihlaseni = await jenProSpravce(
    async () => {
      throw new Error("auth");
    },
    async () => {
      volani += 1;
      return "zapis";
    },
  );
  stejne(
    "nepřihlášený správce termín nečte ani nezapisuje",
    jeOdmitnutyPristup(neprihlaseny) &&
      neprihlaseny.stav === "odmitnuto" &&
      neprihlaseny.hlaska === NA_KOLE_ADMIN_ODMITNUTI &&
      jeOdmitnutyPristup(chybaPrihlaseni) &&
      chybaPrihlaseni.stav === "odmitnuto" &&
      volani === 0,
    true,
  );

  const puvodni = new Map<string, string | undefined>();
  const klice = [
    "VERCEL_ENV",
    "VERCEL_GIT_COMMIT_REF",
    "VERCEL_OIDC_TOKEN",
    "NA_KOLE_PROD_STORE_ID",
    "NA_KOLE_PROD_READ_WRITE_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
    "BLOB_STORE_ID",
  ] as const;
  for (const klic of klice) puvodni.set(klic, process.env[klic]);
  const smazat = () => {
    for (const klic of klice) delete process.env[klic];
  };
  const zastavit = (nazev: string, operace: () => void) => {
    try {
      operace();
      stejne(nazev, false, true);
    } catch {
      stejne(nazev, true, true);
    }
  };

  try {
    smazat();
    process.env.VERCEL_ENV = "production";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PRODUKCE;
    process.env.BLOB_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    process.env.BLOB_STORE_ID = KULTURNI_ID;
    const produkce = volbySoukromehoUlozisteNaKole();
    const poProdukci = uplatnitPojistkuVolby(produkce) as { storeId?: string; token?: string; access?: string };
    stejne(
      "produkční termín míří do vlastního úložiště a ne do kulturního",
      produkce.access === "private" &&
        produkce.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        produkce.token === TOKEN_PRODUKCE &&
        poProdukci.storeId === NA_KOLE_PRODUKCNI_ULOZISTE &&
        poProdukci.token === TOKEN_PRODUKCE &&
        !JSON.stringify(produkce).includes(KULTURNI_ID) &&
        !JSON.stringify(poProdukci).includes(KULTURNI_ID),
      true,
    );
    delete process.env.NA_KOLE_PROD_READ_WRITE_TOKEN;
    zastavit("chybějící produkční token volby nevrátí", () => {
      volbySoukromehoUlozisteNaKole();
    });
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    zastavit("kulturní token volby nevrátí", () => {
      volbySoukromehoUlozisteNaKole();
    });

    smazat();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.NA_KOLE_PROD_STORE_ID = NA_KOLE_PRODUKCNI_ULOZISTE;
    process.env.NA_KOLE_PROD_READ_WRITE_TOKEN = TOKEN_PRODUKCE;
    process.env.BLOB_READ_WRITE_TOKEN = TOKEN_KULTURNI;
    const nahled = volbySoukromehoUlozisteNaKole();
    const poNahledu = uplatnitPojistkuVolby(nahled) as { storeId?: string; token?: string };
    stejne(
      "náhled termínu zůstane v testovacím úložišti",
      nahled.access === "private" &&
        nahled.token === undefined &&
        nahled.storeId === undefined &&
        poNahledu.storeId === NA_KOLE_TESTOVACI_ULOZISTE &&
        poNahledu.token === undefined &&
        !JSON.stringify(nahled).includes(NA_KOLE_PRODUKCNI_ULOZISTE) &&
        !JSON.stringify(nahled).includes(KULTURNI_ID),
      true,
    );
  } finally {
    for (const [klic, hodnota] of puvodni) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
  }
}

overitUlozeni()
  .then(() => overitVolbyAPrihlaseni())
  .then(() => {
    overitZdroje();
    if (process.exitCode) {
      console.error("\nNastavení upozornění NA KOLE: test selhal.");
    } else {
      console.log("Nastavení upozornění NA KOLE: vše prošlo.");
    }
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
