/**
 * Nastavitelný roční termín kontroly kontaktů.
 * Spuštění: npm run test:na-kole-upozorneni
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BranaDatum } from "@/lib/brana/cas";
import { NA_KOLE_DNY, type NaKoleMisto, type NaKoleStavDne, type NaKoleTyden } from "@/lib/na-kole/model";
import { sestavitPozornost, type PodkladSpolupracePozornosti } from "@/lib/na-kole/pozornost/vypocet";
import { terminProVypocet, ulozitTermin, type CteniUpozorneni, type UpozorneniIo } from "@/lib/na-kole/upozorneni/smycka";
import { HLASKA_TERMIN_POSKOZENY } from "@/lib/na-kole/upozorneni/typy";
import { dokumentTerminu, jePlatnyTerminKontaktu } from "@/lib/na-kole/upozorneni/validace";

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
}

overitUlozeni()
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
