import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BRANA_VZKAZ_BLOB_PREFIX, pristupAnonymnihoVzkazu } from "../src/lib/brana/vzkaz/konstanty";
import { nahodnyKlic } from "../src/lib/na-kole/spoluprace/nahoda";
import {
  HLASKA_ANONYMNI_NEDOSTUPNE,
  HLASKA_OVERENI_ZASTAVEK,
  HLASKA_ZASTAVKY_NEDOSTUPNE,
  HLASKA_ZASTAVKY_NEUPLNE,
  PREFIX_VZKAZU_ZASTAVEK,
  VETA_INDIVIDUALNIHO_ODKAZU,
  cestaVzkazuZastavky,
  cteniZVysledkuGet,
  dokoncitZapisVzkazu,
  hlaseniSchranky,
  maSeOdeslatUpozorneni,
  odkazNaUpravuProvozu,
  parsovatVzkazZastavky,
  radekZustavaPoSmazani,
  serializovatVzkazZastavky,
  sestavitVzkaz,
  sloucitSchranku,
  type CteniVzkazu,
  type IdentifikovanyVzkaz,
  type PokusZapisu,
} from "../src/lib/na-kole/vzkazy/zprava";

function overit(nazev: string, podminka: boolean): void {
  if (!podminka) {
    console.error(`SELHALO  ${nazev}`);
    process.exitCode = 1;
    return;
  }
  console.log(`OK  ${nazev}`);
}

function navrh(text: string, id = "11111111-1111-4111-8111-111111111111"): IdentifikovanyVzkaz {
  const vzkaz = sestavitVzkaz({
    id,
    text,
    mistoId: "fiktivni-hajenka",
    generace: GENERACE,
    nazev: "Fiktivní hájenka",
    vytvoreno: "2026-12-05T12:00:00.000Z",
  });
  if (!vzkaz) throw new Error("Fiktivní vzkaz nejde sestavit.");
  return vzkaz;
}

const GENERACE = nahodnyKlic();
const JINA_GENERACE = nahodnyKlic();
const ODKAZ = nahodnyKlic();
const TELEFON = "+420777000111";

function pamet(pocatek: IdentifikovanyVzkaz[] = []) {
  const soubory = new Map(pocatek.map((vzkaz) => [vzkaz.id, vzkaz]));
  return {
    soubory,
    io(zalozit: (vzkaz: IdentifikovanyVzkaz) => Promise<PokusZapisu> | PokusZapisu) {
      return {
        async nacist(id: string): Promise<CteniVzkazu> {
          const vzkaz = soubory.get(id);
          return vzkaz ? { stav: "je", vzkaz } : { stav: "chybi" };
        },
        zalozit: async (vzkaz: IdentifikovanyVzkaz) => zalozit(vzkaz),
      };
    },
  };
}

