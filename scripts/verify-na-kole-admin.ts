/**
 * Ověření administrace míst NA KOLE bez zápisu do Blobu.
 * Spuštění: npm run test:na-kole-admin
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { jenProSpravce } from "../src/lib/na-kole/admin/pristup";
import { aplikovatVyber, seraditOstatni, seraditVyber } from "../src/lib/na-kole/vyber";
import {
  NA_KOLE_VYCHOZI_NAROCNOST,
  filtrovatMista,
  idZNazvu,
  jeChybaNacteni,
  jePrazdnyDokument,
  castFormulareZCesty,
  maSeZachovatFormular,
  odkazZdrojeKOtevreni,
  otevritCast,
  pocatecniOtevreneCasti,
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
  isoDatum,
  prazdnyDen,
  textRozsahu,
  textTydneProPrehled,
  zapisData,
  tydenFormulareNezjisteno,
  zapisCasu,
  zmenitDen,
  type DenFormulare,
} from "../src/lib/na-kole/admin/provoz";
import { NA_KOLE_DNY, NA_KOLE_MEZE, validovatNaKoleDokument, type NaKoleMisto } from "../src/lib/na-kole/model";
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
  return {
    ...prazdnyNavrhMista(),
    nazev: "Hájenka",
    interniLokalita: "Třeboň",
    mistopis: "u rybníka",
    ...zmena,
  };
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
  overit(
    "nové místo má neomezenou platnost a individuální kontrolu",
    nove.misto.bezny.platnost.typ === "neomezena" &&
      nove.misto.kontrola.posledniOvereni === null &&
      nove.misto.kontrola.nejblizsiKontrola === null &&
      nove.misto.kontrola.pravidelnost === "individualni",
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
const sLokalitou = sestavitNoveMisto(
  navrh({ nazev: "Kovárna", interniLokalita: "  Lutová  ", mistopis: "" }),
);
overit(
  "hledání podle interní lokality",
  sLokalitou.ok &&
    sLokalitou.misto.interniLokalita === "Lutová" &&
    filtrovatMista([sLokalitou.misto], "lutova").length === 1 &&
    filtrovatMista([sLokalitou.misto], "neni-tu").length === 0,
);
if (sLokalitou.ok) {
  const puvodniVyber = { ...sLokalitou.misto, vyber: { zarazeno: true as const, poradi: 1 } };
  const poUprave = sestavitUpravuMista(puvodniVyber, {
    ...navrhZMista(sLokalitou.misto),
    nazev: "Kovárna u lesa",
  });
  const bezLokality = sestavitUpravuMista(
    poUprave.ok ? poUprave.misto : puvodniVyber,
    { ...navrhZMista(sLokalitou.misto), interniLokalita: "   " },
  );
overit(
  "úprava zachová interní lokalitu a Výběr",
  poUprave.ok &&
    poUprave.misto.interniLokalita === "Lutová" &&
    poUprave.misto.nazev === "Kovárna u lesa" &&
    poUprave.misto.vyber.zarazeno === true &&
    poUprave.misto.vyber.poradi === 1,
);
overit(
  "prázdné místo se neuloží a Výběr zůstane",
  !bezLokality.ok &&
    bezLokality.hlaska === "Doplňte místo." &&
    bezLokality.cast === "misto" &&
    (poUprave.ok ? poUprave.misto.vyber.zarazeno : false),
);
}

const sTextem = sestavitNoveMisto(
  navrh({ nazev: "Hospoda", interniLokalita: "Vlkov", mistopis: "u hráze" }),
);
if (sTextem.ok) {
  const bezPole = sestavitUpravuMista(sTextem.misto, {
    ...navrhZMista(sTextem.misto),
    mistopis: "",
    nazev: "Hospoda II",
    interniLokalita: "Cep",
  });
  overit(
    "úprava zachová původní místopis",
    bezPole.ok &&
      bezPole.misto.mistopis === "u hráze" &&
      bezPole.misto.interniLokalita === "Cep" &&
      bezPole.misto.nazev === "Hospoda II" &&
      sTextem.misto.mistopis === "u hráze",
  );
}

const alfa = sestavitNoveMisto(navrh({ nazev: "Alfa" }));
const beta = sestavitNoveMisto(navrh({ nazev: "Beta" }));
const skryta = sestavitNoveMisto(navrh({ nazev: "Skrytá hájenka", verejne: false, mistopis: "u lesa" }));
if (alfa.ok && beta.ok && skryta.ok) {
  const poAlfe = aplikovatVyber([beta.misto, skryta.misto, alfa.misto], alfa.misto.id, "zaradit");
  const poSkryte =
    poAlfe.ok && !poAlfe.bezeZmeny
      ? aplikovatVyber(poAlfe.mista, skryta.misto.id, "zaradit")
      : null;
  const poBetě =
    poSkryte?.ok && !poSkryte.bezeZmeny
      ? aplikovatVyber(poSkryte.mista, beta.misto.id, "zaradit")
      : null;
  const poradi = (seznam: readonly NaKoleMisto[]) =>
    seraditVyber(seznam).map((misto) => `${misto.id}:${misto.vyber.zarazeno ? misto.vyber.poradi : 0}`);
  overit(
    "nové místo jde na konec Výběru a skrytí zůstává",
    poBetě?.ok === true &&
      !poBetě.bezeZmeny &&
      poradi(poBetě.mista).join(",") === "alfa:1,skryta-hajenka:2,beta:3" &&
      poBetě.mista.find((misto) => misto.id === "skryta-hajenka")?.verejne === false &&
      poBetě.zmenena.length === 1 &&
      poBetě.zmenena[0]?.id === "beta",
  );
  const nahoru =
    poBetě?.ok && !poBetě.bezeZmeny ? aplikovatVyber(poBetě.mista, "beta", "nahoru") : null;
  const predPosunem = poBetě?.ok && !poBetě.bezeZmeny ? poBetě.mista : null;
  overit(
    "posun nahoru vymění jen sousedy",
    nahoru?.ok === true &&
      !nahoru.bezeZmeny &&
      predPosunem !== null &&
      poradi(nahoru.mista).join(",") === "alfa:1,beta:2,skryta-hajenka:3" &&
      nahoru.zmenena
        .map((misto) => misto.id)
        .sort()
        .join(",") === "beta,skryta-hajenka" &&
      nahoru.mista.every((misto) => {
        const puvodni = predPosunem.find((puvod) => puvod.id === misto.id);
        if (!puvodni) return false;
        const srovnat = (hodnota: NaKoleMisto) => {
          const kopie = JSON.parse(JSON.stringify(hodnota)) as { vyber?: unknown };
          delete kopie.vyber;
          return JSON.stringify(kopie);
        };
        return srovnat(misto) === srovnat(puvodni);
      }),
  );
  const odebrani = nahoru?.ok && !nahoru.bezeZmeny ? aplikovatVyber(nahoru.mista, "alfa", "odebrat") : null;
  overit(
    "odebrání vrátí místo do abecedy a pořadí zůstane souvislé",
    odebrani?.ok === true &&
      !odebrani.bezeZmeny &&
      poradi(odebrani.mista).join(",") === "beta:1,skryta-hajenka:2" &&
      seraditOstatni(odebrani.mista).map((misto) => misto.id).join(",") === "alfa" &&
      odebrani.mista.find((misto) => misto.id === "alfa")?.vyber.zarazeno === false,
  );
  const strop = odebrani?.ok && !odebrani.bezeZmeny ? aplikovatVyber(odebrani.mista, "beta", "nahoru") : null;
  overit("první místo se výš neposouvá", strop?.ok === true && strop.bezeZmeny);
}

overit(
  "při chybě se formulář zachová",
  maSeZachovatFormular({ stav: "neplatne" }) &&
    maSeZachovatFormular({ stav: "konflikt" }) &&
    maSeZachovatFormular({ stav: "odmitnuto" }) &&
    !maSeZachovatFormular({ stav: "ulozeno" }) &&
    !sestavitNoveMisto(navrh({ nazev: " " })).ok,
);

const rozepsane = navrh({ nazev: "Hájenka", poznamka: "uvnitř" });
const zeSchranky = pocatecniOtevreneCasti("uprava", "provoz");
const zeSeznamu = pocatecniOtevreneCasti("uprava", null);
const novaZastavka = pocatecniOtevreneCasti("nove", "provoz");
const neznamaCast = pocatecniOtevreneCasti("uprava", "spoluprace");
overit(
  "ze schránky se otevře jen Provoz a ostatní vstupy zůstanou beze změny",
  zeSchranky.size === 1 &&
    zeSchranky.has("provoz") &&
    zeSeznamu.size === 0 &&
    novaZastavka.size === 1 &&
    novaZastavka.has("misto") &&
    !novaZastavka.has("provoz") &&
    neznamaCast.size === 0 &&
    pocatecniOtevreneCasti("uprava", "misto").size === 0,
);
const detailZastavky = readFileSync(join(root, "src/app/na-kole/admin/sprava/mista/[id]/page.tsx"), "utf8");
const seznamMist = readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8");
const formularCasti = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
overit(
  "parametr provozu je jen na odkazu ze schránky",
  detailZastavky.includes('dotaz.cast === "provoz" ? "provoz" : null') &&
    formularCasti.includes("pocatecniOtevreneCasti(rezim, pocatecniCast)") &&
    formularCasti.includes("adresaSeznamu(hledani, pohled") &&
    !seznamMist.includes("cast=provoz") &&
    !formularCasti.includes("cast=provoz"),
);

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
const sezonaNavrh = (
  id: string,
  od: string,
  konec: string,
  tyden = tydenFormulareNezjisteno(),
) => ({ id, od, do: konec, tyden });
const vyjimkaNavrh = (id: string, od: string, konec: string, den: DenFormulare) => ({
  id,
  od,
  do: konec,
  den,
});
const prazdneNove = sestavitNoveMisto(navrh());
overit(
  "nové místo nemá sezonu ani výjimku",
  prazdneNove.ok && prazdneNove.misto.sezony.length === 0 && prazdneNove.misto.vyjimky.length === 0,
);
const seSezonou = sestavitNoveMisto(
  navrh({
    tyden: zmenitDen(tydenFormulareNezjisteno(), "pondeli", denOtevreno("10:00", "16:00")),
    sezony: [
      sezonaNavrh(
        "leto",
        "2026-06-01",
        "2026-08-31",
        zmenitDen(tydenFormulareNezjisteno(), "pondeli", denOtevreno("1400", "18:00")),
      ),
    ],
  }),
);
const pondeliSezony =
  seSezonou.ok && seSezonou.misto.sezony[0]?.tyden.pondeli.stav === "otevreno"
    ? seSezonou.misto.sezony[0].tyden.pondeli
    : null;
const pondeliBezne =
  seSezonou.ok && seSezonou.misto.bezny.tyden.pondeli.stav === "otevreno"
    ? seSezonou.misto.bezny.tyden.pondeli
    : null;
overit(
  "sezona uloží oba krajní dny a číselný čas, běžné pondělí nechá",
  seSezonou.ok &&
    seSezonou.misto.sezony[0]?.od === "2026-06-01" &&
    seSezonou.misto.sezony[0]?.do === "2026-08-31" &&
    pondeliSezony?.intervaly[0]?.od === "14:00" &&
    pondeliBezne?.intervaly[0]?.od === "10:00" &&
    pondeliBezne?.intervaly[0]?.do === "16:00",
);
const jedenDen = sestavitNoveMisto(
  navrh({ sezony: [sezonaNavrh("den", "2026-07-01", "")] }),
);
overit(
  "prázdný konec sezony je jeden den",
  jedenDen.ok && jedenDen.misto.sezony[0]?.od === "2026-07-01" && jedenDen.misto.sezony[0]?.do === "2026-07-01",
);
const navazujici = sestavitNoveMisto(
  navrh({
    sezony: [
      sezonaNavrh("leto", "2026-06-01", "2026-08-31"),
      sezonaNavrh("podzim", "2026-09-01", "2026-10-31"),
    ],
  }),
);
overit("navazující sezony se uloží", navazujici.ok && navazujici.misto.sezony.length === 2);
const prekryvSezon = navrh({
  sezony: [
    sezonaNavrh("leto", "2026-06-01", "2026-08-31"),
    sezonaNavrh("srpen", "2026-08-31", "2026-09-30"),
  ],
});
const predPrekryvem = JSON.stringify(prekryvSezon);
const prekryteSezony = sestavitNoveMisto(prekryvSezon);
overit(
  "překryv sezon má návod a rozepíše obě",
  !prekryteSezony.ok &&
    prekryteSezony.cast === "provoz" &&
    prekryteSezony.hlaska.includes("Sezony se překrývají") &&
    prekryteSezony.hlaska.includes("Oba krajní dny") &&
    !prekryteSezony.hlaska.toLowerCase().includes("null") &&
    (prekryteSezony.sezony ?? []).includes("leto") &&
    (prekryteSezony.sezony ?? []).includes("srpen") &&
    JSON.stringify(prekryvSezon) === predPrekryvem,
);
const konecDriv = sestavitNoveMisto(
  navrh({ sezony: [sezonaNavrh("zpet", "2026-08-01", "2026-07-01")] }),
);
overit(
  "konec sezony před začátkem má návod",
  !konecDriv.ok && konecDriv.cast === "provoz" && konecDriv.hlaska.includes("Konec sezony") && konecDriv.sezony?.[0] === "zpet",
);
const bezData = sestavitNoveMisto(navrh({ sezony: [sezonaNavrh("prazdna", "", "")] }));
overit(
  "sezona bez data zůstane rozepsaná",
  !bezData.ok && bezData.hlaska.includes("datum začátku") && bezData.sezony?.[0] === "prazdna",
);
const mocSezon = sestavitNoveMisto(
  navrh({
    sezony: Array.from({ length: NA_KOLE_MEZE.sezon + 1 }, (_, index) =>
      sezonaNavrh(`s${index + 1}`, "2026-01-01", "2026-01-01"),
    ),
  }),
);
overit("počet sezon má strop", !mocSezon.ok && mocSezon.hlaska.includes("Sezon je moc"));
const tydenKolize = zmenitDen(
  zmenitDen(tydenFormulareNezjisteno(), "pondeli", denOtevreno("22:00", "06:00")),
  "utery",
  denOtevreno("05:00", "10:00"),
);
const sezonniPulnoc = sestavitNoveMisto(
  navrh({ sezony: [sezonaNavrh("leto", "2026-06-01", "2026-06-07", tydenKolize)] }),
);
overit(
  "půlnoc v sezoně má návod",
  !sezonniPulnoc.ok &&
    sezonniPulnoc.cast === "provoz" &&
    sezonniPulnoc.hlaska.includes("sezoně") &&
    sezonniPulnoc.hlaska.includes("půlnoci") &&
    sezonniPulnoc.sezony?.[0] === "leto",
);
const jednaVyjimka = sestavitNoveMisto(
  navrh({ vyjimky: [vyjimkaNavrh("stedry", "2026-12-24", "", prazdnyDen("zavreno"))] }),
);
overit(
  "výjimka na jeden den je zavřená",
  jednaVyjimka.ok &&
    jednaVyjimka.misto.vyjimky[0]?.od === "2026-12-24" &&
    jednaVyjimka.misto.vyjimky[0]?.do === "2026-12-24" &&
    jednaVyjimka.misto.vyjimky[0]?.udaj.stav === "zavreno",
);
const obdobiVyjimky = sestavitNoveMisto(
  navrh({
    vyjimky: [
      vyjimkaNavrh(
        "svatky",
        "2026-12-24",
        "2026-12-26",
        denOtevreno("10:00", "12:00", { od: "14:00", do: "18:00" }),
      ),
    ],
  }),
);
const udajSvatku = obdobiVyjimky.ok ? obdobiVyjimky.misto.vyjimky[0]?.udaj : null;
const pocetIntervaluSvatku = udajSvatku && udajSvatku.stav === "otevreno" ? udajSvatku.intervaly.length : 0;
overit(
  "výjimka na období má dva intervaly",
  obdobiVyjimky.ok &&
    obdobiVyjimky.misto.vyjimky[0]?.do === "2026-12-26" &&
    pocetIntervaluSvatku === 2,
);
const nocniVyjimka = sestavitNoveMisto(
  navrh({ vyjimky: [vyjimkaNavrh("noc", "2026-06-01", "2026-06-01", denOtevreno("22:00", "02:00"))] }),
);
const udajNoci = nocniVyjimka.ok ? nocniVyjimka.misto.vyjimky[0]?.udaj : null;
const konecNoci = udajNoci && udajNoci.stav === "otevreno" ? udajNoci.intervaly[0]?.do : null;
overit("výjimka přes půlnoc se uloží", nocniVyjimka.ok && konecNoci === "02:00");
const kolizeVyjimky = sestavitNoveMisto(
  navrh({
    tyden: zmenitDen(tydenFormulareNezjisteno(), "utery", denOtevreno("01:00", "06:00")),
    vyjimky: [vyjimkaNavrh("noc", "2026-06-01", "", denOtevreno("22:00", "02:00"))],
  }),
);
overit(
  "půlnoc výjimky má návod a běžný týden zůstane v návrhu",
  !kolizeVyjimky.ok &&
    kolizeVyjimky.hlaska.includes("výjimky") &&
    kolizeVyjimky.hlaska.includes("půlnoci") &&
    kolizeVyjimky.vyjimky?.[0] === "noc",
);
const prekryvVyjimky = sestavitNoveMisto(
  navrh({
    vyjimky: [
      vyjimkaNavrh("prvni", "2026-12-24", "2026-12-25", prazdnyDen("zavreno")),
      vyjimkaNavrh("druha", "2026-12-25", "2026-12-26", prazdnyDen("nezjisteno")),
    ],
  }),
);
overit(
  "překryv výjimek má návod",
  !prekryvVyjimky.ok &&
    prekryvVyjimky.hlaska.includes("Výjimky se překrývají") &&
    (prekryvVyjimky.vyjimky ?? []).includes("prvni") &&
    (prekryvVyjimky.vyjimky ?? []).includes("druha"),
);
const vyjimkaVSezone = sestavitNoveMisto(
  navrh({
    sezony: [sezonaNavrh("leto", "2026-06-01", "2026-08-31")],
    vyjimky: [vyjimkaNavrh("den", "2026-07-01", "", prazdnyDen("zavreno"))],
  }),
);
overit(
  "výjimka smí ležet v sezoně",
  vyjimkaVSezone.ok && vyjimkaVSezone.misto.sezony.length === 1 && vyjimkaVSezone.misto.vyjimky.length === 1,
);
if (bohate) {
  const posunSezony = sestavitUpravuMista(bohate, {
    ...navrhZMista(bohate),
    sezony: navrhZMista(bohate).sezony.map((sezona) => ({ ...sezona, do: "2026-08-15" })),
  });
  overit(
    "úprava sezony zachová běžný týden, platnost, kontrolu, Výběr a výjimku",
    posunSezony.ok &&
      posunSezony.misto.sezony[0]?.do === "2026-08-15" &&
      JSON.stringify(posunSezony.misto.bezny) === JSON.stringify(bohate.bezny) &&
      JSON.stringify(posunSezony.misto.kontrola) === JSON.stringify(bohate.kontrola) &&
      JSON.stringify(posunSezony.misto.vyber) === JSON.stringify(bohate.vyber) &&
      JSON.stringify(posunSezony.misto.vyjimky) === JSON.stringify(bohate.vyjimky),
  );
  const bezSezony = sestavitUpravuMista(bohate, { ...navrhZMista(bohate), sezony: [] });
  overit(
    "odebrání sezony nechá výjimku a běžný týden",
    bezSezony.ok &&
      bezSezony.misto.sezony.length === 0 &&
      JSON.stringify(bezSezony.misto.vyjimky) === JSON.stringify(bohate.vyjimky) &&
      JSON.stringify(bezSezony.misto.bezny.tyden) === JSON.stringify(bohate.bezny.tyden),
  );
}
overit(
  "osm číslic data je 25.07.2027",
  zapisData("25072027") === "25.07.2027" && isoDatum("25072027") === "2027-07-25",
);
overit(
  "šest číslic data doplní století",
  zapisData("250727") === "25.07.2027" && isoDatum("250727") === "2027-07-25",
);
overit(
  "datum s tečkami se doplní nulami",
  zapisData("25.7.2027") === "25.07.2027" &&
    zapisData("25.7.27") === "25.07.2027" &&
    zapisData("5.7.2027") === "05.07.2027",
);
overit(
  "rok se nedoplňuje a nejednoznačný zápis zůstane",
  zapisData("2507") === "2507" &&
    isoDatum("2507") === null &&
    zapisData("25.7.") === "25.7." &&
    zapisData("2572027") === "2572027",
);
overit(
  "neexistující den se neupraví",
  zapisData("31.04.2027") === "31.04.2027" &&
    isoDatum("29022027") === null &&
    isoDatum("29022028") === "2028-02-29" &&
    isoDatum("31122100") === "2100-12-31",
);
const ciselnaSezona = sestavitNoveMisto(navrh({ sezony: [sezonaNavrh("leto", "25072027", "")] }));
overit(
  "sezona z číslic a prázdný konec je jeden den",
  ciselnaSezona.ok &&
    ciselnaSezona.misto.sezony[0]?.od === "2027-07-25" &&
    ciselnaSezona.misto.sezony[0]?.do === "2027-07-25",
);
const ciselnaVyjimka = sestavitNoveMisto(
  navrh({ vyjimky: [vyjimkaNavrh("den", "250727", "", prazdnyDen("zavreno"))] }),
);
overit(
  "výjimka z číslic a prázdný konec je jeden den",
  ciselnaVyjimka.ok &&
    ciselnaVyjimka.misto.vyjimky[0]?.od === "2027-07-25" &&
    ciselnaVyjimka.misto.vyjimky[0]?.do === "2027-07-25" &&
    ciselnaVyjimka.misto.vyjimky[0]?.udaj.stav === "zavreno",
);
const neplatneDatum = navrh({ sezony: [sezonaNavrh("spatne", "31.04.2027", "")] });
const predNeplatnym = JSON.stringify(neplatneDatum);
const odmítnuteDatum = sestavitNoveMisto(neplatneDatum);
overit(
  "neplatné datum sezony má návod a rozepsaný text zůstane",
  !odmítnuteDatum.ok &&
    odmítnuteDatum.hlaska.includes("platné datum") &&
    odmítnuteDatum.sezony?.[0] === "spatne" &&
    JSON.stringify(neplatneDatum) === predNeplatnym,
);
if (seSezonou.ok) {
  const nactenaSezona = navrhZMista(seSezonou.misto).sezony[0];
  overit(
    "uložená sezona se v poli ukáže s tečkami",
    nactenaSezona?.od === "01.06.2026" && nactenaSezona.do === "31.08.2026",
  );
}
const vychoziFormular = prazdnyNavrhMista();
overit(
  "výchozí formulář je neomezený a individuální",
  vychoziFormular.platnost.typ === "neomezena" &&
    vychoziFormular.platnost.od === "" &&
    vychoziFormular.platnost.do === "" &&
    vychoziFormular.posledniOvereni === "" &&
    vychoziFormular.nejblizsiKontrola === "" &&
    vychoziFormular.pravidelnost === "individualni",
);
const bezKoncePlatnosti = navrh({ platnost: { typ: "omezena", od: "01.06.2026", do: "" } });
const predBezKoncePlatnosti = JSON.stringify(bezKoncePlatnosti);
const odmitnutyKonecPlatnosti = sestavitNoveMisto(bezKoncePlatnosti);
overit(
  "prázdný konec platnosti není jeden den",
  !odmitnutyKonecPlatnosti.ok &&
    odmitnutyKonecPlatnosti.cast === "provoz" &&
    odmitnutyKonecPlatnosti.hlaska.includes("datum konce") &&
    !odmitnutyKonecPlatnosti.hlaska.toLowerCase().includes("null") &&
    JSON.stringify(bezKoncePlatnosti) === predBezKoncePlatnosti,
);
const bezZacatkuPlatnosti = sestavitNoveMisto(
  navrh({ platnost: { typ: "omezena", od: "", do: "31.08.2026" } }),
);
overit(
  "omezená platnost bez začátku má návod",
  !bezZacatkuPlatnosti.ok &&
    bezZacatkuPlatnosti.cast === "provoz" &&
    bezZacatkuPlatnosti.hlaska.includes("datum začátku"),
);
const spatnaPlatnost = navrh({ platnost: { typ: "omezena", od: "31022026", do: "31082026" } });
const predSpatnouPlatnosti = JSON.stringify(spatnaPlatnost);
const odmitnutaPlatnost = sestavitNoveMisto(spatnaPlatnost);
overit(
  "neplatné datum platnosti zůstane rozepsané",
  !odmitnutaPlatnost.ok &&
    odmitnutaPlatnost.cast === "provoz" &&
    odmitnutaPlatnost.hlaska.includes("platné datum") &&
    !odmitnutaPlatnost.hlaska.toLowerCase().includes("null") &&
    JSON.stringify(spatnaPlatnost) === predSpatnouPlatnosti,
);
const platnostZpet = sestavitNoveMisto(
  navrh({ platnost: { typ: "omezena", od: "31.08.2026", do: "01.06.2026" } }),
);
overit(
  "konec platnosti před začátkem má návod",
  !platnostZpet.ok &&
    platnostZpet.cast === "provoz" &&
    platnostZpet.hlaska.includes("Konec platnosti"),
);
const jedenDenPlatnosti = sestavitNoveMisto(
  navrh({ platnost: { typ: "omezena", od: "01062026", do: "01062026" } }),
);
const platnostJednohoDne =
  jedenDenPlatnosti.ok && jedenDenPlatnosti.misto.bezny.platnost.typ === "omezena"
    ? jedenDenPlatnosti.misto.bezny.platnost
    : null;
overit(
  "stejný začátek a konec platnosti je jeden den",
  platnostJednohoDne?.od === "2026-06-01" && platnostJednohoDne.do === "2026-06-01",
);
const ignorovanaData = sestavitNoveMisto(
  navrh({ platnost: { typ: "neomezena", od: "01.06.2026", do: "31.08.2026" } }),
);
overit(
  "neomezená platnost rozepsaná data neuloží",
  ignorovanaData.ok && ignorovanaData.misto.bezny.platnost.typ === "neomezena",
);
const bezTerminu = sestavitNoveMisto(navrh({ pravidelnost: 30 }));
overit(
  "prázdná data kontroly zůstanou prázdná",
  bezTerminu.ok &&
    bezTerminu.misto.kontrola.posledniOvereni === null &&
    bezTerminu.misto.kontrola.nejblizsiKontrola === null &&
    bezTerminu.misto.kontrola.pravidelnost === 30 &&
    bezTerminu.misto.bezny.platnost.typ === "neomezena",
);
for (const pravidelnost of [7, 14, 30, 90, "individualni"] as const) {
  const ulozenyInterval = sestavitNoveMisto(
    navrh({
      posledniOvereni: "01.05.2026",
      nejblizsiKontrola: "25.12.2026",
      pravidelnost,
      platnost: { typ: "omezena", od: "01.06.2026", do: "31.08.2026" },
    }),
  );
  const ulozenaPlatnost =
    ulozenyInterval.ok && ulozenyInterval.misto.bezny.platnost.typ === "omezena"
      ? ulozenyInterval.misto.bezny.platnost
      : null;
  overit(
    `interval ${pravidelnost} datum neposouvá`,
    ulozenaPlatnost?.od === "2026-06-01" &&
      ulozenaPlatnost.do === "2026-08-31" &&
      ulozenyInterval.ok &&
      ulozenyInterval.misto.kontrola.pravidelnost === pravidelnost &&
      ulozenyInterval.misto.kontrola.posledniOvereni === "2026-05-01" &&
      ulozenyInterval.misto.kontrola.nejblizsiKontrola === "2026-12-25",
  );
}
const spatnaKontrola = navrh({
  platnost: { typ: "omezena", od: "01.06.2026", do: "31.08.2026" },
  posledniOvereni: "31.04.2026",
  nejblizsiKontrola: "08.05.2026",
  pravidelnost: 7,
});
const predSpatnouKontrolou = JSON.stringify(spatnaKontrola);
const odmitnutaKontrola = sestavitNoveMisto(spatnaKontrola);
overit(
  "neplatné ověření patří do zdrojů a rozepsaná platnost zůstane",
  !odmitnutaKontrola.ok &&
    odmitnutaKontrola.cast === "zdroje" &&
    odmitnutaKontrola.hlaska.includes("posledního ověření") &&
    !odmitnutaKontrola.hlaska.toLowerCase().includes("null") &&
    JSON.stringify(spatnaKontrola) === predSpatnouKontrolou,
);
const ciziPravidelnost = sestavitNoveMisto({
  ...navrh(),
  pravidelnost: 10 as NavrhMistaFormulare["pravidelnost"],
});
overit(
  "neznámá pravidelnost má návod",
  !ciziPravidelnost.ok &&
    ciziPravidelnost.cast === "zdroje" &&
    ciziPravidelnost.hlaska.includes("7, 14, 30, 90"),
);
overit(
  "chyba platnosti patří do provozu a chyba kontroly do zdrojů",
  castFormulareZCesty("mista[0].bezny.platnost.do") === "provoz" &&
    castFormulareZCesty("mista[0].kontrola.nejblizsiKontrola") === "zdroje",
);
if (bohate) {
  const jenKontrola = sestavitUpravuMista(bohate, {
    ...navrhZMista(bohate),
    posledniOvereni: "01012024",
    nejblizsiKontrola: "25122026",
    pravidelnost: 14,
  });
  overit(
    "změna kontroly nemění platnost ani provoz",
    jenKontrola.ok &&
      JSON.stringify(jenKontrola.misto.bezny) === JSON.stringify(bohate.bezny) &&
      JSON.stringify(jenKontrola.misto.sezony) === JSON.stringify(bohate.sezony) &&
      JSON.stringify(jenKontrola.misto.vyjimky) === JSON.stringify(bohate.vyjimky) &&
      JSON.stringify(jenKontrola.misto.vyber) === JSON.stringify(bohate.vyber) &&
      jenKontrola.misto.kontrola.posledniOvereni === "2024-01-01" &&
      jenKontrola.misto.kontrola.nejblizsiKontrola === "2026-12-25" &&
      jenKontrola.misto.kontrola.pravidelnost === 14,
  );
  const jenPlatnost = sestavitUpravuMista(bohate, {
    ...navrhZMista(bohate),
    platnost: { typ: "omezena", od: "01062026", do: "31082026" },
  });
  const omezenaPlatnost =
    jenPlatnost.ok && jenPlatnost.misto.bezny.platnost.typ === "omezena"
      ? jenPlatnost.misto.bezny.platnost
      : null;
  overit(
    "změna platnosti nemění kontrolu, sezony ani výjimky",
    omezenaPlatnost?.od === "2026-06-01" &&
      omezenaPlatnost.do === "2026-08-31" &&
      jenPlatnost.ok &&
      JSON.stringify(jenPlatnost.misto.bezny.tyden) === JSON.stringify(bohate.bezny.tyden) &&
      JSON.stringify(jenPlatnost.misto.kontrola) === JSON.stringify(bohate.kontrola) &&
      JSON.stringify(jenPlatnost.misto.sezony) === JSON.stringify(bohate.sezony) &&
      JSON.stringify(jenPlatnost.misto.vyjimky) === JSON.stringify(bohate.vyjimky) &&
      JSON.stringify(jenPlatnost.misto.vyber) === JSON.stringify(bohate.vyber),
  );
  if (jenPlatnost.ok) {
    const nactenaPlatnost = navrhZMista(jenPlatnost.misto);
    const znovuStejne = sestavitUpravuMista(jenPlatnost.misto, nactenaPlatnost);
    overit(
      "uložená platnost se v poli ukáže s tečkami",
      nactenaPlatnost.platnost.typ === "omezena" &&
        nactenaPlatnost.platnost.od === "01.06.2026" &&
        nactenaPlatnost.platnost.do === "31.08.2026" &&
        nactenaPlatnost.posledniOvereni === "01.05.2026" &&
        nactenaPlatnost.nejblizsiKontrola === "08.05.2026" &&
        nactenaPlatnost.pravidelnost === 7,
    );
    overit(
      "uložení beze změny platnost neprodlouží",
      znovuStejne.ok &&
        JSON.stringify(znovuStejne.misto.bezny.platnost) === JSON.stringify(jenPlatnost.misto.bezny.platnost) &&
        JSON.stringify(znovuStejne.misto.kontrola) === JSON.stringify(jenPlatnost.misto.kontrola) &&
        JSON.stringify(znovuStejne.misto.bezny.tyden) === JSON.stringify(jenPlatnost.misto.bezny.tyden),
    );
  }
}
overit("přehled jednoho dne", textRozsahu("2026-12-24", "2026-12-24") === "24. 12. 2026");
overit("přehled období", textRozsahu("2026-06-01", "2026-08-31") === "1. 6. 2026 – 31. 8. 2026");
overit("přehled jednoho dne z pole", textRozsahu("24.12.2026", "24.12.2026") === "24. 12. 2026");
overit(
  "přehled období z pole",
  textRozsahu("01.06.2026", "31.08.2026") === "1. 6. 2026 – 31. 8. 2026",
);
overit("přehled prázdného konce z pole", textRozsahu("01.06.2026", "") === "1. 6. 2026");
overit("neplatné datum v souhrnu zůstane bez data", textRozsahu("31.04.2027", "31.04.2027") === "bez data");
overit(
  "přehled stejného týdne",
  textTydneProPrehled(aplikovatNaDny(tydenFormulareNezjisteno(), NA_KOLE_DNY, prazdnyDen("zavreno"))) ===
    "Po–Ne zavřeno",
);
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
const facebookObsluha = readFileSync(
  join(root, "src/components/na-kole/admin/NaKoleAdminFacebook.tsx"),
  "utf8",
);
const facebookLogika = readFileSync(join(root, "src/lib/na-kole/facebook-nahled.ts"), "utf8");
const upozorneni = readFileSync(join(root, "src/app/na-kole/admin/sprava/upozorneni/page.tsx"), "utf8");
const standard = readFileSync(join(root, "src/app/na-kole/admin/na-kole-admin.css"), "utf8");
const obsluha = readFileSync(join(root, "src/components/na-kole/admin/TydenniProvoz.tsx"), "utf8");
const formular = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
const obdobi = readFileSync(join(root, "src/components/na-kole/admin/SezonyAVyjimky.tsx"), "utf8");
const plan = readFileSync(join(root, "docs/na-kole-realizacni-plan.md"), "utf8");
overit(
  "Facebook má obsluhu kulturní karty a odkaz na dnešní NA KOLE",
  facebook.includes("NaKoleAdminFacebook") &&
    facebookObsluha.includes("Nahrát obrázek") &&
    facebookObsluha.includes("Nahrávám…") &&
    facebookObsluha.includes("Odkaz pro Facebook") &&
    facebookObsluha.includes("Odkaz zkopírován") &&
    facebookObsluha.includes("nk-tlacitko") &&
    facebookObsluha.includes("nk-chyba") &&
    facebookObsluha.includes("scrollIntoView") &&
    !facebookObsluha.includes("Otevřít pohled") &&
    !facebook.includes("ulozitBranaFacebook") &&
    !facebookLogika.includes("ulozitBranaFacebook") &&
    !facebookLogika.includes("brana-facebook/") &&
    facebookLogika.includes("na-kole-facebook/") &&
    facebookLogika.includes("https://brana.trebonpocelyrok.cz/na-kole") &&
    !facebookLogika.includes("https://www.trebonpocelyrok.cz/na-kole"),
);
overit(
  "upozornění nic neodesílají",
  upozorneni.includes("Europe/Prague") && !upozorneni.includes("ulozitBranaPush"),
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
  "výběr má dvě části a ukládá se hned",
  readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Výběr") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Ostatní místa") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Nahoru") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Dolů") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Odebrat") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Zařadit") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("Skryté") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("nk-bod") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("max-w-[600px]") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("text-text-jemny") &&
    !readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("flex-1") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("nk-tlacitko nk-tlacitko-vyber") &&
    standard.includes(".nk-tlacitko-vyber") &&
    standard.includes("font-size: 12px") &&
    standard.includes("height: 25px") &&
    standard.includes("min-width: 44px") &&
    standard.includes("font-size: 0.875rem") &&
    !readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8").includes(
      "nk-tlacitko-vyber",
    ) &&
    readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8").includes(
      'misto.verejne ? "" : "text-text-jemny nk-misto-skryte"',
    ) &&
    readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8").includes(
      'className="mt-2 w-full min-w-0 max-w-[600px] divide-y divide-text-velmiJemny/15"',
    ) &&
    !readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8").includes(
      "mx-auto",
    ) &&
    standard.includes(".nk-misto-skryte") &&
    standard.includes("opacity: 0.45") &&
    !readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes(
      "nk-misto-skryte",
    ) &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("nk-chyba") &&
    readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("scrollIntoView") &&
    !readFileSync(join(root, "src/components/na-kole/admin/VyberMist.tsx"), "utf8").includes("draggable") &&
    !readFileSync(join(root, "src/app/na-kole/admin/sprava/vyber/page.tsx"), "utf8").includes("tu zatím není") &&
    !readFileSync(join(root, "src/components/na-kole/NaKoleObrazovka.tsx"), "utf8").includes("zmenitVyberAkce"),
);
const seznamMist = readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8");
overit(
  "místo stojí pod názvem a místopis se ve formuláři nezadává",
  formular.indexOf("interniLokalita") > formular.indexOf("Název") &&
    formular.includes("Místo") &&
    formular.includes("nk-pole") &&
    !formular.includes("Interní lokalita") &&
    !formular.includes("Místopis") &&
    !formular.includes("mistopis") &&
    seznamMist.includes("interniLokalita") &&
    !seznamMist.includes("mistopis"),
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
overit(
  "platnost a kontrola jsou v administraci a používají PoleData",
  formular.includes("Platnost běžného týdne") &&
    formular.includes("Neomezená") &&
    formular.includes("Od–do") &&
    formular.includes("Platí jen pro běžný týden") &&
    formular.includes("Poslední ověření") &&
    formular.includes("Termín příští kontroly") &&
    formular.includes("Individuální termín") &&
    formular.includes("7 dní") &&
    formular.includes("14 dní") &&
    formular.includes("30 dní") &&
    formular.includes("90 dní") &&
    formular.includes("Termín se zadává ručně") &&
    formular.includes("PoleData") &&
    formular.indexOf("<TydenniProvoz") < formular.indexOf("Platnost běžného týdne") &&
    formular.indexOf("Platnost běžného týdne") < formular.indexOf("<SezonyAVyjimky") &&
    !formular.includes("Ověřeno") &&
    !formular.includes("Termíny kontrol doplníme") &&
    !formular.includes('type="date"') &&
    !formular.includes('type="time"'),
);
overit(
  "sezony a výjimky jsou v provozu a používají stejný editor",
  formular.includes("SezonyAVyjimky") &&
    obdobi.includes("Přidat sezonu") &&
    obdobi.includes("Přidat výjimku") &&
    obdobi.includes("Odebrat sezonu") &&
    obdobi.includes("Odebrat výjimku") &&
    obdobi.includes("TydenniProvoz") &&
    obdobi.includes("RadekDne") &&
    obdobi.includes("PoleData") &&
    !obdobi.includes('type="date"') &&
    !obdobi.includes('type="time"') &&
    obsluha.includes("PoleData") &&
    obsluha.includes('inputMode="numeric"') &&
    obdobi.includes("včetně obou dnů") &&
    obsluha.includes("Další interval") &&
    obsluha.includes('inputMode="numeric"'),
);
overit(
  "vyplněný čas a datum se při vstupu celé označí",
    obsluha.includes("function useOznaceniHodnoty") &&
    obsluha.includes("setSelectionRange(0, delka)") &&
    obsluha.includes("pole.value !== puvodni") &&
    obsluha.includes("if (delka === 0) return") &&
    obsluha.includes("udalost.preventDefault()") &&
    obsluha.includes("function CiselnePole") &&
    obsluha.includes("poOpusteni={zapisData}") &&
    obsluha.includes("poOpusteni={zapisCasu}") &&
    obsluha.includes('inputMode="numeric"') &&
    !obsluha.includes('type="date"') &&
    !obsluha.includes('type="time"'),
);
overit(
  "plán zapisuje schválené Učení",
  plan.includes("3B.4") &&
    plan.includes("Samostatná historie") &&
    plan.includes("automaticky") &&
    plan.includes("datum a čas zápisu") &&
    plan.includes("Záloha") &&
    plan.includes("počet záznamů") &&
    plan.includes("období zápisů") &&
    plan.includes("velikost") &&
    plan.includes("Výpis historie tam není") &&
    plan.includes("Online historie slouží pouze ke sběru") &&
    plan.includes("Dlouhodobý archiv uchovává autor mimo online úložiště") &&
    plan.includes("Stažení historii nemění") &&
    plan.includes("přesně staženou verzi") &&
    plan.includes("platný prázdný archiv") &&
    plan.includes("úspěšné uložení místa se neruší") &&
    plan.includes("Napojení na AI API tam není"),
);

const vstupAdmin = readFileSync(join(root, "src/app/na-kole/admin/page.tsx"), "utf8");
const vstupSpravy = readFileSync(join(root, "src/app/na-kole/admin/sprava/page.tsx"), "utf8");
const sekceAdmin = readFileSync(join(root, "src/lib/na-kole/admin/sekce.ts"), "utf8");
const navratyMist = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
overit(
  "výchozí stránka správy je Pozornost",
  vstupAdmin.includes('naKoleAdminCesta("sprava/pozornost")') &&
    !vstupAdmin.includes("sprava/mista") &&
    vstupSpravy.includes('naKoleAdminCesta("sprava/pozornost")') &&
    !vstupSpravy.includes("sprava/mista") &&
    sekceAdmin.includes('{ id: "sprava", label: "Správa", segment: "sprava/pozornost" }') &&
    sekceAdmin.includes('{ id: "mista", label: "Místa", segment: "sprava/mista" }') &&
    sekceAdmin.includes('{ id: "pozornost", label: "Pozornost", segment: "sprava/pozornost" }') &&
    navratyMist.includes('naKoleAdminCesta("sprava/mista")') &&
    navratyMist.includes('naKoleAdminCesta("sprava/pozornost")'),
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
