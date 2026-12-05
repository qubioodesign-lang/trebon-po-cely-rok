import { readFileSync } from "node:fs";
import { join } from "node:path";
import { nahodnyKlic } from "../src/lib/na-kole/spoluprace/nahoda";
import {
  nazevPlatnehoOdkazu,
  podkladyZCteni,
} from "../src/lib/na-kole/spoluprace/rozliseni";
import { prazdnaSpoluprace, type SpolupraceDokument, type SpolupraceOdkaz } from "../src/lib/na-kole/spoluprace/typy";
import {
  CESTY_COOKIE_ZASTAVKY,
  ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND,
  hlavickyPametiZastavky,
  hlavickyZapomenutiZastavky,
  podepsatIdentifikator,
  precistPodepsanyIdentifikator,
  overitZobrazeni,
  potvrzeniZobrazeni,
  rozhodnoutOdeslani,
  rozhodnoutOtevreni,
  rozhodnoutZobrazeni,
  sestavitPresmerovaniVzkazu,
} from "../src/lib/na-kole/vzkaz-identifikace";
import { udajePlatnehoOdkazu } from "../src/lib/na-kole/spoluprace/rozliseni";

const TAJEMSTVI = new TextEncoder().encode("fiktivni-tajemstvi-vzkazu-nejmene-32");
const JINE_TAJEMSTVI = new TextEncoder().encode("jine-fiktivni-tajemstvi-vzkazu-32xx");

function overit(nazev: string, podminka: boolean): void {
  if (!podminka) {
    console.error(`SELHALO  ${nazev}`);
    process.exitCode = 1;
    return;
  }
  console.log(`OK  ${nazev}`);
}

function odkaz(identifikator: string, generace: string, stav: "platny" | "neplatny"): SpolupraceOdkaz {
  return {
    identifikator,
    generace,
    stav,
    vytvoreno: "2020-01-01T00:00:00.000Z",
    zruseno: stav === "neplatny" ? "2020-02-01T00:00:00.000Z" : null,
  };
}

function dokument(mistoId: string, generace: string, polozka: SpolupraceOdkaz): SpolupraceDokument {
  return {
    verze: 1,
    zaznamy: [
      {
        mistoId,
        generace,
        telefon: null,
        poznamka: null,
        overeniKontaktu: null,
        odkazy: [polozka],
      },
    ],
  };
}

function cookieObsahuje(hlavicky: readonly string[], cast: string): boolean {
  return hlavicky.every((hlavicka) => hlavicka.includes(cast));
}

