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
  sestavitNoveMisto,
  sestavitUpravuMista,
  type NavrhMistaFormulare,
} from "../src/lib/na-kole/admin/mista";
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
  const uprava = sestavitUpravuMista(bohate, navrh({ nazev: "Nová hájenka", verejne: false }));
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
