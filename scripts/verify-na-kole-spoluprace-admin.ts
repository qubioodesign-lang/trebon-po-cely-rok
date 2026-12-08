/**
 * Administrace spolupráce NA KOLE na fiktivních datech.
 * Spuštění: npm run test:na-kole-spoluprace-admin
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import QRCode from "qrcode";
import { BlobPreconditionFailedError } from "../src/lib/blob-sit";
import { BRANA_SUBDOMENA_HOST } from "../src/lib/brana/cesty";
import {
  HLASKA_KONTAKT_NEULOZEN,
  PRAZDNE_KONTAKTY,
  SPOLUPRACE_TEXT_VYZVY,
  adresaProvozovatele,
  jePuvodOvereniOdkazu,
  jeTestovaciPuvod,
  kontaktySeRovnaji,
  namapovatSpolupraci,
  normalizovatTelefon,
  odkazNaSms,
  odkazNaTelefon,
  odkazNaWhatsapp,
  pripravitKontakt,
  puvodZHlavicek,
  rozhodnoutZapisKontaktu,
  textVyzvy,
} from "../src/lib/na-kole/admin/spoluprace-formular";
import { qrSpoluprace } from "../src/lib/na-kole/admin/spoluprace-qr";
import { ulozitKontaktPokudJeTreba } from "../src/lib/na-kole/admin/spoluprace-zapis";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  verejnyPohledNaKole,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
} from "../src/lib/na-kole/model";
import { overitIdentifikator } from "../src/lib/na-kole/spoluprace/overeni";
import { nacistSpolupraci, type SpolupraceIo } from "../src/lib/na-kole/spoluprace/smycka";
import type { SpolupraceDokument } from "../src/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "../src/lib/na-kole/spoluprace/validace";
import {
  ulozitKontaktMista,
  vytvoritIdentifikatorMista,
  zneplatnitUlozenyIdentifikator,
  zalozitMistoSNovymZivotem,
} from "../src/lib/na-kole/spoluprace/zivot-mista";
import { jeKonfliktZapisuNaKole, jeNejasnyZapisNaKole } from "../src/lib/na-kole/uloziste/klasifikace";
import { prikazNahraditMisto } from "../src/lib/na-kole/uloziste/prikazy";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "../src/lib/na-kole/uloziste/smycka";

const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};
const CAS = "2026-04-01T08:00:00.000Z";
const TELEFON = "+420777000111";
const POZNAMKA = "Fiktivní\npoznámka";
const DATUM = "2026-07-25";
const G1 = "a".repeat(64);
const G2 = "b".repeat(64);
const T1 = "c".repeat(64);
const T2 = "d".repeat(64);
const PUVOD = "https://trebon-po-cely-rok-git-na-ko-449375-qubioodesign-langs-projects.vercel.app";
const zavreno: NaKoleStavDne = { stav: "zavreno" };

function overit(nazev: string, podminka: boolean): void {
  if (!podminka) throw new Error(nazev);
  console.log(`OK  ${nazev}`);
}

function misto(id: string, nazev: string): NaKoleMisto {
  const tyden = Object.fromEntries(NA_KOLE_DNY.map((den) => [den, zavreno]));
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [
      {
        id,
        nazev,
        mistopis: null,
        odkazMapy: null,
        verejne: true,
        vyber: { zarazeno: false },
        kategorieNarocnosti: 1,
        zdroje: [],
        poznamka: null,
        kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
        bezny: { platnost: { typ: "neomezena" }, tyden },
        sezony: [],
        vyjimky: [],
      },
    ],
  });
  if (!vysledek.ok) throw new Error("místo");
  const polozka = vysledek.dokument.mista[0];
  if (!polozka) throw new Error("místo chybí");
  return polozka;
}

function pametMist() {
  let dokument: NaKoleDokument | null = null;
  let etagCislo = 0;
  let selhat = 0;
  const io: NaKoleUlozisteIo = {
    async nacist() {
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      if (selhat > 0) {
        selhat -= 1;
        throw new Error("sit");
      }
      if (etag === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      const validni = validovatNaKoleDokument(novy);
      if (!validni.ok) throw new Error("místo");
      dokument = validni.dokument;
      etagCislo += 1;
      return { etag: String(etagCislo) };
    },
  };
  return {
    io,
    selhatPristi() {
      selhat = 1;
    },
    dokument: () => dokument,
  };
}

function pametSpoluprace() {
  let dokument: SpolupraceDokument | null = null;
  let etagCislo = 0;
  let zapisu = 0;
  let selhat = 0;
  const io: SpolupraceIo = {
    async nacist() {
      if (!dokument) return { stav: "neexistuje" };
      return { stav: "platny", dokument, etag: String(etagCislo) };
    },
    async ulozit(novy, etag) {
      zapisu += 1;
      if (selhat > 0) {
        selhat -= 1;
        throw new Error("sit");
      }
      if (etag === null) {
        if (dokument) throw new Error("The blob already exists");
      } else if (String(etagCislo) !== etag) {
        throw new BlobPreconditionFailedError();
      }
      const validni = validovatSpolupraci(novy);
      if (!validni.ok) throw new Error("spoluprace");
      dokument = validni.dokument;
      etagCislo += 1;
      return { etag: String(etagCislo) };
    },
  };
  return {
    io,
    zapisu: () => zapisu,
    dokument: () => dokument,
    selhatPristi() {
      selhat = 1;
    },
  };
}

function zaznam(dokument: SpolupraceDokument | null, id: string) {
  return dokument?.zaznamy.find((polozka) => polozka.mistoId === id) ?? null;
}

async function hlavni(): Promise<void> {
  const ceske = normalizovatTelefon("777 000 111");
  const mezinarodni = normalizovatTelefon("+44 20 7946 0958");
  const predvolba = normalizovatTelefon("00420 777 000 111");
  const linka = normalizovatTelefon("0777 000 111");
  const kratke = normalizovatTelefon("123");
  overit(
    "české i mezinárodní číslo se sjednotí a neplatné neprojde",
    ceske.stav === "platny" &&
      ceske.e164 === TELEFON &&
      ceske.whatsapp === "420777000111" &&
      predvolba.stav === "platny" &&
      predvolba.e164 === TELEFON &&
      linka.stav === "platny" &&
      linka.e164 === TELEFON &&
      mezinarodni.stav === "platny" &&
      mezinarodni.e164 === "+442079460958" &&
      mezinarodni.whatsapp === "442079460958" &&
      kratke.stav === "neplatny" &&
      normalizovatTelefon("   ").stav === "prazdny",
  );

  const kontakt = pripravitKontakt({
    telefon: "777000111",
    poznamka: `  ${POZNAMKA}  `,
    overeniKontaktu: "25.7.2026",
  });
  overit(
    "kontakt se připraví a prázdný telefon uložení nezablokuje",
    kontakt.ok &&
      kontakt.hodnoty.telefon === TELEFON &&
      kontakt.hodnoty.poznamka === POZNAMKA &&
      kontakt.hodnoty.overeniKontaktu === DATUM &&
      pripravitKontakt({ telefon: "", poznamka: "", overeniKontaktu: "" }).ok &&
      !pripravitKontakt({ telefon: "abc", poznamka: "", overeniKontaktu: "" }).ok,
  );

  const odkaz = adresaProvozovatele(PUVOD, T1);
  const text = odkaz ? textVyzvy(odkaz) : "";
  const sms = ceske.stav === "platny" && odkaz ? odkazNaSms(ceske.e164, text) : "";
  const whatsapp = ceske.stav === "platny" && odkaz ? odkazNaWhatsapp(ceske.whatsapp, text) : "";
  overit(
    "text SMS a WhatsAppu je předvyplněný a odkaz nemá dotaz analytiky",
    odkaz !== null &&
      text === SPOLUPRACE_TEXT_VYZVY.replace("{odkaz}", odkaz) &&
      text.includes("Dobrý den, prosím o aktuální informaci") &&
      text.includes(odkaz) &&
      text.endsWith("Děkuji.") &&
      sms.startsWith(`sms:${TELEFON}?&body=`) &&
      decodeURIComponent(sms.slice(sms.indexOf("body=") + 5)) === text &&
      whatsapp.startsWith("https://wa.me/420777000111?text=") &&
      decodeURIComponent(whatsapp.slice(whatsapp.indexOf("text=") + 5)) === text &&
      odkazNaTelefon(TELEFON) === `tel:${TELEFON}` &&
      new URL(odkaz).search === "" &&
      !odkaz.includes("zdroj=") &&
      !odkaz.includes("?z=") &&
      puvodZHlavicek("www.trebonpocelyrok.cz", "https") === null &&
      puvodZHlavicek("brana.trebonpocelyrok.cz", "https") === null &&
      puvodZHlavicek("trebonpocelyrok.cz", "https") === null &&
      puvodZHlavicek("www.trebonpocelyrok.cz", "https", true) === "https://www.trebonpocelyrok.cz" &&
      puvodZHlavicek("brana.trebonpocelyrok.cz", "https", true) === `https://${BRANA_SUBDOMENA_HOST}` &&
      puvodZHlavicek("trebonpocelyrok.cz", "https", true) === "https://trebonpocelyrok.cz" &&
      puvodZHlavicek(new URL(PUVOD).host, "https", true) === null &&
      puvodZHlavicek("brana.trebonpocelyrok.cz", "http", true) === null &&
      puvodZHlavicek(new URL(PUVOD).host, "https", false) === PUVOD &&
      adresaProvozovatele(puvodZHlavicek("www.trebonpocelyrok.cz", "https", true) ?? "", T1) ===
        `https://${BRANA_SUBDOMENA_HOST}/na-kole/pro-provozovatele/${T1}` &&
      jeTestovaciPuvod("https://www.trebonpocelyrok.cz") === false &&
      jeTestovaciPuvod(`https://${BRANA_SUBDOMENA_HOST}`) === false &&
      jePuvodOvereniOdkazu("https://www.trebonpocelyrok.cz") &&
      jePuvodOvereniOdkazu(PUVOD) &&
      !jePuvodOvereniOdkazu(`http://${BRANA_SUBDOMENA_HOST}`) &&
      adresaProvozovatele("https://www.trebonpocelyrok.cz", T1) ===
        `https://${BRANA_SUBDOMENA_HOST}/na-kole/pro-provozovatele/${T1}` &&
      adresaProvozovatele("https://trebonpocelyrok.cz", T1) ===
        `https://${BRANA_SUBDOMENA_HOST}/na-kole/pro-provozovatele/${T1}` &&
      adresaProvozovatele(`https://${BRANA_SUBDOMENA_HOST}`, T1) ===
        `https://${BRANA_SUBDOMENA_HOST}/na-kole/pro-provozovatele/${T1}` &&
      adresaProvozovatele(PUVOD, T1) === `${PUVOD}/na-kole/pro-provozovatele/${T1}` &&
      adresaProvozovatele(`http://${BRANA_SUBDOMENA_HOST}`, T1) === null,
  );

  const qr = await qrSpoluprace(odkaz as string);
  const qrZnovu = await qrSpoluprace(odkaz as string);
  const jiny = await qrSpoluprace(adresaProvozovatele(PUVOD, T2) as string);
  const volbyQr = {
    type: "svg" as const,
    margin: 2,
    width: 280,
    errorCorrectionLevel: "M" as const,
    color: { dark: "#2F2F2F", light: "#FAF8F5" },
  };
  const primo = await QRCode.toString(odkaz as string, volbyQr);
  const kanonicka = `https://${BRANA_SUBDOMENA_HOST}/na-kole/pro-provozovatele/${T1}`;
  const qrKanon = await qrSpoluprace(kanonicka);
  const primoKanon = await QRCode.toString(kanonicka, volbyQr);
  overit(
    "opakované QR používá stejný odkaz a nevzniká u externí služby",
    qr === qrZnovu &&
      qr === primo &&
      qr !== jiny &&
      qr?.startsWith("<svg") === true &&
      !qr.includes("chart.googleapis") &&
      !qr.includes("api.qrserver") &&
      !qr.toLowerCase().includes("<script") &&
      qrKanon === primoKanon &&
      qrKanon?.startsWith("<svg") === true &&
      !qrKanon.includes("chart.googleapis") &&
      !qrKanon.includes("api.qrserver") &&
      !qrKanon.toLowerCase().includes("<script") &&
      !qrKanon.toLowerCase().includes("javascript:"),
  );

  const zastavka = misto("fiktivni-hajenka", "Fiktivní hájenka");
  const mista = pametMist();
  const spoluprace = pametSpoluprace();
  const zalozeni = await zalozitMistoSNovymZivotem(mista.io, spoluprace.io, zastavka, {
    generace: () => G1,
    ted: () => CAS,
  });
  const bezTelefonu = await vytvoritIdentifikatorMista(mista.io, spoluprace.io, zastavka.id, {
    generace: () => G2,
    identifikator: () => T1,
    ted: () => CAS,
  });
  const poOdkazu = zaznam(spoluprace.dokument(), zastavka.id);
  overit(
    "odkaz lze vytvořit bez telefonu a identifikátor se znovu načte stejný",
    zalozeni.stav === "ulozeno" &&
      bezTelefonu.stav === "vytvoren" &&
      bezTelefonu.identifikator === T1 &&
      poOdkazu?.telefon === null &&
      poOdkazu.odkazy[0]?.identifikator === T1 &&
      adresaProvozovatele(PUVOD, T1) === adresaProvozovatele(PUVOD, poOdkazu.odkazy[0]?.identifikator ?? ""),
  );

  const ulozeni = await ulozitKontaktPokudJeTreba(
    mista.io,
    spoluprace.io,
    zastavka.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    PRAZDNE_KONTAKTY,
    true,
    () => G2,
  );
  const nacteny = await nacistSpolupraci(spoluprace.io);
  const nactenyKontakt = nacteny.stav === "platny" ? zaznam(nacteny.dokument, zastavka.id) : null;
  const formular = namapovatSpolupraci(
    nacteny.stav === "platny" ? nacteny : { stav: nacteny.stav },
    zastavka.id,
    PUVOD,
  );
  overit(
    "kontakt se uloží a znovu načte",
    ulozeni === "ulozeno" &&
      nactenyKontakt?.telefon === TELEFON &&
      nactenyKontakt.poznamka === POZNAMKA &&
      nactenyKontakt.overeniKontaktu === DATUM &&
      formular.telefon === TELEFON &&
      formular.maPlatnyOdkaz &&
      formular.url === adresaProvozovatele(PUVOD, T1),
  );

  const zapisuPredUpravou = spoluprace.zapisu();
  const uprava = await provestNaKolePrikaz(
    mista.io,
    prikazNahraditMisto(zastavka.id, zastavka, {
      ...zastavka,
      bezny: {
        ...zastavka.bezny,
        tyden: { ...zastavka.bezny.tyden, sobota: { stav: "otevreno", intervaly: [{ od: "10:00", do: "16:00" }] } },
      },
    }),
    klasifikace,
  );
  const bezeZmeny = await ulozitKontaktPokudJeTreba(
    mista.io,
    spoluprace.io,
    zastavka.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    true,
    () => G2,
  );
  overit(
    "úprava provozu kontakt ani odkaz nezmění",
    uprava.stav === "ulozeno" &&
      bezeZmeny === "preskoceno" &&
      spoluprace.zapisu() === zapisuPredUpravou &&
      zaznam(spoluprace.dokument(), zastavka.id)?.telefon === TELEFON &&
      zaznam(spoluprace.dokument(), zastavka.id)?.odkazy[0]?.stav === "platny",
  );

  const verejne = JSON.stringify(verejnyPohledNaKole(mista.dokument() as NaKoleDokument));
  overit(
    "veřejný pohled neobsahuje kontakt ani identifikátor",
    !verejne.includes(TELEFON) && !verejne.includes(T1) && !verejne.includes(POZNAMKA),
  );

  spoluprace.selhatPristi();
  const selhani = await ulozitKontaktPokudJeTreba(
    mista.io,
    spoluprace.io,
    zastavka.id,
    { telefon: "+420777000222", poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    true,
    () => G2,
  );
  overit(
    "selhání kontaktu není úspěch a původní kontakt zůstane",
    selhani === "selhalo" &&
      HLASKA_KONTAKT_NEULOZEN.startsWith("Místo je uložené") &&
      zaznam(spoluprace.dokument(), zastavka.id)?.telefon === TELEFON,
  );

  const zruseni = await zneplatnitUlozenyIdentifikator(spoluprace.io, T1, () => CAS);
  const novy = await vytvoritIdentifikatorMista(mista.io, spoluprace.io, zastavka.id, {
    generace: () => G2,
    identifikator: () => T2,
    ted: () => CAS,
  });
  const poNovem = zaznam(spoluprace.dokument(), zastavka.id);
  const staryZnovu = await ulozitKontaktMista(
    mista.io,
    spoluprace.io,
    zastavka.id,
    { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
    { generace: () => T1 },
  );
  overit(
    "zneplatnění vytvoří až další odkaz s novým identifikátorem",
    zruseni.stav === "ulozeno" &&
      novy.stav === "vytvoren" &&
      novy.identifikator === T2 &&
      T2 !== T1 &&
      poNovem?.odkazy[0]?.stav === "neplatny" &&
      poNovem.odkazy[1]?.identifikator === T2 &&
      poNovem.odkazy[1]?.stav === "platny" &&
      overitIdentifikator(spoluprace.dokument() as SpolupraceDokument, T1, () => true).stav === "neplatny" &&
      overitIdentifikator(spoluprace.dokument() as SpolupraceDokument, T2, () => true).stav === "platny" &&
      staryZnovu.stav === "ulozeno" &&
      kontaktySeRovnaji(
        {
          telefon: poNovem?.telefon ?? null,
          poznamka: poNovem?.poznamka ?? null,
          overeniKontaktu: poNovem?.overeniKontaktu ?? null,
        },
        { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
      ),
  );
  void staryZnovu;

  overit(
    "neúspěšné čtení nepřepíše nezměněný kontakt a změnu chce zapsat",
    rozhodnoutZapisKontaktu({
      pripraveny: { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
      snapshot: { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
      ulozeny: null,
      cteni: "selhalo",
    }) === "preskocit" &&
      rozhodnoutZapisKontaktu({
        pripraveny: { telefon: "+420777000222", poznamka: POZNAMKA, overeniKontaktu: DATUM },
        snapshot: { telefon: TELEFON, poznamka: POZNAMKA, overeniKontaktu: DATUM },
        ulozeny: null,
        cteni: "selhalo",
      }) === "zapsat",
  );

  const koren = join(import.meta.dirname, "..");
  const formularText = readFileSync(join(koren, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
  const akce = readFileSync(join(koren, "src/app/na-kole/admin/sprava/mista/spoluprace-actions.ts"), "utf8");
  const nacteni = readFileSync(join(koren, "src/lib/na-kole/admin/spoluprace-nacteni.ts"), "utf8");
  const sit = readFileSync(join(koren, "src/lib/na-kole/spoluprace/sit.ts"), "utf8");
  const detail = readFileSync(join(koren, "src/app/na-kole/admin/sprava/mista/[id]/page.tsx"), "utf8");
  const poradi = ["Místo", "Provoz", "Zdroje a kontrola", "Veřejné zobrazení", "Spolupráce"];
  const pozice = poradi.map((nazev) => formularText.indexOf(`nazev: "${nazev}"`));
  overit(
    "Spolupráce je pátá sbalená část detailu a chrání rozpracované údaje",
    pozice.every((index, poradiIndex) => index > (pozice[poradiIndex - 1] ?? -1)) &&
      formularText.includes("pocatecniOtevreneCasti(rezim, pocatecniCast)") &&
      formularText.indexOf("const [kontakt, setKontakt]") < formularText.indexOf("CASTI.map") &&
      formularText.includes("HLASKA") === false &&
      formularText.includes("Místo je uložené. Kontakt se nepodařilo uložit.") === false &&
      formularText.includes("ulozitMistoSeSpolupraciAkce") &&
      formularText.includes("Bez platného odkazu") &&
      formularText.includes('className="nk-bod" style={{ backgroundColor: "#3f7d4e" }}') &&
      formularText.includes('className="nk-akce" style={{ paddingTop: 0 }}') &&
      formularText.includes("Dosud nevytvořen") === false &&
      formularText.includes("Vytvořit odkaz") &&
      formularText.includes("Zobrazit QR") &&
      formularText.includes("Kopírovat odkaz") &&
      formularText.includes("Zneplatnit odkaz") &&
      formularText.includes("Opravdu zneplatnit") &&
      formularText.includes("disabled={probiha || !zaklad}") &&
      !formularText.includes(">{odkaz}<") &&
      !formularText.includes("{spoluprace.url}") &&
      !formularText.includes("console."),
  );
  overit(
    "operace spolupráce jdou jen přes přihlášenou správu",
      akce.includes("Odkaz lze vytvořit jen na testovací adrese.") &&
      akce.includes("QR lze zobrazit jen na testovací adrese.") &&
      akce.includes("Odkaz lze kopírovat jen na testovací adrese.") &&
      akce.includes("jeNaKoleProdukcniBeh()") &&
      nacteni.includes("jeNaKoleProdukcniBeh()") &&
      akce.slice(akce.indexOf("export async function vytvoritOdkazSpolupraceAkce")).indexOf("if (!puvod)") <
        akce
          .slice(akce.indexOf("export async function vytvoritOdkazSpolupraceAkce"))
          .indexOf("vytvoritIdentifikatorProSpravu") &&
      !akce.includes(", true)") &&
      !nacteni.includes(", true)") &&
      akce.includes("HLASKA_KONTAKT_NEULOZEN") &&
      akce.includes("ulozitPripravenyKontaktProSpravu") &&
      akce.includes("vytvoritIdentifikatorProSpravu") &&
      akce.includes("zneplatnitIdentifikatorProSpravu") &&
      akce.includes("nacistSpolupraciProSpravu") &&
      !akce.includes("na-kole/uloziste") &&
      !akce.includes("console.") &&
      sit.includes("jenProSpravce") &&
      sit.includes("jeNaKoleTestovaciBeh") &&
      sit.includes("ulozitPripravenyKontaktProSpravu") &&
      detail.slice(detail.indexOf("export default")).indexOf("jeAdminPrihlasen") <
        detail.slice(detail.indexOf("export default")).indexOf("nacistSpolupraciDoFormulare"),
  );

  console.log("Administrace spolupráce NA KOLE: vše prošlo.");
}

hlavni().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
