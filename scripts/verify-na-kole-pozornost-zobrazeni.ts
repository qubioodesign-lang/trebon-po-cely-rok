/**
 * Zobrazení Pozornosti a počtu Nezjištěno. Fiktivní data, bez zápisu.
 * Spuštění: npm run test:na-kole-pozornost-zobrazeni
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeznamPozornosti } from "@/components/na-kole/admin/SeznamPozornosti";
import type { VysledekRychleKontroly } from "@/lib/na-kole/pozornost/ukony";
import {
  NA_KOLE_DNY,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
} from "@/lib/na-kole/model";
import { sestavitRadkyPozornosti, type RadekPozornosti } from "@/lib/na-kole/pozornost/zobrazeni";
import type { BranaDatum } from "@/lib/brana/cas";

const DNES: BranaDatum = { rok: 2026, mesic: 4, den: 1 };
const ZAVRENO: NaKoleStavDne = { stav: "zavreno" };

function overit(nazev: string, podminka: boolean) {
  if (!podminka) {
    console.error(`FAIL ${nazev}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ok  ${nazev}`);
}

function tyden(stav: NaKoleStavDne): NaKoleTyden {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, stav])) as NaKoleTyden;
}

function misto(id: string, nazev: string, cast: Partial<NaKoleMisto> = {}): NaKoleMisto {
  return {
    id,
    nazev,
    interniLokalita: null,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 2,
    zdroje: [],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: "2099-06-01",
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden: tyden(ZAVRENO) },
    sezony: [],
    vyjimky: [],
    ...cast,
  };
}

const bezZapisu = async (): Promise<VysledekRychleKontroly> => ({
  stav: "neulozeno",
  hlaska: "Test nezapisuje.",
});

function html(radky: readonly RadekPozornosti[]): string {
  return renderToStaticMarkup(
    createElement(SeznamPozornosti, {
      radky,
      dnes: DNES,
      overit: bezZapisu,
      odlozit: bezZapisu,
    }),
  );
}

const prazdne = html([]);
overit(
  "prázdná pozornost má počet 0 a jen větu",
  prazdne.includes("Pozornost") &&
    prazdne.includes(">0<") &&
    prazdne.includes("Nic nevyžaduje pozornost.") &&
    !prazdne.includes("nk-misto-zdroj") &&
    !prazdne.includes("Až bude hotová"),
);

const jeden = misto("alfa", "Alfa", {
  interniLokalita: "Lutová",
  bezny: {
    platnost: { typ: "omezena", od: "2026-01-01", do: "2026-03-31" },
    tyden: tyden(ZAVRENO),
  },
});
const radkyJednoho = sestavitRadkyPozornosti([jeden], [], DNES);
const htmlJednoho = html(radkyJednoho);
overit(
  "zastávka s jedním důvodem má datum a místo",
  radkyJednoho.length === 1 &&
    radkyJednoho[0]?.duvody.length === 1 &&
    htmlJednoho.includes("Alfa") &&
    htmlJednoho.includes("Lutová") &&
    htmlJednoho.includes("Platnost skončila 31. 3.") &&
    htmlJednoho.includes('href="/na-kole/admin/sprava/mista/alfa?navrat=pozornost"') &&
    htmlJednoho.includes('id="misto-alfa"'),
);

const vice = misto("vice", "Více", {
  bezny: {
    platnost: { typ: "omezena", od: "2026-01-01", do: "2026-03-31" },
    tyden: tyden(ZAVRENO),
  },
  kontrola: { posledniOvereni: null, nejblizsiKontrola: "2026-03-20", pravidelnost: 90 },
  zdroje: [
    { id: "http", nazev: "Nebezpečný", odkaz: "http://example.com/tajne", poznamka: null },
    { id: "bez", nazev: "Bez odkazu", odkaz: null, poznamka: null },
    { id: "prazdny", nazev: "   ", odkaz: "https://example.com/prazdny", poznamka: null },
    { id: "web", nazev: "Web", odkaz: "https://example.com/web", poznamka: null },
    { id: "mapa", nazev: "Mapa zdroje", odkaz: "https://example.com/mapa", poznamka: null },
  ],
});
const skryta = misto("skryta", "Skrytá", {
  verejne: false,
  kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
  zdroje: [{ id: "skryty-web", nazev: "Skrytý web", odkaz: "https://example.com/skryty", poznamka: null }],
});
const bezZdroje = misto("bez", "Bez zdroje", {
  kontrola: { posledniOvereni: null, nejblizsiKontrola: null, pravidelnost: "individualni" },
});
const radky = sestavitRadkyPozornosti(
  [vice, skryta, bezZdroje],
  [{ mistoId: "vice", generace: "g", telefon: "777000111", overeniKontaktu: null, odkazy: [] }],
  DNES,
);
const dokument = html(radky);
const odkazDetailu = dokument.indexOf('href="/na-kole/admin/sprava/mista/vice?navrat=pozornost"');
const konecDetailu = dokument.indexOf("</a>", odkazDetailu);
const prvniZdroj = dokument.indexOf('href="https://example.com/web"');
overit("více důvodů je na samostatných řádcích", (radky.find((radek) => radek.id === "vice")?.duvody.length ?? 0) === 3);
overit(
  "úkony se vykreslí jen u odpovídajících důvodů",
  dokument.includes("Ověřeno – beze změny") &&
    dokument.includes("Odložit kontrolu") &&
    dokument.includes("Upravit provoz") &&
    dokument.includes("Ověřit kontakt") &&
    dokument.includes("navrat=pozornost&amp;cast=provoz") &&
    dokument.includes("navrat=pozornost&amp;cast=spoluprace") &&
    htmlJednoho.includes("Upravit provoz") &&
    !htmlJednoho.includes("Ověřeno") &&
    !htmlJednoho.includes("Ověřit kontakt"),
);
overit(
  "zdroje jsou mimo odkaz detailu a otevírají se bezpečně",
  odkazDetailu >= 0 &&
    konecDetailu > odkazDetailu &&
    prvniZdroj > konecDetailu &&
    dokument.includes('target="_blank"') &&
    dokument.includes('rel="noopener noreferrer"') &&
    dokument.includes("Web") &&
    dokument.includes("Mapa zdroje") &&
    !dokument.includes("http://example.com") &&
    !dokument.includes("Nebezpečný") &&
    !dokument.includes("Bez odkazu"),
);
const castBez = dokument.slice(
  dokument.indexOf('id="misto-bez"'),
  dokument.indexOf('id="misto-', dokument.indexOf('id="misto-bez"') + 1),
);
overit("u zastávky bez zdroje není rámeček", castBez.includes("Bez zdroje") && !castBez.includes("nk-misto-zdroj"));
overit(
  "skrytá zastávka je zeslabená a nemá Platnost",
  dokument.includes("Skrytá") &&
    dokument.includes("nk-misto-skryte") &&
    dokument.includes("Skrytý web") &&
    (radky.find((radek) => radek.id === "skryta")?.duvody ?? []).every((duvod) => !duvod.startsWith("Platnost")),
);

const root = join(import.meta.dirname, "..");
const seznam = readFileSync(join(root, "src/components/na-kole/admin/SeznamPozornosti.tsx"), "utf8");
const mista = readFileSync(join(root, "src/components/na-kole/admin/SeznamMist.tsx"), "utf8");
const formular = readFileSync(join(root, "src/components/na-kole/admin/FormularMista.tsx"), "utf8");
const detail = readFileSync(join(root, "src/app/na-kole/admin/sprava/mista/[id]/page.tsx"), "utf8");
const css = readFileSync(join(root, "src/app/na-kole/admin/na-kole-admin.css"), "utf8");
const layout = readFileSync(join(root, "src/app/na-kole/admin/layout.tsx"), "utf8");
const vypocet = readFileSync(join(root, "src/lib/na-kole/pozornost/vypocet.ts"), "utf8");
overit(
  "rychlé úkony jsou u svých důvodů a nepřidávají novou barvu",
  seznam.includes("Ověřeno – beze změny") &&
    seznam.includes("Odložit kontrolu") &&
    seznam.includes("Upravit provoz") &&
    seznam.includes("Ověřit kontakt") &&
    seznam.includes('adresaDetailu(radek.id, "provoz")') &&
    seznam.includes('adresaDetailu(radek.id, "spoluprace")') &&
    seznam.includes("typy.includes(\"kontrola\")") &&
    seznam.includes("typy.includes(\"platnost\")") &&
    seznam.includes("typy.includes(\"kontakt\")") &&
    seznam.includes("if (bezi.current) return") &&
    seznam.includes("Zrušit") &&
    !seznam.includes("#b91c1c") &&
    !seznam.includes("#B91C1C") &&
    seznam.includes("max-w-[600px]") &&
    seznam.includes("min-w-0") &&
    seznam.includes("overflow-wrap:anywhere") &&
    !seznam.includes("whitespace-nowrap") &&
    !seznam.includes("min-w-[700px]"),
);
overit(
  "počet Nezjištěno je u nadpisu, z celého seznamu a i při nule",
  mista.includes("pocetNezjistenoDnes(mista, dnes)") &&
    !mista.includes("pocetNezjistenoDnes(zobrazena") &&
    mista.includes("Nezjištěno {nezjisteno}") &&
    mista.includes("{mista.length}") &&
    !mista.includes("nezjisteno > 0") &&
    !mista.includes("nezjisteno === 0"),
);
const nezjisteno = mista.slice(mista.indexOf("Nezjištěno {nezjisteno}") - 180, mista.indexOf("Nezjištěno {nezjisteno}"));
overit("počet Nezjištěno není odkaz", !nezjisteno.includes("<Link") && !nezjisteno.includes("<a"));
overit(
  "návrat z detailu vede na kotvu v pozornosti",
  formular.includes('naKoleAdminCesta("sprava/pozornost")}#misto-${id}') &&
    detail.includes('navratZPozornosti={dotaz.navrat === "pozornost"}') &&
    seznam.includes('parametry.set("navrat", "pozornost")') &&
    seznam.includes("`misto-${radek.id}`"),
);
overit(
  "rámeček zdroje a ořez vodorovného posunu zůstávají",
  css.includes("min-height: 20px") &&
    css.includes("font-size: 0.875rem") &&
    css.includes("border: 1px solid #d5d1cb") &&
    css.includes("border-radius: 2px") &&
    css.includes("padding: 0 4px") &&
    css.includes("column-gap: 8px") &&
    css.slice(css.indexOf(".nk-pozornost-ukony {"), css.indexOf(".nk-misto-zdroje + .nk-pozornost-ukony")).includes("column-gap: 24px") &&
    css.slice(css.indexOf(".nk-pozornost-ukony {"), css.indexOf(".nk-misto-zdroje + .nk-pozornost-ukony")).includes("row-gap: 12px") &&
    css.slice(css.indexOf(".nk-misto-zdroje + .nk-pozornost-ukony {"), css.indexOf(".nk-pozornost-ukon {")).includes("margin-top: 12px") &&
    css.slice(css.indexOf(".nk-misto-zdroje {"), css.indexOf(".nk-misto-zdroj {")).includes("column-gap: 8px") &&
    css.slice(css.indexOf(".nk-misto-zdroje {"), css.indexOf(".nk-misto-zdroj {")).includes("row-gap: 8px") &&
    css.includes("inset: -4px") &&
    css.includes("margin: 4px 0") &&
    css.includes("background: transparent") &&
    layout.includes("overflow-x-hidden"),
);
overit(
  "výpočet důvodů se touto obrazovkou nemění",
  vypocet.includes("export function sestavitPozornost") &&
    !vypocet.includes("ulozit") &&
    !vypocet.includes("web-push"),
);

if (process.exitCode) {
  console.error("Zobrazení Pozornosti nesedí.");
  process.exit(process.exitCode);
}
console.log("Všechna ověření zobrazení Pozornosti prošla.");
