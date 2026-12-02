/**
 * Ověření administrace míst NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-admin
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { jenProSpravce } from "../src/lib/na-kole/admin/pristup";
import {
  NA_KOLE_VYCHOZI_NAROCNOST,
  filtrovatMista,
  idZNazvu,
  jeChybaNacteni,
  jePrazdnyDokument,
  maSeZachovatFormular,
  odkazZdrojeKOtevreni,
  otevritCast,
  prazdnyNavrhMista,
  prepnoutCast,
  seraditMistaAbecedne,
  navrhZMista,
  sestavitNoveMisto,
  sestavitUpravuMista,
  type NavrhMistaFormulare,
} from "../src/lib/na-kole/admin/mista";
import {
  NA_KOLE_DNU_VIKEND,
  NA_KOLE_DNU_VSEDNI,
  aplikovatNaDny,
  aplikovatPripravenyDen,
  prazdnyDen,
  tydenFormulareNezjisteno,
  zapisCasu,
  zmenitDen,
  type DenFormulare,
} from "../src/lib/na-kole/admin/provoz";
import { NA_KOLE_DNY, validovatNaKoleDokument, type NaKoleMisto } from "../src/lib/na-kole/model";
import {
  prikazOdebratMisto,
  prikazZalozitMisto,
  prikazNahraditMisto,
  rozhodnoutNaKolePrikaz,
} from "../src/lib/na-kole/uloziste/prikazy";
import type { NaKoleDokument } from "../src/lib/na-kole/model";

const root = fileURLToPath(new URL("..", import.meta.url));
let selhani = 0;

function overit(nazev: string, podminka: boolean): void {
  if (podminka) {
    console.log(`  ok  ${nazev}`);
    return;
  }
  selhani += 1;
  console.error(`  chyba  ${nazev}`);
}

function navrh(zmena: Partial<NavrhMistaFormulare> = {}): NavrhMistaFormulare {
  return { ...prazdnyNavrhMista(), nazev: "Hájenka", mistopis: "u rybníka", ...zmena };
}

function denOtevreno(od: string, konec: string, dalsi?: { od: string; do: string }): DenFormulare {
  return {
    stav: "otevreno",
    od: "",
    intervaly: dalsi ? [{ od, do: konec }, dalsi] : [{ od, do: konec }],
  };
}

function zapsat(zaklad: NaKoleDokument | null, prikaz: ReturnType<typeof prikazZalozitMisto>): NaKoleDokument | "zastaveno" {
  const rozhodnuti = rozhodnoutNaKolePrikaz(zaklad, prikaz);
  if (rozhodnuti.typ === "zapsat" || rozhodnuti.typ === "hotovo") return rozhodnuti.dokument;
  return "zastaveno";
}

function soubory(slozka: string): string[] {
  const nalezene: string[] = [];
  for (const polozka of readdirSync(slozka, { withFileTypes: true })) {
    const cesta = join(slozka, polozka.name);
    if (polozka.isDirectory()) nalezene.push(...soubory(cesta));
    else nalezene.push(cesta);
  }
  return nalezene;
}

const prazdne = { stav: "platny" as const, dokument: { mista: [] } };
overit("prázdný dokument je prázdný seznam", jePrazdnyDokument(prazdne));
overit(
  "chyba načtení není prázdný seznam",
  !jePrazdnyDokument({ stav: "nedostupne" }) &&
    !jePrazdnyDokument({ stav: "neplatny" }) &&
    !jePrazdnyDokument({ stav: "neexistuje" }) &&
    jeChybaNacteni({ stav: "nedostupne" }),
);

const nove = sestavitNoveMisto(navrh());
overit("založení vytvoří místo", nove.ok);
if (nove.ok) {
  overit("název dává identifikátor", nove.misto.id === "hajenka" && idZNazvu("Hájenka") === "hajenka");
  overit("nové místo je veřejné a mimo Výběr", nove.misto.verejne && nove.misto.vyber.zarazeno === false);
  overit(
    "výchozí náročnost je 2",
    nove.misto.kategorieNarocnosti === NA_KOLE_VYCHOZI_NAROCNOST && NA_KOLE_VYCHOZI_NAROCNOST === 2,
  );
  overit(
    "provoz nového místa je nezjištěný",
    NA_KOLE_DNY.every((den) => nove.misto.bezny.tyden[den].stav === "nezjisteno"),
  );
  const prvni = zapsat(null, prikazZalozitMisto(nove.misto));
  const druhe = prvni === "zastaveno" ? "zastaveno" : zapsat(prvni, prikazZalozitMisto(nove.misto));
  overit(
    "opakované založení nevytvoří druhé místo",
    prvni !== "zastaveno" && druhe !== "zastaveno" && druhe.mista.length === 1,
  );
}

const seZdroji = sestavitNoveMisto(
  navrh({
    zdroje: [
      { id: "web", nazev: "Web", odkaz: "https://example.com/web", poznamka: "" },
      { id: "", nazev: "Telefon", odkaz: "", poznamka: "dopoledne" },
      { id: "prazdny", nazev: "", odkaz: "", poznamka: "" },
    ],
  }),
);
overit(
  "více zdrojů a prázdný řádek",
  seZdroji.ok && seZdroji.misto.zdroje.length === 2 && seZdroji.misto.zdroje[1]?.id === "z2",
);
overit(
  "zdroj bez názvu se neuloží",
  !sestavitNoveMisto(navrh({ zdroje: [{ id: "x", nazev: "", odkaz: "https://example.com", poznamka: "" }] })).ok,
);

const zaklad = sestavitNoveMisto(navrh());
let bohate: NaKoleMisto | null = null;
if (zaklad.ok) {
  const kandidat = {
    ...zaklad.misto,
    vyber: { zarazeno: true, poradi: 2 },
    kontrola: {
      posledniOvereni: "2026-05-01",
      nejblizsiKontrola: "2026-05-08",
      pravidelnost: 7,
    },
    bezny: {
      platnost: { typ: "neomezena" as const },
      tyden: {
        ...zaklad.misto.bezny.tyden,
        sobota: { stav: "otevreno" as const, intervaly: [{ od: "10:00", do: "16:00" }] },
      },
    },
    sezony: [
      {
        id: "leto",
        od: "2026-06-01",
        do: "2026-08-31",
        tyden: zaklad.misto.bezny.tyden,
      },
    ],
    vyjimky: [
      {
        id: "svatek",
        od: "2026-12-24",
        do: "2026-12-24",
        udaj: { stav: "zavreno" as const },
      },
    ],
  };
  const platne = validovatNaKoleDokument({ verze: 1, mista: [kandidat] });
  overit("místo s provozem je platné", platne.ok);
  bohate = platne.ok ? platne.dokument.mista[0] ?? null : null;
}

if (bohate) {
  const uprava = sestavitUpravuMista(bohate, {
    ...navrhZMista(bohate),
    nazev: "Nová hájenka",
    verejne: false,
  });
  overit("úprava zachová identifikátor", uprava.ok && uprava.misto.id === bohate.id);
  overit(
    "úprava zachová provoz, Výběr, kontrolu, sezony a výjimky",
    uprava.ok &&
      JSON.stringify(uprava.misto.bezny) === JSON.stringify(bohate.bezny) &&
      JSON.stringify(uprava.misto.vyber) === JSON.stringify(bohate.vyber) &&
      JSON.stringify(uprava.misto.kontrola) === JSON.stringify(bohate.kontrola) &&
      JSON.stringify(uprava.misto.sezony) === JSON.stringify(bohate.sezony) &&
      JSON.stringify(uprava.misto.vyjimky) === JSON.stringify(bohate.vyjimky),
  );
  overit("skrytí místo neodebere", uprava.ok && uprava.misto.verejne === false && uprava.misto.nazev === "Nová hájenka");
  if (uprava.ok) {
    const dokument = zapsat({ verze: 1, mista: [bohate] }, prikazNahraditMisto(bohate.id, bohate, uprava.misto));
    const poSmazani =
      dokument === "zastaveno" ? "zastaveno" : zapsat(dokument, prikazOdebratMisto(bohate.id, bohate));
    overit(
      "odstranění vyžaduje původní místo a při shodě ho odebere",
      dokument !== "zastaveno" && dokument.mista.length === 1 && poSmazani === "zastaveno",
    );
    const spravneSmazani = zapsat(dokument === "zastaveno" ? null : dokument, prikazOdebratMisto(uprava.misto.id, uprava.misto));
    overit(
      "odstranění aktuálního místa vyprázdní seznam",
      spravneSmazani !== "zastaveno" && spravneSmazani.mista.length === 0,
    );
  }
}

const serazena = seraditMistaAbecedne([
  { ...(zaklad.ok ? zaklad.misto : ({} as NaKoleMisto)), id: "b", nazev: "Beta" },
  { ...(zaklad.ok ? zaklad.misto : ({} as NaKoleMisto)), id: "a", nazev: "Alfa" },
]);
overit("abecední řazení", serazena.map((misto) => misto.nazev).join(",") === "Alfa,Beta");
overit(
  "hledání v názvu a místopisu",
  zaklad.ok &&
    filtrovatMista([zaklad.misto], "rybnik").length === 1 &&
    filtrovatMista([zaklad.misto], "neni-tu").length === 0,
);

overit(
  "při chybě se formulář zachová",
  maSeZachovatFormular({ stav: "neplatne" }) &&
    maSeZachovatFormular({ stav: "konflikt" }) &&
    maSeZachovatFormular({ stav: "odmitnuto" }) &&
    !maSeZachovatFormular({ stav: "ulozeno" }) &&
    !sestavitNoveMisto(navrh({ nazev: " " })).ok,
);

const rozepsane = navrh({ nazev: "Hájenka", poznamka: "uvnitř" });
const sbalene = prepnoutCast(new Set(["misto", "zdroje"]), "zdroje");
const obe = otevritCast(otevritCast(new Set<"misto" | "zdroje">(), "misto"), "zdroje");
const chybaMapy = sestavitNoveMisto(navrh({ odkazMapy: "https://example.com" }));
const chybaZdroje = sestavitNoveMisto(
  navrh({
    zdroje: [{ id: "web", nazev: "Web", odkaz: "http://example.com", poznamka: "nechat" }],
  }),
);
overit(
  "sbalení části nemění rozpracované údaje",
  sbalene.has("misto") && !sbalene.has("zdroje") && rozepsane.nazev === "Hájenka" && rozepsane.poznamka === "uvnitř",
);
overit("lze otevřít více částí najednou", obe.has("misto") && obe.has("zdroje"));
overit("chyba mapy patří k místu", !chybaMapy.ok && chybaMapy.cast === "misto");
overit("chyba zdroje patří ke zdrojům", !chybaZdroje.ok && chybaZdroje.cast === "zdroje");

const vsechny = aplikovatPripravenyDen(
  tydenFormulareNezjisteno(),
  NA_KOLE_DNY,
  denOtevreno("11:00", "20:00"),
);
overit(
  "stejná doba pro všechny dny",
  vsechny.ok &&
    NA_KOLE_DNY.every((den) => {
      const stav = vsechny.tyden[den];
      return stav.stav === "otevreno" && stav.intervaly[0]?.od === "11:00" && stav.intervaly[0]?.do === "20:00";
    }),
);
const prazdneZadani = aplikovatPripravenyDen(
  tydenFormulareNezjisteno(),
  NA_KOLE_DNY,
  prazdnyDen("otevreno"),
);
overit(
  "prázdné zadání týden nemění a poradí čas",
  !prazdneZadani.ok && prazdneZadani.hlaska.includes("14:00") && prazdneZadani.hlaska.includes("zadání"),
);
const vsedni = aplikovatPripravenyDen(
  tydenFormulareNezjisteno(),
  NA_KOLE_DNU_VSEDNI,
  denOtevreno("14:00", "20:00"),
);
const sVikendem = vsedni.ok
  ? aplikovatPripravenyDen(vsedni.tyden, NA_KOLE_DNU_VIKEND, denOtevreno("10:00", "22:00"))
  : vsedni;
overit(
  "víkend má jinou dobu než pracovní dny",
  sVikendem.ok &&
    sVikendem.tyden.patek.stav === "otevreno" &&
    sVikendem.tyden.patek.intervaly[0]?.od === "14:00" &&
    sVikendem.tyden.sobota.stav === "otevreno" &&
    sVikendem.tyden.sobota.intervaly[0]?.od === "10:00" &&
    sVikendem.tyden.nedele.intervaly[0]?.do === "22:00",
);
const jenUtery = sVikendem.ok ? zmenitDen(sVikendem.tyden, "utery", prazdnyDen("zavreno")) : null;
overit(
  "změna jediného dne nechá ostatní dny",
  jenUtery !== null &&
    jenUtery.utery.stav === "zavreno" &&
    jenUtery.pondeli.stav === "otevreno" &&
    jenUtery.pondeli.intervaly[0]?.do === "20:00" &&
    jenUtery.sobota.intervaly[0]?.od === "10:00",
);
const zavreneDny = aplikovatNaDny(tydenFormulareNezjisteno(), NA_KOLE_DNY, prazdnyDen("zavreno"));
const nezjisteneDny = aplikovatNaDny(zavreneDny, NA_KOLE_DNY, prazdnyDen());
overit(
  "zavřeno a nezjištěno se liší",
  zavreneDny.utery.stav === "zavreno" && nezjisteneDny.utery.stav === "nezjisteno",
);
const otevrenoOd = aplikovatPripravenyDen(tydenFormulareNezjisteno(), ["nedele"], {
  stav: "od",
  od: "11:00",
  intervaly: [],
});
overit(
  "otevřeno od nemění ostatní dny",
  otevrenoOd.ok &&
    otevrenoOd.tyden.nedele.stav === "od" &&
    otevrenoOd.tyden.nedele.od === "11:00" &&
    otevrenoOd.tyden.sobota.stav === "nezjisteno",
);
const dvaIntervaly = aplikovatPripravenyDen(
  tydenFormulareNezjisteno(),
  ["ctvrtek"],
  denOtevreno("11:00", "14:00", { od: "17:00", do: "22:00" }),
);
overit(
  "dva intervaly v jednom dni",
  dvaIntervaly.ok &&
    dvaIntervaly.tyden.ctvrtek.stav === "otevreno" &&
    dvaIntervaly.tyden.ctvrtek.intervaly.length === 2 &&
    dvaIntervaly.tyden.ctvrtek.intervaly[0]?.od === "11:00" &&
    dvaIntervaly.tyden.ctvrtek.intervaly[1]?.od === "17:00",
);
const presPulnoc = sestavitNoveMisto(
  navrh({ tyden: zmenitDen(tydenFormulareNezjisteno(), "sobota", denOtevreno("18:00", "02:00")) }),
);
overit(
  "čtyři číslice jsou 14:00",
  zapisCasu("1400") === "14:00" && zapisCasu("14:00") === "14:00" && zapisCasu("14.00") === "14:00",
);
overit(
  "tři číslice a zápis s dvojtečkou doplní nulu",
  zapisCasu("900") === "09:00" && zapisCasu("9:00") === "09:00" && zapisCasu("9.00") === "09:00" && zapisCasu("140") === "01:40",
);
overit(
  "neúplný a neplatný čas zůstane rozepsaný",
  zapisCasu("14") === "14" && zapisCasu("1460") === "1460" && zapisCasu("2400") === "2400" && zapisCasu("14:00:00") === "14:00",
);
const cislice = sestavitNoveMisto(
  navrh({ tyden: zmenitDen(tydenFormulareNezjisteno(), "pondeli", denOtevreno("1400", "2000")) }),
);
overit(
  "číslice se při uložení převedou na HH:MM",
  cislice.ok &&
    cislice.misto.bezny.tyden.pondeli.stav === "otevreno" &&
    cislice.misto.bezny.tyden.pondeli.intervaly[0]?.od === "14:00" &&
    cislice.misto.bezny.tyden.pondeli.intervaly[0]?.do === "20:00",
);
const pulnocCislice = sestavitNoveMisto(
  navrh({ tyden: zmenitDen(tydenFormulareNezjisteno(), "sobota", denOtevreno("1800", "0200")) }),
);
overit(
  "číslice přes půlnoc se uloží",
  pulnocCislice.ok &&
    pulnocCislice.misto.bezny.tyden.sobota.stav === "otevreno" &&
    pulnocCislice.misto.bezny.tyden.sobota.intervaly[0]?.od === "18:00" &&
    pulnocCislice.misto.bezny.tyden.sobota.intervaly[0]?.do === "02:00",
);
const neuplnyCas = denOtevreno("14", "2000");
const chybaCislic = sestavitNoveMisto(
  navrh({ tyden: zmenitDen(tydenFormulareNezjisteno(), "pondeli", neuplnyCas) }),
);
overit(
  "neúplný čas má návod a rozepsaný údaj zůstane",
  !chybaCislic.ok &&
    chybaCislic.cast === "provoz" &&
    chybaCislic.hlaska.includes("14:00") &&
    !chybaCislic.hlaska.toLowerCase().includes("null") &&
    neuplnyCas.intervaly[0]?.od === "14",
);
overit(
  "provoz přes půlnoc se uloží",
  presPulnoc.ok &&
    presPulnoc.misto.bezny.tyden.sobota.stav === "otevreno" &&
    presPulnoc.misto.bezny.tyden.sobota.intervaly[0]?.do === "02:00" &&
    presPulnoc.misto.bezny.tyden.nedele.stav === "nezjisteno",
);
const celyTydenPulnoc = sestavitNoveMisto(
  navrh({
    tyden: aplikovatNaDny(tydenFormulareNezjisteno(), NA_KOLE_DNY, denOtevreno("18:00", "02:00")),
  }),
);
overit("celý týden přes půlnoc je platný", celyTydenPulnoc.ok);
const kolizePulnoci = sestavitNoveMisto(
  navrh({
    tyden: {
      ...tydenFormulareNezjisteno(),
      sobota: denOtevreno("18:00", "02:00"),
      nedele: denOtevreno("01:00", "12:00"),
    },
  }),
);
overit(
  "přesah po půlnoci má návod a patří k provozu",
  !kolizePulnoci.ok &&
    kolizePulnoci.cast === "provoz" &&
    kolizePulnoci.hlaska.includes("půlnoci") &&
    kolizePulnoci.hlaska.includes("Zavřeno") &&
    !kolizePulnoci.hlaska.toLowerCase().includes("null"),
);
const prekryv = sestavitNoveMisto(
  navrh({
    tyden: zmenitDen(
      tydenFormulareNezjisteno(),
      "pondeli",
      denOtevreno("11:00", "18:00", { od: "17:00", do: "22:00" }),
    ),
  }),
);
overit(
  "překryv intervalů má návod",
  !prekryv.ok && prekryv.cast === "provoz" && prekryv.hlaska.includes("pondělí") && prekryv.hlaska.includes("překrývají"),
);
const stejnyCas = sestavitNoveMisto(
  navrh({ tyden: zmenitDen(tydenFormulareNezjisteno(), "patek", denOtevreno("10:00", "10:00")) }),
);
overit(
  "stejný čas není celý den",
  !stejnyCas.ok && stejnyCas.cast === "provoz" && stejnyCas.hlaska.includes("Stejný čas"),
);
const bezZacatku = sestavitNoveMisto(
  navrh({
    tyden: zmenitDen(tydenFormulareNezjisteno(), "nedele", { stav: "od", od: "", intervaly: [] }),
  }),
);
overit(
  "chybějící začátek má návod",
  !bezZacatku.ok && bezZacatku.cast === "provoz" && bezZacatku.hlaska.includes("11:00"),
);
const vseZavreno = sestavitNoveMisto(
  navrh({ tyden: aplikovatNaDny(tydenFormulareNezjisteno(), NA_KOLE_DNY, prazdnyDen("zavreno")) }),
);
overit(
  "všechny dny zavřeno se uloží",
  vseZavreno.ok && NA_KOLE_DNY.every((den) => vseZavreno.misto.bezny.tyden[den].stav === "zavreno"),
);
if (presPulnoc.ok) {
  const nactene = sestavitUpravuMista(presPulnoc.misto, navrhZMista(presPulnoc.misto));
  overit(
    "uložený provoz se znovu načte",
    nactene.ok &&
      JSON.stringify(nactene.misto.bezny.tyden) === JSON.stringify(presPulnoc.misto.bezny.tyden),
  );
}
if (bohate) {
  const zmenaDne = sestavitUpravuMista(bohate, {
    ...navrhZMista(bohate),
    tyden: zmenitDen(navrhZMista(bohate).tyden, "utery", prazdnyDen("zavreno")),
  });
  overit(
    "změna dne zachová platnost, sezony, výjimky, kontrolu a Výběr",
    zmenaDne.ok &&
      zmenaDne.misto.bezny.tyden.utery.stav === "zavreno" &&
      JSON.stringify(zmenaDne.misto.bezny.tyden.sobota) === JSON.stringify(bohate.bezny.tyden.sobota) &&
      JSON.stringify(zmenaDne.misto.bezny.platnost) === JSON.stringify(bohate.bezny.platnost) &&
      JSON.stringify(zmenaDne.misto.sezony) === JSON.stringify(bohate.sezony) &&
      JSON.stringify(zmenaDne.misto.vyjimky) === JSON.stringify(bohate.vyjimky) &&
      JSON.stringify(zmenaDne.misto.kontrola) === JSON.stringify(bohate.kontrola) &&
      JSON.stringify(zmenaDne.misto.vyber) === JSON.stringify(bohate.vyber),
  );
}
const rozepsanyProvoz = navrh({
  tyden: zmenitDen(tydenFormulareNezjisteno(), "pondeli", denOtevreno("11:00", "20:00")),
});
const sbalenyProvoz = prepnoutCast(new Set(["provoz"]), "provoz");
overit(
  "sbalení provozu nemění rozpracovaný týden",
  !sbalenyProvoz.has("provoz") && rozepsanyProvoz.tyden.pondeli.intervaly[0]?.od === "11:00",
);
overit(
  "otevře se jen bezpečný https odkaz",
  odkazZdrojeKOtevreni("https://example.com/zdroj") !== null &&
    odkazZdrojeKOtevreni("http://example.com") === null &&
    odkazZdrojeKOtevreni("javascript:alert(1)") === null,
);

async function hlavni(): Promise<void> {
let volano = false;
const odmitnuto = await jenProSpravce(
  async () => false,
  async () => {
    volano = true;
    return "zapis";
  },
);
overit(
  "nepřihlášený přístup nic neuloží",
  typeof odmitnuto !== "string" && odmitnuto.stav === "odmitnuto" && !volano,
);

const admin = soubory(join(root, "src/app/na-kole/admin"));
const textAdmin = admin.map((cesta) => readFileSync(cesta, "utf8")).join("\n");
overit(
  "administrace nečte ukázková data ani úložiště napřímo",
  !textAdmin.includes("ukazkova-data") && !textAdmin.includes("na-kole/uloziste"),
);
const facebook = readFileSync(join(root, "src/app/na-kole/admin/sprava/facebook/page.tsx"), "utf8");
const upozorneni = readFileSync(join(root, "src/app/na-kole/admin/sprava/upozorneni/page.tsx"), "utf8");
const standard = readFileSync(join(root, "src/app/na-kole/admin/na-kole-admin.css"), "utf8");
const obsluha = readFileSync(join(root, "src/components/na-kole/admin/TydenniProvoz.tsx"), "utf8");
const formular = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
overit(
  "Facebook a upozornění nic neodesílají",
  facebook.includes("Facebook") &&
    facebook.includes("pohledu Dnes") &&
    !facebook.includes("ulozitBranaFacebook") &&
    upozorneni.includes("Europe/Prague") &&
    !upozorneni.includes("ulozitBranaPush"),
);
overit(
  "mustr polí a rozestupů",
  standard.includes("height: 36px") &&
    standard.includes("height: 52px") &&
    standard.includes("max-width: 600px") &&
    standard.includes("gap: 4px") &&
    standard.includes("gap: 8px") &&
    standard.includes("gap: 12px") &&
    standard.includes("min-height: 44px") &&
    standard.includes("width: 44px") &&
    standard.includes("font-weight: 600") &&
    standard.includes("font-size: 1rem") &&
    !standard.includes("min-width: 700px"),
);
overit(
  "rychlé zadání je v administraci",
  obsluha.includes("Všechny dny") &&
    obsluha.includes("Po–Pá") &&
    obsluha.includes("So–Ne") &&
    obsluha.includes("Zavřeno všude") &&
    obsluha.includes("Nezjištěno všude") &&
    obsluha.includes("Další interval") &&
    obsluha.includes("Nezjištěno není zavřeno") &&
    obsluha.includes('inputMode="numeric"') &&
    obsluha.includes("PoleCasu") &&
    !obsluha.includes('type="time"'),
);
overit(
  "neúspěšné uložení je červené a posune se k hlášení",
  formular.includes("nk-chyba") &&
    formular.includes("na-kole-chyba") &&
    formular.includes("scrollIntoView") &&
    formular.includes("otevritCast") &&
    standard.includes(".nk-chyba") &&
    standard.includes("#b91c1c") &&
    standard.includes("font-size: 0.875rem") &&
    obsluha.includes("Další interval"),
);

if (selhani > 0) {
  console.error(`Ověření administrace selhalo: ${selhani}`);
  process.exit(1);
}
console.log("Všechna ověření administrace míst prošla.");
}

hlavni().catch((chyba: unknown) => {
  console.error(chyba);
  process.exit(1);
});
