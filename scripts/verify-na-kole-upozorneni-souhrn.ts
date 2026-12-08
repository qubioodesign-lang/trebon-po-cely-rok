/**
 * Souhrnné upozornění NA KOLE. Paměť, fiktivní zastávky a náhradní doručení.
 * Spuštění: npm run test:na-kole-upozorneni-souhrn
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { okamzikVPraze, okamzikZPrahy } from "@/lib/brana/cas";
import { NA_KOLE_DNY, type NaKoleMisto, type NaKoleStavDne, type NaKoleTyden } from "@/lib/na-kole/model";
import { jeNaKoleProdukcniBeh } from "@/lib/na-kole/pojistka-blob";
import { ulozitTermin, type CteniUpozorneni, type UpozorneniIo } from "@/lib/na-kole/upozorneni/smycka";
import {
  CHYBA_VAPID_PRED_ODESLANIM,
  jeJisteNeodeslanoPredPokusem,
  klasifikovatVysledekKulturnihoOdeslani,
  slotSouhrnu,
  textSouhrnu,
  TITULEK_SOUHRNU,
  vyhodnotitSouhrn,
  type PodkladySouhrnu,
  type ZpravaSouhrnu,
} from "@/lib/na-kole/upozorneni/souhrn";
import type { UpozorneniDokument } from "@/lib/na-kole/upozorneni/typy";
import { dokumentTerminu, validovatUpozorneni } from "@/lib/na-kole/upozorneni/validace";

const ZAVRENO: NaKoleStavDne = { stav: "zavreno" };
const BREZEN = dokumentTerminu(3, 1);
const PONDĚLI_ZIMA = okamzikZPrahy(2026, 1, 5, 9, 0);
const CTVRTEK_ZIMA = okamzikZPrahy(2026, 1, 8, 9, 0);
const PONDĚLI_LETO = okamzikZPrahy(2026, 7, 6, 9, 0);
const PONDĚLI_DUBEN = okamzikZPrahy(2026, 4, 6, 9, 0);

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
    kontrola: { posledniOvereni: null, nejblizsiKontrola: "2025-06-01", pravidelnost: "individualni" },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden(ZAVRENO) },
    sezony: [],
    vyjimky: [],
    ...cast,
  };
}

function podklady(mista: NaKoleMisto[], telefon: boolean, overeni: string | null = null): PodkladySouhrnu {
  return {
    ok: true,
    mista,
    spoluprace: telefon
      ? mista.map((zastavka) => ({
          mistoId: zastavka.id,
          generace: "g",
          telefon: "555",
          overeniKontaktu: overeni,
          odkazy: [],
        }))
      : [],
  };
}

function pamet(pocatek: CteniUpozorneni): UpozorneniIo & { stav: () => CteniUpozorneni; zapisu: () => number } {
  let aktualni = pocatek;
  let pocet = 0;
  return {
    stav: () => aktualni,
    zapisu: () => pocet,
    nacist: async () => aktualni,
    ulozit: async (dokument, etag) => {
      if (aktualni.stav === "platny" && aktualni.etag !== etag) throw new Error("precondition failed");
      if (aktualni.stav === "neexistuje" && etag !== null) throw new Error("precondition failed");
      if (aktualni.stav !== "neexistuje" && etag === null) throw new Error("already exists");
      pocet += 1;
      const dalsi = `e-${pocet}`;
      aktualni = { stav: "platny", dokument, etag: dalsi };
      return { etag: dalsi };
    },
  };
}

function brezenUlozeny(): CteniUpozorneni {
  return { stav: "platny", dokument: BREZEN, etag: "e0" };
}

function dokumentUlozeny(store: { stav: () => CteniUpozorneni }): UpozorneniDokument | null {
  const cteni = store.stav();
  return cteni.stav === "platny" ? cteni.dokument : null;
}

function doruceni() {
  const zpravy: ZpravaSouhrnu[] = [];
  return {
    zpravy,
    async posli(zprava: ZpravaSouhrnu) {
      zpravy.push(zprava);
      return true;
    },
  };
}

function overit(nazev: string, skutecnost: unknown, ocekavano?: unknown) {
  const ok = ocekavano === undefined ? skutecnost === true : JSON.stringify(skutecnost) === JSON.stringify(ocekavano);
  if (!ok) {
    console.error(`  chyba  ${nazev}`);
    console.error(`    skutečnost: ${JSON.stringify(skutecnost)}`);
    if (ocekavano !== undefined) console.error(`    očekáváno:  ${JSON.stringify(ocekavano)}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

function textSlozky(adresar: string): string {
  const soubory: string[] = [];
  const projit = (slozka: string) => {
    for (const nazev of readdirSync(slozka)) {
      const cesta = join(slozka, nazev);
      if (statSync(cesta).isDirectory()) projit(cesta);
      else soubory.push(readFileSync(cesta, "utf8"));
    }
  };
  projit(adresar);
  return soubory.join("\n");
}

async function overitSouhrn() {
  overit("pondělí 9:00 v zimě je pražská osmá UTC", PONDĚLI_ZIMA.getUTCHours() === 8 && slotSouhrnu(PONDĚLI_ZIMA) === "2026-01-05");
  overit("čtvrtek 9:00 v zimě je termín", slotSouhrnu(CTVRTEK_ZIMA) === "2026-01-08" && CTVRTEK_ZIMA.getUTCHours() === 8);
  overit("pondělí 9:00 v létě je pražská sedmá UTC", PONDĚLI_LETO.getUTCHours() === 7 && slotSouhrnu(PONDĚLI_LETO) === "2026-07-06");
  overit(
    "čtvrtek 9:00 v létě je termín",
    slotSouhrnu(okamzikZPrahy(2026, 7, 9, 9, 0)) === "2026-07-09" && okamzikZPrahy(2026, 7, 9, 9, 0).getUTCHours() === 7,
  );
  overit("8:59 a 10:00 termín nejsou", slotSouhrnu(okamzikZPrahy(2026, 1, 5, 8, 59)) === null && slotSouhrnu(okamzikZPrahy(2026, 7, 6, 10, 0)) === null);
  overit("úterý a neděle v 9:00 termín nejsou", slotSouhrnu(okamzikZPrahy(2026, 1, 6, 9, 0)) === null && slotSouhrnu(okamzikZPrahy(2026, 1, 4, 9, 0)) === null);
  overit("zimní pondělí má den 1 a hodinu 9", okamzikVPraze(PONDĚLI_ZIMA).denVTydnu === 1 && okamzikVPraze(PONDĚLI_ZIMA).hodina === 9);
  overit("letní pondělí má den 1 a hodinu 9", okamzikVPraze(PONDĚLI_LETO).denVTydnu === 1 && okamzikVPraze(PONDĚLI_LETO).hodina === 9);

  overit("nula nemá text", textSouhrnu(0) === null);
  overit("jedna zastávka", textSouhrnu(1), { title: TITULEK_SOUHRNU, body: "Pozornost vyžaduje 1 zastávka." });
  overit("dvě zastávky", textSouhrnu(2)?.body, "Pozornost vyžadují 2 zastávky.");
  overit("čtyři zastávky", textSouhrnu(4)?.body, "Pozornost vyžadují 4 zastávky.");
  overit("pět zastávek", textSouhrnu(5)?.body, "Pozornost vyžaduje 5 zastávek.");
  overit("dvacet dva zastávek", textSouhrnu(22)?.body, "Pozornost vyžaduje 22 zastávek.");

  const prazdne = pamet(brezenUlozeny());
  const bezZastavek = doruceni();
  const nula = await vyhodnotitSouhrn(prazdne, podklady([], false), PONDĚLI_ZIMA, bezZastavek.posli);
  overit("nula nic neodešle", nula.stav === "bezPozornosti" && bezZastavek.zpravy.length === 0 && prazdne.zapisu() === 0);
  overit("nula ponechá 1. březen", dokumentUlozeny(prazdne)?.terminKontaktu, { mesic: 3, den: 1 });

  const chybi = pamet({ stav: "neexistuje" });
  const nulaBezDokumentu = await vyhodnotitSouhrn(chybi, podklady([], false), PONDĚLI_ZIMA, async () => true);
  overit("chybějící dokument se při nule nezaloží", nulaBezDokumentu.stav === "bezPozornosti" && chybi.zapisu() === 0 && chybi.stav().stav === "neexistuje");

  const jedna = pamet(brezenUlozeny());
  const doručeníJedne = doruceni();
  const odeslana = await vyhodnotitSouhrn(jedna, podklady([misto("a")], false), PONDĚLI_ZIMA, doručeníJedne.posli);
  overit("jedna zastávka se odešle", odeslana.stav === "odeslano" && doručeníJedne.zpravy[0], {
    title: TITULEK_SOUHRNU,
    body: "Pozornost vyžaduje 1 zastávka.",
  });
  overit("odeslání ponechá 1. březen", dokumentUlozeny(jedna)?.terminKontaktu, { mesic: 3, den: 1 });
  overit("slot je odeslaný", dokumentUlozeny(jedna)?.posledniSouhrn, { slot: "2026-01-05", stav: "odeslano" });

  const skryta = pamet(brezenUlozeny());
  const doručeníSkryte = doruceni();
  await vyhodnotitSouhrn(skryta, podklady([misto("s", { verejne: false })], false), PONDĚLI_ZIMA, doručeníSkryte.posli);
  overit("skrytá zastávka se počítá", doručeníSkryte.zpravy[0]?.body, "Pozornost vyžaduje 1 zastávka.");

  const viceDuvodu = misto("d", {
    bezny: { platnost: { typ: "omezena", od: "2026-01-01", do: "2026-03-31" }, tyden: tyden(ZAVRENO) },
  });
  const slozena = pamet(brezenUlozeny());
  const doručeníSlozene = doruceni();
  await vyhodnotitSouhrn(slozena, podklady([viceDuvodu], true), PONDĚLI_DUBEN, doručeníSlozene.posli);
  overit("více důvodů je pořád jedna zastávka", doručeníSlozene.zpravy[0]?.body, "Pozornost vyžaduje 1 zastávka.");

  const pet = pamet(brezenUlozeny());
  const doručeníPeti = doruceni();
  const zastavky = ["a", "b", "c", "d", "e"].map((id) => misto(id));
  await vyhodnotitSouhrn(pet, podklady(zastavky, false), PONDĚLI_ZIMA, doručeníPeti.posli);
  overit("pět zastávek má souhrnný text", doručeníPeti.zpravy[0]?.body, "Pozornost vyžaduje 5 zastávek.");

  const mimo = pamet(brezenUlozeny());
  const doručeníMimo = doruceni();
  const utery = await vyhodnotitSouhrn(mimo, podklady([misto("a")], false), okamzikZPrahy(2026, 1, 6, 9, 0), doručeníMimo.posli);
  overit("mimo termín se nezapisuje", utery.stav === "mimoTermin" && doručeníMimo.zpravy.length === 0 && mimo.zapisu() === 0);

  const opakovani = doruceni();
  const znovu = await vyhodnotitSouhrn(jedna, podklady([misto("a")], false), PONDĚLI_ZIMA, opakovani.posli);
  overit("opakované spuštění neodešle znovu", znovu.stav === "jizObsadeno" && opakovani.zpravy.length === 0);

  const starsi = pamet({
    stav: "platny",
    dokument: { ...BREZEN, posledniSouhrn: { slot: "2026-01-05", stav: "rezervovano" } },
    etag: "e-starsi",
  });
  const doručeníDalsiho = doruceni();
  const dalsi = await vyhodnotitSouhrn(starsi, podklady([misto("a")], false), CTVRTEK_ZIMA, doručeníDalsiho.posli);
  overit("starší rezervace neblokuje další termín", dalsi.stav === "odeslano" && doručeníDalsiho.zpravy.length === 1);
  overit("další termín má vlastní slot", dokumentUlozeny(starsi)?.posledniSouhrn, { slot: "2026-01-08", stav: "odeslano" });
  overit("další termín ponechá 1. březen", dokumentUlozeny(starsi)?.terminKontaktu, { mesic: 3, den: 1 });

  const selhani = pamet(brezenUlozeny());
  const prvniDoruceni = doruceni();
  prvniDoruceni.posli = async () => false;
  const nedonesene = await vyhodnotitSouhrn(selhani, podklady([misto("a")], false), PONDĚLI_ZIMA, prvniDoruceni.posli);
  overit("chyba doručení rezervaci smaže", nedonesene.stav === "doruceniSelhalo" && dokumentUlozeny(selhani)?.posledniSouhrn === undefined);
  overit("chyba doručení ponechá 1. březen", dokumentUlozeny(selhani)?.terminKontaktu, { mesic: 3, den: 1 });
  const druhe = doruceni();
  const oprava = await vyhodnotitSouhrn(selhani, podklady([misto("a")], false), PONDĚLI_ZIMA, druhe.posli);
  overit("po chybě doručení stejný slot odešle znovu", oprava.stav === "odeslano" && druhe.zpravy.length === 1);

  const vaznout = pamet(brezenUlozeny());
  const puvodniUlozit = vaznout.ulozit.bind(vaznout);
  let zapisuPredSelhanim = 0;
  vaznout.ulozit = async (dokument, etag) => {
    zapisuPredSelhanim += 1;
    if (zapisuPredSelhanim > 1) throw new Error("výpadek zápisu");
    return puvodniUlozit(dokument, etag);
  };
  let volaniPoZapisu = 0;
  const poZapisu = await vyhodnotitSouhrn(vaznout, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniPoZapisu += 1;
    return true;
  });
  overit("chyba zápisu po doručení neodešle znovu v tom běhu", poZapisu.stav === "zapisPoDoruceniSelhal" && volaniPoZapisu === 1);
  overit("rezervace po neúspěšném potvrzení zůstane", dokumentUlozeny(vaznout)?.posledniSouhrn?.stav, "rezervovano");
  let volaniDalsi = 0;
  const blok = await vyhodnotitSouhrn(vaznout, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniDalsi += 1;
    return true;
  });
  overit("další běh rezervovaný slot znovu neodešle", blok.stav === "jizObsadeno" && volaniDalsi === 0);

  const mazani = pamet(brezenUlozeny());
  const puvodniMazani = mazani.ulozit.bind(mazani);
  let poradiMazani = 0;
  mazani.ulozit = async (dokument, etag) => {
    poradiMazani += 1;
    if (poradiMazani > 1) throw new Error("výpadek zápisu");
    return puvodniMazani(dokument, etag);
  };
  const zaseknute = await vyhodnotitSouhrn(mazani, podklady([misto("a")], false), PONDĚLI_LETO, async () => false);
  overit("nepodařené smazání rezervace slot podrží", zaseknute.stav === "doruceniSelhalo" && dokumentUlozeny(mazani)?.posledniSouhrn?.stav === "rezervovano");
  let uvolneni = 0;
  const drzeny = await vyhodnotitSouhrn(mazani, podklady([misto("a")], false), PONDĚLI_LETO, async () => {
    uvolneni += 1;
    return true;
  });
  overit("podržená rezervace se v tom slotu neopakuje", drzeny.stav === "jizObsadeno" && uvolneni === 0);

  const nejisty = pamet(brezenUlozeny());
  let volaniNejiste = 0;
  const poNejistem = await vyhodnotitSouhrn(nejisty, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniNejiste += 1;
    return "nejiste";
  });
  const opakovaniNejiste = await vyhodnotitSouhrn(nejisty, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniNejiste += 1;
    return true;
  });
  overit(
    "nejistý výsledek rezervaci zachová a stejný slot znovu neodešle",
    poNejistem.stav === "doruceniNejiste" &&
      dokumentUlozeny(nejisty)?.posledniSouhrn?.stav === "rezervovano" &&
      opakovaniNejiste.stav === "jizObsadeno" &&
      volaniNejiste === 1,
  );

  const vyjimka = pamet(brezenUlozeny());
  let volaniVyjimky = 0;
  const poVyjimce = await vyhodnotitSouhrn(vyjimka, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniVyjimky += 1;
    throw new Error("pokus o doručení skončil výjimkou");
  });
  const opakovaniVyjimky = await vyhodnotitSouhrn(vyjimka, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    volaniVyjimky += 1;
    return true;
  });
  overit(
    "výjimka po pokusu rezervaci zachová a stejný slot znovu neodešle",
    poVyjimce.stav === "doruceniNejiste" &&
      dokumentUlozeny(vyjimka)?.posledniSouhrn?.stav === "rezervovano" &&
      opakovaniVyjimky.stav === "jizObsadeno" &&
      volaniVyjimky === 1,
  );

  overit("chybějící odběr je jisté neodeslání", jeJisteNeodeslanoPredPokusem({ nacteno: true, aktivni: true, platnaSubscription: false }));
  overit("vypnutý odběr je jisté neodeslání", jeJisteNeodeslanoPredPokusem({ nacteno: true, aktivni: false, platnaSubscription: true }));
  overit("nenačtený odběr je jisté neodeslání", jeJisteNeodeslanoPredPokusem({ nacteno: false, aktivni: true, platnaSubscription: true }));
  overit(
    "platný aktivní odběr se smí předat odesílači",
    jeJisteNeodeslanoPredPokusem({ nacteno: true, aktivni: true, platnaSubscription: true }) === false,
  );
  overit("úspěch odesílače je doručení", klasifikovatVysledekKulturnihoOdeslani({ uspech: true }) === true);
  overit(
    "chybějící klíč před pokusem je jisté neodeslání",
    klasifikovatVysledekKulturnihoOdeslani({ uspech: false, chyba: CHYBA_VAPID_PRED_ODESLANIM }) === false,
  );
  overit(
    "odmítnutá subscription je jisté neodeslání",
    klasifikovatVysledekKulturnihoOdeslani({ uspech: false, chyba: "Subscription už není platná.", statusCode: 404 }) === false &&
      klasifikovatVysledekKulturnihoOdeslani({ uspech: false, chyba: "Subscription už není platná.", statusCode: 410 }) === false,
  );
  overit(
    "nerozlišený neúspěch odesílače je nejistý",
    klasifikovatVysledekKulturnihoOdeslani({ uspech: false, chyba: "Upozornění se nepodařilo odeslat." }) === "nejiste" &&
      klasifikovatVysledekKulturnihoOdeslani({ uspech: false, chyba: "Upozornění se nepodařilo odeslat.", statusCode: 500 }) === "nejiste",
  );

  const poskozeny = pamet({ stav: "neplatny", etag: "e-poskozeny" });
  let poskozeni = 0;
  const neposlany = await vyhodnotitSouhrn(poskozeny, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    poskozeni += 1;
    return true;
  });
  overit("poškozený dokument se neodešle ani nepřepíše", neposlany.stav === "bezPodkladu" && poskozeni === 0 && poskozeny.zapisu() === 0);

  const vypadek = pamet(brezenUlozeny());
  vypadek.nacist = async () => {
    throw new Error("výpadek čtení");
  };
  let cteniSelhalo = 0;
  const bezCteni = await vyhodnotitSouhrn(vypadek, podklady([misto("a")], false), PONDĚLI_ZIMA, async () => {
    cteniSelhalo += 1;
    return true;
  });
  overit("chyba čtení nic neodešle", bezCteni.stav === "bezPodkladu" && cteniSelhalo === 0 && vypadek.zapisu() === 0);

  const bezKontaktu = misto("k", {
    kontrola: { posledniOvereni: null, nejblizsiKontrola: "2099-06-01", pravidelnost: "individualni" },
  });
  const predTerminem = pamet({
    stav: "platny",
    dokument: dokumentTerminu(4, 15),
    etag: "e-duben",
  });
  let pred = 0;
  const jesteNe = await vyhodnotitSouhrn(predTerminem, podklady([bezKontaktu], true), PONDĚLI_DUBEN, async () => {
    pred += 1;
    return true;
  });
  overit("pozdější roční termín Kontakt ještě nepočítá", jesteNe.stav === "bezPozornosti" && pred === 0 && predTerminem.zapisu() === 0);
  const poTerminu = pamet(brezenUlozeny());
  const doručeníKontaktu = doruceni();
  await vyhodnotitSouhrn(poTerminu, podklady([bezKontaktu], true), PONDĚLI_DUBEN, doručeníKontaktu.posli);
  overit("1. březen už Kontakt v dubnu počítá", doručeníKontaktu.zpravy[0]?.body, "Pozornost vyžaduje 1 zastávka.");
  overit("výpočet Kontaktu roční termín nepřepíše", dokumentUlozeny(poTerminu)?.terminKontaktu, { mesic: 3, den: 1 });

  const overeny = pamet(brezenUlozeny());
  let overeno = 0;
  const bezOvereneho = await vyhodnotitSouhrn(
    overeny,
    podklady([bezKontaktu], true, "2026-02-02"),
    PONDĚLI_DUBEN,
    async () => {
      overeno += 1;
      return true;
    },
  );
  overit("ověřený kontakt se nepočítá", bezOvereneho.stav === "bezPozornosti" && overeno === 0 && overeny.zapisu() === 0);

  const sEvidenci = pamet({
    stav: "platny",
    dokument: { ...BREZEN, posledniSouhrn: { slot: "2026-01-05", stav: "odeslano" } },
    etag: "e-evidence",
  });
  const zmena = await ulozitTermin(sEvidenci, 4, 15, "e-evidence");
  overit("změna termínu ponechá evidenci", zmena.stav === "ulozeno" && dokumentUlozeny(sEvidenci), {
    verze: 1,
    terminKontaktu: { mesic: 4, den: 15 },
    posledniSouhrn: { slot: "2026-01-05", stav: "odeslano" },
  });

  const soubeh = pamet(brezenUlozeny());
  let prvniZapis = true;
  const cekatele: Array<() => void> = [];
  const puvodniSoubeh = soubeh.ulozit.bind(soubeh);
  soubeh.ulozit = async (dokument, etag) => {
    if (prvniZapis) {
      if (cekatele.length === 0) {
        await new Promise<void>((resolve) => cekatele.push(resolve));
      } else {
        prvniZapis = false;
        cekatele.forEach((uvolnit) => uvolnit());
      }
    }
    return puvodniSoubeh(dokument, etag);
  };
  const doručeníSoubehu = doruceni();
  const [terminSoubehu, souhrnSoubehu] = await Promise.all([
    ulozitTermin(soubeh, 4, 15, "e0"),
    vyhodnotitSouhrn(soubeh, podklady([misto("a")], false), PONDĚLI_DUBEN, doručeníSoubehu.posli),
  ]);
  const poSoubehu = dokumentUlozeny(soubeh);
  overit("souběh termínu a evidence obojí uloží", terminSoubehu.stav === "ulozeno" && souhrnSoubehu.stav === "odeslano" && poSoubehu?.terminKontaktu, {
    mesic: 4,
    den: 15,
  });
  overit("souběh odešle jen jednou", doručeníSoubehu.zpravy.length === 1 && poSoubehu?.posledniSouhrn, {
    slot: "2026-04-06",
    stav: "odeslano",
  });

  const stary = validovatUpozorneni({ verze: 1, terminKontaktu: { mesic: 3, den: 1 } });
  overit("dokument bez evidence zůstává platný", stary.ok === true && stary.ok && stary.dokument.posledniSouhrn === undefined);
  const sNovou = validovatUpozorneni({
    verze: 1,
    terminKontaktu: { mesic: 3, den: 1 },
    posledniSouhrn: { slot: "2026-01-05", stav: "odeslano" },
  });
  overit("dokument s evidencí je platný", sNovou.ok === true);
  overit("cizí údaj a špatný stav evidence jsou neplatné", validovatUpozorneni({ verze: 1, terminKontaktu: { mesic: 3, den: 1 }, navic: true }).ok === false && validovatUpozorneni({ verze: 1, terminKontaktu: { mesic: 3, den: 1 }, posledniSouhrn: { slot: "2026-01-05", stav: "hotovo" } }).ok === false);

  const koren = join(fileURLToPath(new URL(".", import.meta.url)), "..");
  const souhrn = readFileSync(join(koren, "src/lib/na-kole/upozorneni/souhrn.ts"), "utf8");
  const slozka = textSlozky(join(koren, "src/lib/na-kole/upozorneni"));
  const vercel = readFileSync(join(koren, "vercel.json"), "utf8");
  const odesilac = readFileSync(join(koren, "src/lib/brana/admin/odeslat-brana-web-push.ts"), "utf8");
  const cestaPlanu = readFileSync(join(koren, "src/app/api/na-kole/pozornost/souhrn/route.ts"), "utf8");
  const plan = JSON.parse(vercel) as { crons: { path: string; schedule: string }[] };
  const kulturni = plan.crons.filter((radek) => radek.path.startsWith("/api/brana/"));
  const souhrnove = plan.crons.filter((radek) => radek.path === "/api/na-kole/pozornost/souhrn");
  const get = cestaPlanu.slice(cestaPlanu.indexOf("export async function GET"));
  const bran = get.indexOf("if (!jeNaKoleProdukcniBeh())");
  const doruceniPlanu = cestaPlanu.slice(
    cestaPlanu.indexOf("async function dorucitSouhrn"),
    cestaPlanu.indexOf("export async function GET"),
  );
  overit(
    "souhrn nevolá push, cron ani kulturní odeslání",
    !slozka.includes("web-push") && !slozka.includes("odeslatBranaWebPush") && !souhrn.includes("cron"),
  );
  overit(
    "chráněná cesta je jediný volající a kulturní knihovna souhrn nezná",
    textSlozky(join(koren, "src/app/api")).includes("vyhodnotitSouhrn") &&
      cestaPlanu.includes("vyhodnotitSouhrn") &&
      !textSlozky(join(koren, "src/lib/brana")).includes("vyhodnotitSouhrn") &&
      !cestaPlanu.includes("casovy-plan"),
  );
  overit(
    "kulturní crony zůstaly a souhrn má jen pondělí a čtvrtek v 7:00 a 8:00 UTC",
    plan.crons.length === 24 &&
      kulturni.length === 22 &&
      kulturni.filter((radek) => radek.path === "/api/brana/casovy-plan").map((radek) => radek.schedule).join(",") === "0 7 * * *,0 8 * * *" &&
      kulturni.filter((radek) => radek.path === "/api/brana/atmosfera/casovy-plan").length === 20 &&
      souhrnove.map((radek) => radek.schedule).join(",") === "0 7 * * 1,4,0 8 * * 1,4",
  );
  overit(
    "Preview skončí před úložištěm a společným odběrem",
    bran >= 0 &&
      bran < get.indexOf("nacistPodkladySouhrnu") &&
      bran < get.indexOf("vytvoritBlobUpozorneniProSpravu") &&
      bran < get.indexOf("vyhodnotitSouhrn") &&
      get.includes("status: 404") &&
      !cestaPlanu.includes("nacistUpozorneniNastaveni("),
  );
  overit(
    "chybějící odběr se k odesílači nedostane a nerozlišený výsledek zůstane nejistý",
    doruceniPlanu.indexOf("jeJisteNeodeslanoPredPokusem") < doruceniPlanu.indexOf("odeslatBranaWebPush") &&
      doruceniPlanu.indexOf("return false") < doruceniPlanu.indexOf("odeslatBranaWebPush") &&
      doruceniPlanu.includes('return "nejiste"') &&
      odesilac.includes(CHYBA_VAPID_PRED_ODESLANIM) &&
      odesilac.includes("statusCode === 404") &&
      odesilac.includes("statusCode === 410"),
  );
  const puvodniEnv = process.env.VERCEL_ENV;
  const puvodniVetev = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_ENV = "preview";
  process.env.VERCEL_GIT_COMMIT_REF = "na-kole-etapa-1";
  const nahledNeniProdukce = jeNaKoleProdukcniBeh() === false;
  process.env.VERCEL_ENV = "production";
  const produkceJeProdukce = jeNaKoleProdukcniBeh() === true;
  if (puvodniEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = puvodniEnv;
  if (puvodniVetev === undefined) delete process.env.VERCEL_GIT_COMMIT_REF;
  else process.env.VERCEL_GIT_COMMIT_REF = puvodniVetev;
  overit("chráněný náhled neotevře produkční běh a produkce ano", nahledNeniProdukce && produkceJeProdukce);
}

overitSouhrn()
  .then(() => {
    if (process.exitCode) console.error("\nSouhrn upozornění NA KOLE: test selhal.");
    else console.log("Souhrn upozornění NA KOLE: vše prošlo.");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