async function hlavni(): Promise<void> {
  const prvni = navrh("Dnes zavřeno.");
  const telo = serializovatVzkazZastavky(prvni);
  const precteny = parsovatVzkazZastavky(telo);
  overit(
    "soukromý vzkaz má jen dohodnutá pole a neobsahuje kontakt ani odkaz",
    precteny !== null &&
      precteny.puvod === "individualni-odkaz" &&
      precteny.generace === GENERACE &&
      !telo.includes(TELEFON) &&
      !telo.includes(ODKAZ) &&
      !telo.includes("poznamka") &&
      parsovatVzkazZastavky(JSON.stringify({ ...prvni, telefon: TELEFON })) === null &&
      parsovatVzkazZastavky(JSON.stringify({ ...prvni, identifikator: ODKAZ })) === null &&
      cestaVzkazuZastavky(prvni.id) === `${PREFIX_VZKAZU_ZASTAVEK}${prvni.id}.json` &&
      !PREFIX_VZKAZU_ZASTAVEK.startsWith("data/brana-vzkazy"),
  );

  const ulozeno = pamet();
  let odeslano = 0;
  const nejasne = await dokoncitZapisVzkazu(
    prvni,
    ulozeno.io((vzkaz) => {
      ulozeno.soubory.set(vzkaz.id, vzkaz);
      return "nejasne";
    }),
  );
  if (maSeOdeslatUpozorneni(nejasne)) odeslano += 1;
  const opakovani = await dokoncitZapisVzkazu(
    { ...prvni, vytvoreno: "2026-12-05T12:05:00.000Z" },
    ulozeno.io(() => {
      throw new Error("Druhý zápis se nemá volat.");
    }),
  );
  if (maSeOdeslatUpozorneni(opakovani)) odeslano += 1;
  overit(
    "nejasný zápis při opakování nevytvoří druhý vzkaz ani druhé upozornění",
    nejasne.stav === "potvrzeno" &&
      nejasne.nove &&
      opakovani.stav === "potvrzeno" &&
      !opakovani.nove &&
      ulozeno.soubory.size === 1 &&
      odeslano === 1,
  );

  const konflikt = await dokoncitZapisVzkazu(
    navrh("Jiný text."),
    ulozeno.io(() => "zalozeno"),
  );
  overit(
    "stejné id s jiným textem se nepřepíše",
    konflikt.stav === "odmitnuto" && ulozeno.soubory.get(prvni.id)?.text === "Dnes zavřeno.",
  );

  const ztracene = pamet();
  const nezapsane = await dokoncitZapisVzkazu(
    prvni,
    ztracene.io(() => "nejasne"),
  );
  overit(
    "nejasný zápis bez souboru úspěch nepředstírá a upozornění neodešle",
    nezapsane.stav === "nepotvrzeno" && !maSeOdeslatUpozorneni(nezapsane) && ztracene.soubory.size === 0,
  );

  const souboryBlobu = new Map<string, IdentifikovanyVzkaz>();
  const veta = navrh("Dnes máme otevřeno.", "22222222-2222-4222-8222-222222222222");
  let vzniku = 0;
  const blobIo = {
    async nacist(id: string): Promise<CteniVzkazu> {
      const nalezeny = souboryBlobu.get(id) ?? null;
      const vysledek = nalezeny
        ? {
            stream: new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(new TextEncoder().encode(serializovatVzkazZastavky(nalezeny)));
                controller.close();
              },
            }),
          }
        : null;
      if (cteniZVysledkuGet(vysledek) === "chybi") return { stav: "chybi" };
      if (cteniZVysledkuGet(vysledek) !== "telo" || !vysledek?.stream) return { stav: "nedostupne" };
      const vzkaz = parsovatVzkazZastavky(await new Response(vysledek.stream).text());
      if (!vzkaz || vzkaz.id !== id) return { stav: "cizi" };
      return { stav: "je", vzkaz };
    },
    async zalozit(vzkaz: IdentifikovanyVzkaz): Promise<PokusZapisu> {
      if (souboryBlobu.has(vzkaz.id)) return "uzJe";
      souboryBlobu.set(vzkaz.id, vzkaz);
      vzniku += 1;
      return "zalozeno";
    },
  };
  const zalozeni = await dokoncitZapisVzkazu(veta, blobIo);
  const opakovane = await dokoncitZapisVzkazu({ ...veta, vytvoreno: "2026-12-05T12:09:00.000Z" }, blobIo);
  const vypadek = new Map<string, IdentifikovanyVzkaz>();
  const bezCteni = await dokoncitZapisVzkazu(veta, {
    async nacist() {
      return { stav: "nedostupne" };
    },
    async zalozit(vzkaz) {
      vypadek.set(vzkaz.id, vzkaz);
      return "zalozeno";
    },
  });
  overit(
    "chybějící soubor z get() null se založí jednou a opakování nevytvoří druhý",
    cteniZVysledkuGet(null) === "chybi" &&
      cteniZVysledkuGet({ stream: null }) === "nedostupne" &&
      zalozeni.stav === "potvrzeno" &&
      zalozeni.nove &&
      opakovane.stav === "potvrzeno" &&
      !opakovane.nove &&
      souboryBlobu.size === 1 &&
      vzniku === 1 &&
      bezCteni.stav === "nepotvrzeno" &&
      vypadek.size === 0,
  );

  const mista = [{ id: "fiktivni-hajenka" }];
  const zaznamy = [{ mistoId: "fiktivni-hajenka", generace: GENERACE }];
  const odkaz = odkazNaUpravuProvozu(prvni.mistoId, prvni.generace, mista, zaznamy);
  overit(
    "úprava provozu je jen u existující zastávky stejné generace",
    odkaz === "/na-kole/admin/sprava/mista/fiktivni-hajenka?cast=provoz" &&
      odkazNaUpravuProvozu(prvni.mistoId, JINA_GENERACE, mista, zaznamy) === null &&
      odkazNaUpravuProvozu(prvni.mistoId, GENERACE, [], zaznamy) === null &&
      odkazNaUpravuProvozu("jina-hajenka", GENERACE, mista, zaznamy) === null,
  );

  const schranka = sloucitSchranku(
    [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", text: "Anonymní.", vytvoreno: "2026-12-05T10:00:00.000Z" }],
    [
      {
        id: prvni.id,
        text: prvni.text,
        vytvoreno: "2026-12-05T12:00:00.000Z",
        nazev: prvni.nazev,
        uprava: odkaz,
      },
    ],
  );
  overit(
    "společná schránka řadí vzkazy a anonymní řádek nemění",
    schranka[0]?.typ === "identifikovany" &&
      schranka[0].nazev === "Fiktivní hájenka" &&
      schranka[1]?.typ === "anonymni" &&
      schranka[1].text === "Anonymní." &&
      !("nazev" in schranka[1]),
  );

  const chybiZastavky = hlaseniSchranky({
    anonymni: "nacteno",
    zastavky: "nedostupne",
    overeni: "nacteno",
    maVzkazyZastavek: false,
  });
  const neuplne = hlaseniSchranky({
    anonymni: "nedostupne",
    zastavky: "neuplne",
    overeni: "nedostupne",
    maVzkazyZastavek: true,
  });
  overit(
    "neúplné načtení schránky zůstane viditelné a druhý zdroj nesmaže",
    chybiZastavky === HLASKA_ZASTAVKY_NEDOSTUPNE &&
      neuplne?.includes(HLASKA_ANONYMNI_NEDOSTUPNE) === true &&
      neuplne.includes(HLASKA_ZASTAVKY_NEUPLNE) &&
      neuplne.includes(HLASKA_OVERENI_ZASTAVEK) &&
      hlaseniSchranky({
        anonymni: "nacteno",
        zastavky: "nacteno",
        overeni: "nacteno",
        maVzkazyZastavek: true,
      }) === null &&
      hlaseniSchranky({
        anonymni: "nacteno",
        zastavky: "nacteno",
        overeni: "nacteno",
        maVzkazyZastavek: false,
      }) === null,
  );

  const verejne = new Map([["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Anonymní."]]);
  const soukrome = new Map([[prvni.id, prvni.text]]);
  verejne.delete("neni-ve-verejne-schrance");
  overit(
    "mazání jednoho typu nesahe na druhý a selhání řádek nechá",
    verejne.size === 1 &&
      soukrome.size === 1 &&
      !radekZustavaPoSmazani("smazano") &&
      !radekZustavaPoSmazani("chybi") &&
      radekZustavaPoSmazani("selhalo"),
  );

  const idAnonymni = "33333333-3333-4333-8333-333333333333";
  const textAnonymni = "Dobrý den z návštěvy.";
  const cestaAnonymni = `${BRANA_VZKAZ_BLOB_PREFIX}${idAnonymni}.json`;
  const soubory = new Map<string, { pristup: "public" | "private"; text: string }>();
  const zapsat = (testovaciBeh: boolean) => {
    const pristup = pristupAnonymnihoVzkazu(testovaciBeh);
    soubory.set(cestaAnonymni, { pristup, text: textAnonymni });
    return pristup;
  };
  const precist = (pristup: "public" | "private") => {
    const soubor = soubory.get(cestaAnonymni);
    if (!soubor || soubor.pristup !== pristup) return null;
    return soubor.text;
  };
  const pristupTestu = zapsat(true);
  const precteno = precist(pristupAnonymnihoVzkazu(true));
  const cteniVerejne = precist("public");
  const zobrazeno = sloucitSchranku(
    precteno ? [{ id: idAnonymni, text: precteno, vytvoreno: "2026-12-05T18:20:00.000Z" }] : [],
    [],
  );
  const smazano = soubory.delete(cestaAnonymni);
  overit(
    "v testu je anonymní vzkaz soukromý a v produkci zůstává veřejný",
    pristupAnonymnihoVzkazu(true) === "private" &&
      pristupAnonymnihoVzkazu(false) === "public" &&
      pristupTestu === "private" &&
      cestaAnonymni.startsWith("data/brana-vzkazy/") &&
      precteno === textAnonymni &&
      cteniVerejne === null &&
      zobrazeno.length === 1 &&
      zobrazeno[0]?.typ === "anonymni" &&
      zobrazeno[0]?.text === textAnonymni &&
      smazano &&
      soubory.size === 0,
  );

  const koren = join(import.meta.dirname, "..");
  const sit = readFileSync(join(koren, "src/lib/na-kole/vzkazy/sit.ts"), "utf8");
  const ulozisteAnonymni = readFileSync(join(koren, "src/lib/brana/vzkaz/uloziste.ts"), "utf8");
  const pojistkaBlob = readFileSync(join(koren, "src/lib/na-kole/pojistka-blob.ts"), "utf8");
  const teloNacteni = sit.slice(sit.indexOf("async function nacistJeden"), sit.indexOf("async function zalozit"));
  const formular = readFileSync(join(koren, "src/components/brana/vzkaz/BranaVzkazFormular.tsx"), "utf8");
  const schrankaUi = readFileSync(join(koren, "src/components/brana/admin/BranaAdminVzkazy.tsx"), "utf8");
  const akce = readFileSync(join(koren, "src/app/brana/admin/actions.ts"), "utf8");
  const teloAkce = akce.slice(akce.indexOf("export async function smazatIdentifikovanyVzkazAkce"));
  const pojistka = readFileSync(join(koren, "src/lib/brana/admin/env-blob-brana-admin.ts"), "utf8");
  const upozorneni = readFileSync(join(koren, "src/lib/brana/vzkaz/upozorneni-po-ulozeni.ts"), "utf8");
  const predSit = (cast: string, volani: string) => {
    const volby = cast.indexOf("volbyVzkazu()");
    const sitVolani = cast.indexOf(volani);
    return volby >= 0 && sitVolani > volby;
  };
  const teloZapisu = sit.slice(sit.indexOf("async function zalozit"), sit.indexOf("export async function ulozitPrijatyVzkaz"));
  const teloSeznamu = sit.slice(
    sit.indexOf("export async function nacistIdentifikovaneVzkazy"),
    sit.indexOf("export async function smazatIdentifikovanyVzkaz"),
  );
  const teloSmazani = sit.slice(sit.indexOf("export async function smazatIdentifikovanyVzkaz"));
  const teloUlozeni = sit.slice(
    sit.indexOf("export async function ulozitPrijatyVzkaz"),
    sit.indexOf("export async function nacistIdentifikovaneVzkazy"),
  );
  overit(
    "identifikovaný vzkaz jde jen přes soukromé úložiště NA KOLE a kulturní úložiště nevolá",
    predSit(teloNacteni, "get(") &&
      predSit(teloZapisu, "put(") &&
      predSit(teloSeznamu, "list(") &&
      predSit(teloSmazani, "del(") &&
      predSit(teloUlozeni, "dokoncitZapisVzkazu") &&
      sit.includes("volbySoukromehoUlozisteNaKole()") &&
      !sit.includes("jeNaKoleTestovaciBeh") &&
      !sit.includes("BLOB_READ_WRITE_TOKEN") &&
      !sit.includes("NA_KOLE_PROD_") &&
      !sit.includes("volbyVerejnehoUlozisteFacebookNaKole") &&
      teloNacteni.includes('cteniZVysledkuGet(vysledek) === "chybi"') &&
      teloNacteni.includes('return { stav: "nedostupne" }') &&
      teloNacteni.includes("BlobNotFoundError") &&
      sit.includes('access: "private"') &&
      sit.includes("allowOverwrite: false") &&
      sit.includes("useCache: false") &&
      sit.includes("PREFIX_VZKAZU_ZASTAVEK") &&
      !sit.includes("data/brana-vzkazy") &&
      !sit.includes("na-kole/spoluprace.json") &&
      !sit.includes("na-kole/dokument.json") &&
      !sit.includes("na-kole/uloziste") &&
      !sit.includes(TELEFON) &&
      formular.includes("idProStejnyText") &&
      formular.indexOf('stav === "neulozeno"') < formular.indexOf('setStav("uspech")') &&
      formular.includes("Vzkaz se neuložil. Nic se neodeslalo.") &&
      VETA_INDIVIDUALNIHO_ODKAZU === "Vzkaz prostřednictvím individuálního odkazu" &&
      schrankaUi.includes("{VETA_INDIVIDUALNIHO_ODKAZU}") &&
      schrankaUi.includes("Upravit provoz") &&
      schrankaUi.includes("smazatBranaVzkazAkce") &&
      schrankaUi.includes("smazatIdentifikovanyVzkazAkce") &&
      schrankaUi.includes('vzkaz.typ === "anonymni"') &&
      teloAkce.includes("smazatIdentifikovanyVzkaz") &&
      !teloAkce.includes("smazatBranaVzkazSoubor") &&
      pojistka.includes("uplatnitPojistkuVolby") &&
      upozorneni.includes('title: "BRÁNA"') &&
      upozorneni.includes('body: "Vzkaz"') &&
      ulozisteAnonymni.split("pristupAnonymnihoVzkazu(jeNaKoleTestovaciBeh())").length - 1 === 2 &&
      ulozisteAnonymni.includes("BRANA_VZKAZ_BLOB_PREFIX") &&
      ulozisteAnonymni.includes("await del(cestaBlobProId(id), volby)") &&
      !ulozisteAnonymni.includes('access: "public"') &&
      !ulozisteAnonymni.includes('access: "private"') &&
      !pojistkaBlob.includes("pristupAnonymnihoVzkazu") &&
      !pojistkaBlob.includes("data/brana-vzkazy") &&
      !sit.includes("pristupAnonymnihoVzkazu") &&
      !formular.includes("pristupAnonymnihoVzkazu") &&
      !upozorneni.includes("pristupAnonymnihoVzkazu"),
  );

  if (process.exitCode) {
    console.error("Schránka vzkazů NA KOLE: ověření selhalo.");
    return;
  }
  console.log("Schránka vzkazů NA KOLE: vše prošlo.");
}

hlavni().catch((error: unknown) => {
  console.error("Schránka vzkazů NA KOLE: ověření selhalo.", error instanceof Error ? error.message : "");
  process.exitCode = 1;
});
