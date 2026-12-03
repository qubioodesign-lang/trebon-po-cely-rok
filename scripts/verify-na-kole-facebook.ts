/**
 * Ověření facebookové karty NA KOLE bez zápisu do úložiště.
 * Spuštění: npx tsx scripts/verify-na-kole-facebook.ts
 */
import { readFileSync } from "fs";
import { createRequire } from "module";
import { join } from "path";

const nodeRequire = createRequire(__filename);
const Module = nodeRequire("module") as {
  prototype: { require: (id: string) => unknown };
};
const puvodniRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === "server-only") return {};
  return puvodniRequire.apply(this, [id]);
};

const root = join(__dirname, "..");
let selhani = 0;

function overit(nazev: string, plati: boolean): void {
  if (!plati) {
    selhani += 1;
    console.error(`CHYBA  ${nazev}`);
    return;
  }
  console.log(`OK  ${nazev}`);
}

const puvodniToken = process.env.BLOB_READ_WRITE_TOKEN;
const puvodniStore = process.env.BLOB_STORE_ID;
process.env.BLOB_READ_WRITE_TOKEN = "test-bez-site";
delete process.env.BLOB_STORE_ID;

void (async () => {
  const {
    jeNaKoleFacebookFbk,
    NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD,
    sestavitNaKoleFacebookOdkaz,
    ulozitNaKoleFacebookNahled,
  } = await import("../src/lib/na-kole/facebook-nahled");

  const id = "01234567-89ab-cdef-0123-456789abcdef";
  const odkaz = sestavitNaKoleFacebookOdkaz(id.toUpperCase());
  overit(
    "odkaz vede na dnešní NA KOLE",
    odkaz === `${NA_KOLE_FACEBOOK_ODKAZ_ZAKLAD}?fbk=${id}` &&
      odkaz.startsWith("https://www.trebonpocelyrok.cz/na-kole?fbk=") &&
      !odkaz.includes("/brana"),
  );
  overit(
    "přijme jen úplné id karty",
    jeNaKoleFacebookFbk(id) && !jeNaKoleFacebookFbk("brana") && !jeNaKoleFacebookFbk(`${id}.jpg`),
  );

  async function odmitnout(
    nazev: string,
    soubor: File,
    konec: string,
  ): Promise<void> {
    try {
      await ulozitNaKoleFacebookNahled(soubor);
      overit(nazev, false);
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      overit(nazev, text.endsWith(konec) && text.includes("Odkaz nebyl vytvořen."));
    }
  }

  const prazdny = new File([new Uint8Array(8)], "prazdny.png", { type: "image/png" });
  const velky = new File([new Uint8Array(16)], "velky.jpg", { type: "image/jpeg" });
  Object.defineProperty(velky, "size", { value: 8 * 1024 * 1024 + 1 });

  await odmitnout("neúplný soubor odkaz nevytvoří", prazdny, "Odkaz nebyl vytvořen.");
  await odmitnout("soubor nad 8 MB odkaz nevytvoří", velky, "Odkaz nebyl vytvořen.");

  const logika = readFileSync(join(root, "src/lib/na-kole/facebook-nahled.ts"), "utf8");
  const stranka = readFileSync(join(root, "src/app/na-kole/page.tsx"), "utf8");
  const rozlozeni = readFileSync(join(root, "src/app/na-kole/layout.tsx"), "utf8");
  const plan = readFileSync(join(root, "docs/na-kole-realizacni-plan.md"), "utf8");
  const kulturni = readFileSync(join(root, "src/lib/brana/facebook-nahled.ts"), "utf8");
  overit(
    "zápis jde jen do veřejné karty testovacího úložiště",
    logika.includes("NA_KOLE_FACEBOOK_TESTOVACI_ULOZISTE") &&
      logika.includes('access: "public"') &&
      logika.includes('contentType: "image/jpeg"') &&
      logika.includes("allowOverwrite: false") &&
      logika.includes("overitSouborVerejne") &&
      logika.includes("na-kole-facebook/") &&
      !logika.includes("brana-facebook/") &&
      !logika.includes("ulozitBranaFacebookNahled") &&
      !logika.includes("na-kole/dokument.json") &&
      !logika.includes("na-kole/historie.json") &&
      !logika.includes("na-kole/zalohy"),
  );
  overit(
    "fbk mění jen náhled a stránka zůstává Dnes",
    stranka.includes("najitNaKoleFacebookNahled") &&
      stranka.includes('pohled="dnes"') &&
      !stranka.includes("analytika") &&
      rozlozeni.includes("index: false"),
  );
  overit(
    "plán vyžaduje praktické ověření před veřejným spuštěním",
    plan.includes(
      "Praktické ověření zápisu, veřejné dostupnosti obrázku a celého facebookového mechanismu je povinnou součástí závěrečné integrace před veřejným spuštěním.",
    ),
  );
  overit(
    "kulturní mechanismus zůstal na vlastní cestě",
    kulturni.includes("brana-facebook/") && kulturni.includes("https://www.trebonpocelyrok.cz/brana"),
  );

  if (puvodniToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = puvodniToken;
  if (puvodniStore === undefined) delete process.env.BLOB_STORE_ID;
  else process.env.BLOB_STORE_ID = puvodniStore;

  if (selhani > 0) {
    console.error(`Ověření Facebooku selhalo: ${selhani}`);
    process.exit(1);
  }
  console.log("Všechna ověření Facebooku prošla.");
})();
