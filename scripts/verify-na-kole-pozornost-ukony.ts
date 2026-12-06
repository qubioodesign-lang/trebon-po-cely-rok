/**
 * Rychlé úkony Pozornosti. Fiktivní data, bez zápisu do Blobu a bez TEST S2 / TEST S4.
 * Spuštění: npm run test:na-kole-pozornost-ukony
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pridatDny, type BranaDatum } from "@/lib/brana/cas";
import { pocatecniOtevreneCasti } from "@/lib/na-kole/admin/mista";
import {
  NA_KOLE_DNY,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDokument,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
} from "@/lib/na-kole/model";
import { poZruseniZadani, pripravitOdklad, pripravitOvereni } from "@/lib/na-kole/pozornost/ukony";
import { sestavitPozornost } from "@/lib/na-kole/pozornost/vypocet";
import type { NaKoleZaznamHistorie } from "@/lib/na-kole/historie/archiv";
import {
  jeKonfliktZapisuNaKole,
  jeNejasnyZapisNaKole,
} from "@/lib/na-kole/uloziste/klasifikace";
import { prikazNahraditMisto } from "@/lib/na-kole/uloziste/prikazy";
import { provestNaKolePrikaz, type NaKoleUlozisteIo } from "@/lib/na-kole/uloziste/smycka";
import { isoZDatumu } from "@/lib/na-kole/vyhodnoceni";

const DNES: BranaDatum = { rok: 2026, mesic: 4, den: 1 };
const ZAVRENO: NaKoleStavDne = { stav: "zavreno" };
const klasifikace = {
  jeKonfliktZapisu: jeKonfliktZapisuNaKole,
  jeNejasnyZapis: jeNejasnyZapisNaKole,
};

function overit(nazev: string, podminka: boolean) {
  if (!podminka) {
    console.error(`FAIL ${nazev}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

function stejne(nazev: string, skutecnost: unknown, ocekavano: unknown) {
  const a = JSON.stringify(skutecnost);
  const b = JSON.stringify(ocekavano);
  if (a !== b) {
    console.error(`FAIL ${nazev}\n  skutečnost: ${a}\n  očekáváno: ${b}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

function iso(den: BranaDatum): string {
  return isoZDatumu(den);
}

function tyden(): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, ZAVRENO])) as NaKoleTyden;
}

function misto(cast: Partial<NaKoleMisto> = {}): NaKoleMisto {
  const kontrola = {
    posledniOvereni: "2026-03-01" as string | null,
    nejblizsiKontrola: "2026-04-01" as string | null,
    pravidelnost: 14 as NaKoleMisto["kontrola"]["pravidelnost"],
    ...cast.kontrola,
  };
  const vstup = {
    id: "fiktivni-zastavka",
    nazev: "Fiktivní zastávka",
    interniLokalita: "Lutová",
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: true, poradi: 1 },
    kategorieNarocnosti: 2,
    zdroje: [{ id: "z1", nazev: "Web", odkaz: "https://example.com/web", poznamka: "poznámka zdroje" }],
    poznamka: "interní poznámka",
    bezny: {
      platnost: { typ: "omezena" as const, od: "2026-01-01", do: "2026-08-01" },
      tyden: tyden(),
    },
    sezony: [],
    vyjimky: [],
    ...cast,
    kontrola,
  };
  const vysledek = validovatNaKoleDokument({ verze: NA_KOLE_VERZE_DOKUMENTU, mista: [vstup] });
  if (!vysledek.ok) {
    throw new Error(vysledek.chyby.map((chyba) => `${chyba.cesta}: ${chyba.zprava}`).join(" | "));
  }
  const hotove = vysledek.dokument.mista[0];
  if (!hotove) throw new Error("Validace nevrátila místo.");
  return hotove;
}

function bezKontroly(zastavka: NaKoleMisto) {
  const { kontrola: _kontrola, ...zbytek } = zastavka;
  return zbytek;
}

const puvodni = misto();

for (const dnu of [7, 14, 30, 90] as const) {
  const zastavka = misto({
    kontrola: { posledniOvereni: "2026-01-01", nejblizsiKontrola: "2026-04-01", pravidelnost: dnu },
  });
  const priprava = pripravitOvereni(zastavka, DNES, "2026-12-01");
  overit(`interval ${dnu} dní je hotový bez zadaného data`, priprava.stav === "hotovo");
  if (priprava.stav === "hotovo") {
    stejne(`interval ${dnu} počítá od dneška`, priprava.misto.kontrola.nejblizsiKontrola, iso(pridatDny(DNES, dnu)));
    stejne(`interval ${dnu} zapíše dnešní ověření`, priprava.misto.kontrola.posledniOvereni, "2026-04-01");
    stejne(`interval ${dnu} interval nemění`, priprava.misto.kontrola.pravidelnost, dnu);
    stejne(`interval ${dnu} nechá ostatní údaje`, bezKontroly(priprava.misto), bezKontroly(zastavka));
  }
}

const individualni = misto({
  kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
});
stejne("individuální interval bez data datum chce", pripravitOvereni(individualni, DNES, null).stav, "chce-datum");
stejne("chybějící číselný interval nevymyslí sedm dní", pripravitOvereni(individualni, DNES, "").stav, "chce-datum");
const individualniHotovo = pripravitOvereni(individualni, DNES, "15.4.2026");
overit("individuální datum se uloží", individualniHotovo.stav === "hotovo");
if (individualniHotovo.stav === "hotovo") {
  stejne("individuální další kontrola je zadaný den", individualniHotovo.misto.kontrola.nejblizsiKontrola, "2026-04-15");
  stejne("individuální ověření je dnešek", individualniHotovo.misto.kontrola.posledniOvereni, "2026-04-01");
  stejne(
    "individuální interval zůstane individuální",
    individualniHotovo.misto.kontrola.pravidelnost,
    "individualni",
  );
}
stejne(
  "neplatné datum ověření nic nepřipraví",
  pripravitOvereni(individualni, DNES, "32.13.2026").stav,
  "neplatne",
);

let volaniPripravy = 0;
stejne(
  "zrušení zadávání změnu nesestaví",
  poZruseniZadani(true, () => {
    volaniPripravy += 1;
    return pripravitOvereni(individualni, DNES, "15.4.2026");
  }),
  { stav: "zruseno" },
);
stejne("zrušení přípravu nezavolá", volaniPripravy, 0);

const odklad = pripravitOdklad(puvodni, DNES, "06122026");
overit("odložení je hotové", odklad.stav === "hotovo");
if (odklad.stav === "hotovo") {
  stejne("odložení změní jen další termín", odklad.misto.kontrola.nejblizsiKontrola, "2026-12-06");
  stejne("odložení poslední ověření zachová", odklad.misto.kontrola.posledniOvereni, puvodni.kontrola.posledniOvereni);
  stejne("odložení interval zachová", odklad.misto.kontrola.pravidelnost, puvodni.kontrola.pravidelnost);
  stejne("odložení platnost a ostatní údaje zachová", bezKontroly(odklad.misto), bezKontroly(puvodni));
}
stejne("odložení na dnešek není budoucí termín", pripravitOdklad(puvodni, DNES, "2026-04-01").stav, "neplatne");
stejne("odložení neplatného data nic nepřipraví", pripravitOdklad(puvodni, DNES, "31.2.2026").stav, "neplatne");

const poOvereni = pripravitOvereni(puvodni, DNES, null);
overit("ověření sedmidenního okolí je hotové", poOvereni.stav === "hotovo" && puvodni.kontrola.pravidelnost === 14);
if (poOvereni.stav === "hotovo") {
  stejne("ověření platnost nemění", poOvereni.misto.bezny, puvodni.bezny);
  const kontakty = [
    {
      mistoId: puvodni.id,
      generace: "g",
      telefon: "777000111",
      overeniKontaktu: null,
      odkazy: [],
    },
  ];
  stejne(
    "po ověření zůstane jiný důvod a zastávka v seznamu",
    sestavitPozornost([poOvereni.misto], kontakty, DNES).map((polozka) =>
      polozka.duvody.map((duvod) => duvod.typ),
    ),
    [["kontakt"]],
  );
}

const jenKontrola = misto({
  bezny: { platnost: { typ: "neomezena" }, tyden: tyden() },
});
const vyresena = pripravitOvereni(jenKontrola, DNES, null);
if (vyresena.stav === "hotovo") {
  stejne("zastávka bez dalších důvodů ze seznamu zmizí", sestavitPozornost([vyresena.misto], [], DNES), []);
}

const sPlatnosti = misto({
  bezny: {
    platnost: { typ: "omezena", od: "2026-01-01", do: "2026-03-31" },
    tyden: tyden(),
  },
});
const platnostZustava = pripravitOvereni(sPlatnosti, DNES, null);
if (platnostZustava.stav === "hotovo") {
  stejne(
    "po vyřešení kontroly zůstane důvod Platnost",
    sestavitPozornost([platnostZustava.misto], [], DNES).map((polozka) => polozka.duvody.map((duvod) => duvod.typ)),
    [["platnost"]],
  );
}

type Pamet = { dokument: NaKoleDokument; etag: string; selhat: boolean; historie: NaKoleZaznamHistorie[] };

function pamet(zastavka: NaKoleMisto): Pamet {
  return {
    dokument: { verze: NA_KOLE_VERZE_DOKUMENTU, mista: [zastavka] },
    etag: "e1",
    selhat: false,
    historie: [],
  };
}

function ioZ(stav: Pamet): NaKoleUlozisteIo {
  return {
    nacist: async () => ({ stav: "platny", dokument: stav.dokument, etag: stav.etag }),
    ulozit: async (dalsi, znacka) => {
      if (stav.selhat) throw new Error("výpadek");
      if (znacka !== stav.etag) throw new Error("cizí značka");
      stav.dokument = dalsi;
      stav.etag = `${stav.etag}x`;
      return { etag: stav.etag };
    },
  };
}

async function zapsat(stav: Pamet, zastavka: NaKoleMisto, nove: NaKoleMisto) {
  return provestNaKolePrikaz(ioZ(stav), prikazNahraditMisto(zastavka.id, zastavka, nove), klasifikace, {
    zaznamenat: async (zaznam) => {
      stav.historie.push(zaznam);
      return "zapsano";
    },
    ted: () => "2026-04-01T10:00:00.000Z",
  });
}

async function overitZapis() {
const uspech = pamet(puvodni);
const prvni = poOvereni.stav === "hotovo" ? await zapsat(uspech, puvodni, poOvereni.misto) : { stav: "neulozeno" };
const druhy = poOvereni.stav === "hotovo" ? await zapsat(uspech, puvodni, poOvereni.misto) : { stav: "neulozeno" };
overit("první zápis ověření projde", prvni.stav === "ulozeno");
overit(
  "opakovaný klik už hotovou změnu znovu nezapíše",
  druhy.stav === "ulozeno" && "historie" in druhy && druhy.historie === "bezeZmeny",
);
stejne("historie Učení má jediný záznam uložení", uspech.historie.map((zaznam) => zaznam.typ), ["ulozeni"]);
stejne("historie patří k zastávce a není samostatná pozornost", uspech.historie.map((zaznam) => zaznam.id), [puvodni.id]);
overit(
  "uložený termín je posunutý jen jednou",
  uspech.dokument.mista[0]?.kontrola.nejblizsiKontrola === "2026-04-15",
);

const soubeh = pamet(puvodni);
soubeh.dokument = {
  ...soubeh.dokument,
  mista: [{ ...puvodni, poznamka: "novější redakční poznámka" }],
};
const konflikt =
  poOvereni.stav === "hotovo" ? await zapsat(soubeh, puvodni, poOvereni.misto) : { stav: "neulozeno" };
overit("souběžná změna zastávky se nepřepíše", konflikt.stav === "konflikt");
stejne("novější poznámka zůstala", soubeh.dokument.mista[0]?.poznamka, "novější redakční poznámka");
stejne("souběh kontrolu neposunul", soubeh.dokument.mista[0]?.kontrola, puvodni.kontrola);
stejne("souběh historii nezapsal", soubeh.historie.length, 0);

const vypadek = pamet(puvodni);
vypadek.selhat = true;
const chyba = poOvereni.stav === "hotovo" ? await zapsat(vypadek, puvodni, poOvereni.misto) : { stav: "neulozeno" };
overit("chyba ukládání nic nepotvrdí", chyba.stav === "nedostupne");
stejne("po chybě kontrola zůstala", vypadek.dokument.mista[0]?.kontrola, puvodni.kontrola);
stejne("po chybě historie nevznikla", vypadek.historie.length, 0);
}

void overitZapis().then(() => {
const provozni = pocatecniOtevreneCasti("uprava", "provoz");
const neznama = pocatecniOtevreneCasti("uprava", "spoluprace");
overit(
  "otevření provozu je stávající a neznámá spolupráce sama sekci neotevře",
  provozni.size === 1 && provozni.has("provoz") && neznama.size === 0,
);

const root = join(import.meta.dirname, "..");
const formular = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
const detail = readFileSync(join(root, "src/app/na-kole/admin/sprava/mista/[id]/page.tsx"), "utf8");
const akce = readFileSync(join(root, "src/app/na-kole/admin/sprava/pozornost/actions.ts"), "utf8");
const seznam = readFileSync(join(root, "src/components/na-kole/admin/SeznamPozornosti.tsx"), "utf8");
const kontakt = formular.slice(formular.indexOf("useState<KontaktFormulare>"), formular.indexOf("useState<KontaktFormulare>") + 500);
overit(
  "detail z pozornosti otevře jen zvolenou sekci a uložení se vrací zpět",
  detail.includes('dotaz.cast === "provoz" ? "provoz" : null') &&
    detail.includes('otevritSpolupraci={dotaz.navrat === "pozornost" && dotaz.cast === "spoluprace"}') &&
    formular.includes('if (otevritSpolupraci && rezim === "uprava") casti.add("spoluprace")') &&
    formular.includes("adresaPoUlozeniZPozornosti") &&
    formular.includes('naKoleAdminCesta("sprava/pozornost")') &&
    !kontakt.includes("otevritSpolupraci") &&
    !kontakt.includes("dnes"),
);
const zapis = akce.slice(akce.indexOf("async function zapsatKontrolu"), akce.indexOf("export async function overit"));
const mistoRevalidace = zapis.indexOf('revalidatePath("/na-kole/admin/sprava/pozornost")');
overit(
  "zápis kontroly používá uložení místa a nezakládá vlastní historii",
  akce.includes("ulozitUpravuMista") &&
    akce.includes("pripravitOvereni") &&
    akce.includes("pripravitOdklad") &&
    !akce.includes("zaznamenatNaKoleHistorii") &&
    !akce.includes("pozornost.json") &&
    seznam.includes("stav !== \"ulozeno\""),
);
overit(
  "po potvrzeném uložení se přepočítá jen Pozornost a seznam nečeká na nové načtení adresy",
  zapis.indexOf("ulozitUpravuMista") !== -1 &&
    zapis.indexOf('vysledek.stav === "ulozeno"') !== -1 &&
    mistoRevalidace > zapis.indexOf('vysledek.stav === "ulozeno"') &&
    zapis.indexOf("revalidatePath") === mistoRevalidace &&
    zapis.split("revalidatePath").length === 2 &&
    !seznam.includes("window.location.assign") &&
    seznam.includes('setHlaseni("Uloženo.")') &&
    seznam.includes("vysledek.upozorneni"),
);

if (process.exitCode) {
  console.error("Rychlé úkony Pozornosti nesedí.");
  process.exit(process.exitCode);
}
console.log("Všechna ověření rychlých úkonů Pozornosti prošla.");
}).catch((chyba: unknown) => {
  console.error(chyba);
  process.exitCode = 1;
});