async function hlavni(): Promise<void> {
  const mistoId = "fiktivni-zastavka";
  const generace = nahodnyKlic();
  const identifikator = nahodnyKlic();
  const stary = nahodnyKlic();
  const podvrh = nahodnyKlic();
  const zaznam = dokument(mistoId, generace, odkaz(identifikator, generace, "platny"));
  const mista = [{ id: mistoId, nazev: "Fiktivní hájenka" }];

  const platny = nazevPlatnehoOdkazu(zaznam, identifikator, mista);
  overit(
    "platný odkaz vrátí aktuální název a staré datum ho neomezuje",
    platny.stav === "platny" && platny.nazev === "Fiktivní hájenka",
  );
  const prejmenovano = nazevPlatnehoOdkazu(zaznam, identifikator, [
    { id: mistoId, nazev: "Fiktivní hájenka u hráze" },
  ]);
  overit(
    "přejmenování zastávky ukáže nový název",
    prejmenovano.stav === "platny" && prejmenovano.nazev === "Fiktivní hájenka u hráze",
  );
  overit(
    "zneplatněný odkaz název nevrátí",
    nazevPlatnehoOdkazu(dokument(mistoId, generace, odkaz(identifikator, generace, "neplatny")), identifikator, mista)
      .stav === "neplatny",
  );
  overit(
    "stará generace název nevrátí",
    nazevPlatnehoOdkazu(dokument(mistoId, nahodnyKlic(), odkaz(identifikator, generace, "platny")), identifikator, mista)
      .stav === "neplatny",
  );
  overit(
    "chybějící zastávka název nevrátí",
    nazevPlatnehoOdkazu(zaznam, identifikator, []).stav === "neplatny",
  );
  overit(
    "nečitelný dokument ověření zastaví a prázdný dokument odkaz nepotvrdí",
    podkladyZCteni("nedostupne", null, "platny", mista).stav === "nedostupne" &&
      podkladyZCteni("neplatny", null, "platny", mista).stav === "nedostupne" &&
      podkladyZCteni("neexistuje", null, "neexistuje", []).stav === "pripraveno" &&
      nazevPlatnehoOdkazu(prazdnaSpoluprace(), identifikator, mista).stav === "neplatny",
  );

  const token = await podepsatIdentifikator(identifikator, TAJEMSTVI);
  const precteny = await precistPodepsanyIdentifikator(token, TAJEMSTVI);
  const poskozeny = `${token.slice(0, -4)}abcd`;
  overit(
    "paměť podrží jen podepsaný identifikátor a podvrh odmítne",
    precteny === identifikator &&
      (await precistPodepsanyIdentifikator(token, JINE_TAJEMSTVI)) === null &&
      (await precistPodepsanyIdentifikator(poskozeny, TAJEMSTVI)) === null &&
      (await precistPodepsanyIdentifikator(podvrh, TAJEMSTVI)) === null,
  );

  const pamet = hlavickyPametiZastavky(token, true);
  const zapomenuti = hlavickyZapomenutiZastavky(true);
  overit(
    "cookie je HttpOnly, Secure a SameSite Lax na obou potřebných cestách",
    pamet.length === 2 &&
      CESTY_COOKIE_ZASTAVKY.every((cesta) => pamet.some((hlavicka) => hlavicka.includes(`Path=${cesta}`))) &&
      cookieObsahuje(pamet, "HttpOnly") &&
      cookieObsahuje(pamet, "Secure") &&
      cookieObsahuje(pamet, "SameSite=Lax") &&
      cookieObsahuje(pamet, `Max-Age=${ZIVOTNOST_PAMETI_ZASTAVKY_SEKUND}`) &&
      !pamet.some((hlavicka) => hlavicka.includes("Path=/;")) &&
      !pamet.some((hlavicka) => hlavicka.includes("Path=/na-kole")) &&
      zapomenuti.length === 2 &&
      cookieObsahuje(zapomenuti, "Max-Age=0") &&
      zapomenuti.every((hlavicka) => !hlavicka.includes(identifikator)),
  );

  const presmerovani = sestavitPresmerovaniVzkazu("https://nahled.example", identifikator, pamet);
  const zapomenute = sestavitPresmerovaniVzkazu("https://nahled.example", identifikator, zapomenuti);
  overit(
    "přesměrování odstraní identifikátor z adresy a zakáže sdílenou cache i Referer",
    presmerovani.location === "https://nahled.example/brana/vzkaz" &&
      !presmerovani.location.includes(identifikator) &&
      !presmerovani.location.includes(token) &&
      presmerovani.headers["Cache-Control"] === "private, no-store" &&
      presmerovani.headers["Referrer-Policy"] === "no-referrer" &&
      rozhodnoutOtevreni("platny") === "nastavit" &&
      rozhodnoutOtevreni("neplatny") === "smazat" &&
      rozhodnoutOtevreni("nedostupne") === "smazat" &&
      zapomenute.cookies.every((cookie) => !cookie.includes(token)),
  );
  overit(
    "neplatný odkaz a neplatná cookie neobnoví dřívější zastávku",
    rozhodnoutZobrazeni({ stav: "neplatna" }).nazev === null &&
      rozhodnoutZobrazeni({ stav: "neplatna" }).smazat &&
      rozhodnoutZobrazeni({ stav: "zadna" }).nazev === null &&
      !rozhodnoutZobrazeni({ stav: "zadna" }).smazat &&
      rozhodnoutZobrazeni({
        stav: "platna",
        nazev: "Fiktivní hájenka",
        mistoId,
        generace,
      }).nazev === "Fiktivní hájenka",
  );

  const bezPameti = rozhodnoutOdeslani({ ocekavaIdentifikaci: false, cookie: { stav: "zadna" } });
  const platnaPamet = rozhodnoutOdeslani({
    ocekavaIdentifikaci: true,
    cookie: { stav: "platna", nazev: "Fiktivní hájenka", mistoId, generace },
  });
  const odpadla = rozhodnoutOdeslani({ ocekavaIdentifikaci: true, cookie: { stav: "neplatna" } });
  const podvrzena = rozhodnoutOdeslani({ ocekavaIdentifikaci: false, cookie: { stav: "neplatna" } });
  const neoverena = rozhodnoutOdeslani({ ocekavaIdentifikaci: false, cookie: { stav: "nedostupne" } });
  const potichuPlatna = rozhodnoutOdeslani({
    ocekavaIdentifikaci: false,
    cookie: { stav: "platna", nazev: "Fiktivní hájenka", mistoId, generace },
  });
  const cookieZastavky = {
    stav: "platna" as const,
    nazev: "Fiktivní hájenka",
    mistoId,
    generace,
  };
  const potvrzeni = potvrzeniZobrazeni(mistoId, generace, cookieZastavky.nazev, TAJEMSTVI);
  const zobrazeni = overitZobrazeni(cookieZastavky, cookieZastavky.nazev, potvrzeni, TAJEMSTVI);
  const shoda = rozhodnoutOdeslani({
    ocekavaIdentifikaci: true,
    cookie: cookieZastavky,
    zobrazeni,
  });
  const jineJmeno = rozhodnoutOdeslani({
    ocekavaIdentifikaci: true,
    cookie: { ...cookieZastavky, nazev: "Jiná hájenka" },
    zobrazeni: overitZobrazeni(
      { ...cookieZastavky, nazev: "Jiná hájenka" },
      cookieZastavky.nazev,
      potvrzeni,
      TAJEMSTVI,
    ),
  });
  const jineMisto = rozhodnoutOdeslani({
    ocekavaIdentifikaci: true,
    cookie: { ...cookieZastavky, mistoId: "jina-hajenka" },
    zobrazeni: overitZobrazeni(
      { ...cookieZastavky, mistoId: "jina-hajenka" },
      cookieZastavky.nazev,
      potvrzeni,
      TAJEMSTVI,
    ),
  });
  const jinaGenerace = rozhodnoutOdeslani({
    ocekavaIdentifikaci: true,
    cookie: { ...cookieZastavky, generace: nahodnyKlic() },
    zobrazeni: overitZobrazeni(
      { ...cookieZastavky, generace: nahodnyKlic() },
      cookieZastavky.nazev,
      potvrzeni,
      TAJEMSTVI,
    ),
  });
  const udaje = udajePlatnehoOdkazu(zaznam, identifikator, mista);
  overit(
    "běžný vzkaz zůstane anonymní a identifikovaný se neuloží jako veřejný",
    bezPameti.stav === "anonymni" &&
      !bezPameti.smazat &&
      platnaPamet.stav === "odmitnout" &&
      platnaPamet.hlaseni &&
      odpadla.stav === "odmitnout" &&
      odpadla.smazat &&
      podvrzena.stav === "anonymni" &&
      podvrzena.smazat &&
      neoverena.stav === "odmitnout" &&
      potichuPlatna.stav === "odmitnout" &&
      shoda.stav === "ulozit" &&
      jineJmeno.stav === "odmitnout" &&
      jineMisto.stav === "odmitnout" &&
      jinaGenerace.stav === "odmitnout" &&
      potvrzeni !== null &&
      !potvrzeni.includes(identifikator) &&
      udaje.stav === "platny" &&
      udaje.mistoId === mistoId &&
      udaje.generace === generace &&
      !("identifikator" in udaje),
  );

  const koren = join(import.meta.dirname, "..");
  const formular = readFileSync(join(koren, "src/components/brana/vzkaz/BranaVzkazFormular.tsx"), "utf8");
  const api = readFileSync(join(koren, "src/app/api/brana/vzkaz/route.ts"), "utf8");
  const cesta = readFileSync(
    join(koren, "src/app/na-kole/pro-provozovatele/[identifikator]/route.ts"),
    "utf8",
  );
  const stranka = readFileSync(join(koren, "src/app/brana/vzkaz/page.tsx"), "utf8");
  const konfigurace = readFileSync(join(koren, "next.config.ts"), "utf8");
  const sit = readFileSync(join(koren, "src/lib/na-kole/spoluprace/sit.ts"), "utf8");
  const teloCteni = sit.slice(
    sit.indexOf("export async function nacistPodkladyOdkazu"),
    sit.indexOf("export async function nacistSpolupraciProSpravu"),
  );
  overit(
    "běžný formulář zůstává a název je jen text pod nadpisem",
    formular.includes("Nechte vzkaz BRÁNĚ") &&
      formular.includes('className="brana-vzkaz-nadpis mb-8 text-sm font-light tracking-wide"') &&
      formular.includes("Odeslat vzkaz") &&
      formular.includes("BranaVzkazPotvrzeniListek") &&
      formular.includes("BRANA_MAX_DELKA_VZKAZU") &&
      formular.includes("{ text: vycisteny }") &&
      formular.includes("identifikace: true") &&
      formular.includes("{nazevZastavky}") &&
      !formular.includes("Pro provozovatele") &&
      !formular.includes("nk-zastavka") &&
      !formular.includes("na-kole/spoluprace") &&
      !formular.includes("console."),
  );
  const odmitnuti = api.indexOf('odeslani.stav === "odmitnout"');
  const soukrome = api.indexOf("await ulozitPrijatyVzkaz");
  const nepotvrzeno = api.indexOf('vysledek.stav !== "potvrzeno"');
  const nove = api.indexOf("vysledek.nove");
  const notifikace = api.indexOf("await odeslatUpozorneniNaNovyVzkaz");
  const verejne = api.indexOf("await pridatBranaVzkaz");
  overit(
    "identifikovaný vzkaz se potvrdí před upozorněním a neshoda nejde do veřejné schránky",
    !api.includes("na-kole/spoluprace") &&
      !api.includes("na-kole/uloziste") &&
      !api.includes("console.log") &&
      odmitnuti < soukrome &&
      soukrome < nepotvrzeno &&
      nepotvrzeno < nove &&
      nove < notifikace &&
      notifikace < verejne &&
      api.indexOf("await odeslatUpozorneniNaNovyVzkaz", notifikace + 1) > verejne &&
      api.includes("odeslatUpozorneniNaNovyVzkaz()") &&
      api.includes("uspech: true") &&
      api.includes('stav: "neulozeno"'),
  );
  overit(
    "odkaz se ověří na serveru a stránka nebere identifikátor z adresy vzkazu",
    cesta.includes("pripravitOtevreniOdkazu") &&
      cesta.includes("303") &&
      cesta.includes("Referrer-Policy") &&
      cesta.includes("Cache-Control") &&
      !cesta.includes("console.") &&
      stranka.includes("nazevZastavkyProVzkaz") &&
      !stranka.includes("identifikator") &&
      !stranka.includes("na-kole/uloziste") &&
      konfigurace.includes('source: "/brana/vzkaz"') &&
      konfigurace.includes("private, no-store") &&
      konfigurace.includes('source: "/na-kole/pro-provozovatele/:identifikator"') &&
      konfigurace.includes("no-referrer") &&
      teloCteni.includes("nacistSpolupraci") &&
      teloCteni.includes("nacistUlozenyNaKoleDokument") &&
      !teloCteni.includes("jenProSpravce") &&
      !teloCteni.includes("ulozit"),
  );
  overit(
    "starý identifikátor se do přesměrování nevrací",
    !zapomenute.location.includes(stary) && !presmerovani.location.includes(stary),
  );

  if (process.exitCode) {
    console.error("Identifikace vzkazu NA KOLE: ověření selhalo.");
    return;
  }
  console.log("Identifikace vzkazu NA KOLE: vše prošlo.");
}

hlavni().catch(() => {
  console.error("Identifikace vzkazu NA KOLE: ověření selhalo.");
  process.exitCode = 1;
});
