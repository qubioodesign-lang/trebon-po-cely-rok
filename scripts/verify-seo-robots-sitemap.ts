/**
 * Lokální seznamy sitemap a robots podle hostitele. Bez sítě a bez zápisu.
 * Spuštění: npx tsx scripts/verify-seo-robots-sitemap.ts
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SEO_CESTY_BRANA,
  SEO_CESTY_WWW,
  SEO_HOST_BRANA,
  SEO_HOST_WWW,
  SEO_ROBOTS_POVOLENA_CESTA,
  SEO_ROBOTS_ZAKAZY,
  druhSeoHostitele,
  robotsProHost,
  urlSitemapProHost,
} from "../src/lib/seo-verejne-adresy";

let selhalo = 0;

function assert(ok: boolean, popis: string): void {
  if (ok) {
    console.log(`OK  ${popis}`);
    return;
  }
  selhalo += 1;
  console.error(`FAIL ${popis}`);
}

function stejne(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((polozka, index) => polozka === b[index]);
}

function jakoPole(hodnota: string | string[] | undefined): string[] {
  if (!hodnota) {
    return [];
  }
  return Array.isArray(hodnota) ? hodnota : [hodnota];
}

/** Nejdelší shoda. Při stejné délce vyhrává Allow. */
function robotiZakazuji(cesta: string, host: string): boolean {
  const rules = robotsProHost(host).rules;
  const pravidlo = Array.isArray(rules) ? rules[0] : rules;
  const povozeni = jakoPole(pravidlo?.allow);
  const zakazy = jakoPole(pravidlo?.disallow);
  let nejdelsi = -1;
  let zakazano = false;
  for (const povoleno of povozeni) {
    if (cesta.startsWith(povoleno) && povoleno.length >= nejdelsi) {
      nejdelsi = povoleno.length;
      zakazano = false;
    }
  }
  for (const zakaz of zakazy) {
    if (cesta.startsWith(zakaz) && zakaz.length > nejdelsi) {
      nejdelsi = zakaz.length;
      zakazano = true;
    }
  }
  return zakazano;
}

function vProstredi(
  prostredi: Record<string, string | undefined>,
  telo: () => void,
): void {
  const puvodni = new Map<string, string | undefined>();
  for (const klic of Object.keys(prostredi)) {
    puvodni.set(klic, process.env[klic]);
    const hodnota = prostredi[klic];
    if (hodnota === undefined) delete process.env[klic];
    else process.env[klic] = hodnota;
  }
  try {
    telo();
  } finally {
    for (const [klic, hodnota] of puvodni) {
      if (hodnota === undefined) delete process.env[klic];
      else process.env[klic] = hodnota;
    }
  }
}

const WWW = `https://${SEO_HOST_WWW}`;
const BRANA = `https://${SEO_HOST_BRANA}`;
const absolutni = (cesty: readonly string[]) =>
  cesty.map((cesta) => (cesta === "/" ? `${BRANA}/` : `${BRANA}${cesta}`));

const sitemapWww = urlSitemapProHost(SEO_HOST_WWW);
let sitemapBrana: string[] = [];
vProstredi({ VERCEL_ENV: undefined, VERCEL_GIT_COMMIT_REF: undefined }, () => {
  sitemapBrana = urlSitemapProHost(SEO_HOST_BRANA);
  assert(
    stejne(sitemapBrana, absolutni(SEO_CESTY_BRANA.slice(0, 6))),
    "zavřené otevření ponechá v sitemap subdomény jen šest kulturních adres",
  );
  assert(
    !sitemapBrana.some((url) => url.includes("/na-kole")),
    "zavřená sitemap subdomény nemá pohledy NA KOLE",
  );
});
vProstredi({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" }, () => {
  assert(
    stejne(urlSitemapProHost(SEO_HOST_BRANA), absolutni(SEO_CESTY_BRANA)),
    "produkční běh zařadí do sitemap subdomény i čtyři pohledy NA KOLE",
  );
  assert(
    !urlSitemapProHost(SEO_HOST_WWW).some((url) => url.includes("/na-kole")),
    "produkční otevření nemění sitemap www",
  );
});
vProstredi({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "na-kole-etapa-1" }, () => {
  assert(
    stejne(urlSitemapProHost(SEO_HOST_BRANA), absolutni(SEO_CESTY_BRANA)),
    "otevření zařadí do sitemap subdomény i čtyři pohledy NA KOLE",
  );
  assert(
    stejne(
      urlSitemapProHost(SEO_HOST_WWW),
      SEO_CESTY_WWW.map((cesta) => (cesta === "/" ? `${WWW}/` : `${WWW}${cesta}`)),
    ),
    "otevření nemění sitemap www",
  );
  assert(
    urlSitemapProHost("trebon-po-cely-rok.vercel.app").length === 0 &&
      urlSitemapProHost("localhost:3000").length === 0,
    "otevřený Preview a localhost mají prázdnou sitemap",
  );
  const otevrenePreview = robotsProHost("trebon-po-cely-rok.vercel.app");
  assert(
    (otevrenePreview.rules as { disallow?: string }).disallow === "/" &&
      (otevrenePreview.rules as { allow?: string }).allow === undefined &&
      otevrenePreview.sitemap === undefined,
    "otevřený Preview má jen Disallow: /",
  );
});
assert(
  stejne(sitemapWww, SEO_CESTY_WWW.map((cesta) => (cesta === "/" ? `${WWW}/` : `${WWW}${cesta}`))),
  "www sitemap má / a /informace",
);
assert(
  stejne(SEO_CESTY_BRANA.slice(0, 6), [
    "/",
    "/zitra",
    "/vikend",
    "/7-dni",
    "/vyhled",
    "/informace",
  ]),
  "šest kulturních adres zůstává na začátku",
);
assert(
  stejne(SEO_CESTY_BRANA.slice(6), [
    "/na-kole",
    "/na-kole/zitra",
    "/na-kole/vikend",
    "/na-kole/tyden",
  ]),
  "čtyři veřejné pohledy NA KOLE jsou jen v sitemap subdomény",
);
assert(
  stejne(
    SEO_CESTY_WWW.map((cesta) => (cesta === "/" ? `${WWW}/` : `${WWW}${cesta}`)),
    [`${WWW}/`, `${WWW}/informace`],
  ),
  "www sitemap zůstává u dvou adres",
);
assert(
  !sitemapWww.some((url) => url.includes("/na-kole")),
  "www sitemap nemá cesty NA KOLE",
);
assert(
  sitemapWww.every((url) => !url.includes("?")) &&
    sitemapBrana.every((url) => !url.includes("?")),
  "sitemap nemá parametry",
);

const robotsWww = robotsProHost(SEO_HOST_WWW);
const robotsBrana = robotsProHost("BRANA.trebonpocelyrok.cz:443");
assert(robotsWww.sitemap === `${WWW}/sitemap.xml`, "www robots odkazuje na svou sitemap");
assert(robotsBrana.sitemap === `${BRANA}/sitemap.xml`, "brana robots odkazuje na svou sitemap");
assert(
  stejne(jakoPole((robotsWww.rules as { disallow?: string[] }).disallow), [
    ...SEO_ROBOTS_ZAKAZY,
  ]),
  "www má jen schválené zákazy",
);
assert(
  stejne(jakoPole((robotsBrana.rules as { disallow?: string[] }).disallow), [
    ...SEO_ROBOTS_ZAKAZY,
  ]),
  "brana má stejné konkrétní zákazy",
);
assert(
  !SEO_ROBOTS_ZAKAZY.includes("/brana" as (typeof SEO_ROBOTS_ZAKAZY)[number]),
  "plošné /brana není zákaz",
);

const povolene = [
  "/",
  "/informace",
  "/zitra",
  "/vikend",
  "/7-dni",
  "/vyhled",
  "/brana",
  "/sw.js",
  "/brana/sw.js",
  SEO_ROBOTS_POVOLENA_CESTA,
  "/manifest.json",
  "/brana/manifest.webmanifest",
  "/icon",
  "/apple-icon",
  "/brana/icon",
  "/brana/apple-icon",
  "/pwa-splash-icon",
];
for (const cesta of povolene) {
  assert(!robotiZakazuji(cesta, SEO_HOST_WWW), `www nepokrývá ${cesta}`);
  assert(!robotiZakazuji(cesta, SEO_HOST_BRANA), `brana nepokrývá ${cesta}`);
}

const zakazane = [
  ...SEO_ROBOTS_ZAKAZY,
  "/admin/kalendar",
  "/api/polozky",
  "/brana/admin/analytika",
  "/na-kole/admin/analytika",
  "/na-kole/pro-provozovatele/identifikator",
];
for (const cesta of zakazane) {
  assert(robotiZakazuji(cesta, SEO_HOST_WWW), `www zakazuje ${cesta}`);
  assert(robotiZakazuji(cesta, SEO_HOST_BRANA), `brana zakazuje ${cesta}`);
}
for (const cesta of ["/na-kole", "/na-kole/zitra", "/na-kole/vikend", "/na-kole/tyden"]) {
  assert(!robotiZakazuji(cesta, SEO_HOST_WWW), `www nepokrývá ${cesta}`);
  assert(!robotiZakazuji(cesta, SEO_HOST_BRANA), `brana nepokrývá ${cesta}`);
}

const preview = robotsProHost("trebon-po-cely-rok-git-main.vercel.app");
const localhost = robotsProHost("localhost:3000");
assert(druhSeoHostitele(null) === "neznamy", "prázdný host je neznámý");
assert(preview.sitemap === undefined, "preview nemá odkaz na sitemap");
assert(localhost.sitemap === undefined, "localhost nemá odkaz na sitemap");
assert(
  (preview.rules as { disallow?: string }).disallow === "/" &&
    (preview.rules as { allow?: string }).allow === undefined,
  "preview má jen Disallow: /",
);
assert(urlSitemapProHost("localhost:3000").length === 0, "localhost má prázdnou sitemap");
assert(
  urlSitemapProHost("trebon-po-cely-rok.vercel.app").join(" ").includes("trebonpocelyrok.cz") ===
    false,
  "preview sitemap neobsahuje produkční adresy",
);

const root = process.cwd();
const robotsZdroj = readFileSync(resolve(root, "src/app/robots.ts"), "utf8");
const sitemapZdroj = readFileSync(resolve(root, "src/app/sitemap.ts"), "utf8");
const middleware = readFileSync(resolve(root, "src/middleware.ts"), "utf8");
assert(
  robotsZdroj.includes('headers()') && robotsZdroj.includes('dynamic = "force-dynamic"'),
  "robots.ts čte host a je dynamický",
);
assert(
  sitemapZdroj.includes("headers()") && sitemapZdroj.includes('dynamic = "force-dynamic"'),
  "sitemap.ts čte host a je dynamický",
);
assert(
  !middleware.includes("/robots.txt") && !middleware.includes("/sitemap.xml"),
  "middleware tyto cesty nepřepisuje",
);
assert(!middleware.includes("trebondnes.cz"), "middleware nepřesměrovává trebondnes.cz");

const dnes = readFileSync(resolve(root, "src/app/brana/page.tsx"), "utf8");
const infoBrany = readFileSync(
  resolve(root, "src/components/brana/informace/BranaInformace.tsx"),
  "utf8",
);
const infoMesta = readFileSync(resolve(root, "src/components/TrebonInformace.tsx"), "utf8");
const verejne = readFileSync(resolve(root, "src/app/na-kole/(verejne)/layout.tsx"), "utf8");
const rodic = readFileSync(resolve(root, "src/app/na-kole/layout.tsx"), "utf8");
const admin = readFileSync(resolve(root, "src/app/na-kole/admin/layout.tsx"), "utf8");
const pohledy = [
  ["src/app/na-kole/(verejne)/page.tsx", "Na kole dnes – zastávky v okolí Třeboně | BRÁNA", "https://brana.trebonpocelyrok.cz/na-kole"],
  ["src/app/na-kole/(verejne)/zitra/page.tsx", "Na kole zítra – zastávky v okolí Třeboně | BRÁNA", "https://brana.trebonpocelyrok.cz/na-kole/zitra"],
  ["src/app/na-kole/(verejne)/vikend/page.tsx", "Na kole o víkendu – zastávky v okolí Třeboně | BRÁNA", "https://brana.trebonpocelyrok.cz/na-kole/vikend"],
  ["src/app/na-kole/(verejne)/tyden/page.tsx", "Na kole na 7 dní – zastávky v okolí Třeboně | BRÁNA", "https://brana.trebonpocelyrok.cz/na-kole/tyden"],
] as const;
assert(
  dnes.includes("Třeboň dnes – co se děje v Třeboni | BRÁNA") &&
    dnes.includes(
      "Co se dnes děje v Třeboni a kde se můžete zastavit na kole? BRÁNA do Třeboně – trebondnes.cz.",
    ) &&
    dnes.includes('canonical: "https://brana.trebonpocelyrok.cz"') &&
    dnes.includes('"@type": "WebSite"') &&
    dnes.includes('name: "BRÁNA do Třeboně"') &&
    dnes.includes('alternateName: "trebondnes.cz"') &&
    dnes.includes('url: "https://brana.trebonpocelyrok.cz/"'),
  "kulturní DNES má schválený popis, canonical a jedno WebSite",
);
assert(
  infoBrany.includes("BRÁNA do Třeboně je dostupná na adrese trebondnes.cz.") &&
    infoBrany.includes(
      "Přináší přehled událostí ve městě a informací o zastávkách na kole",
    ) &&
    infoBrany.includes(
      "Obsah BRÁNY vzniká vlastní redakční prací a také osobním",
    ) &&
    infoBrany.includes(
      "Systematické přebírání redakčního obsahu bez souhlasu autora není dovoleno.",
    ) &&
    !infoBrany.includes("user-select") &&
    !infoBrany.includes("onCopy"),
  "INFO BRÁNY má úvodní věty a ochranu obsahu bez technického omezení",
);
assert(
  infoMesta.includes("najdete v") &&
    infoMesta.includes('href="https://brana.trebonpocelyrok.cz/"') &&
    infoMesta.includes(">trebondnes.cz</a>."),
  "INFO města odkazuje adresu trebondnes.cz na subdoménu",
);
for (const [cesta, titulek, canonical] of pohledy) {
  const zdroj = readFileSync(resolve(root, cesta), "utf8");
  assert(
    zdroj.includes(titulek) && zdroj.includes(`canonical: "${canonical}"`),
    `${cesta} má schválený titulek a canonical`,
  );
}
assert(
  verejne.includes("jeVerejneOtevreniNaKole()") &&
    verejne.includes("jeBranaSubdomenaHost") &&
    verejne.includes('manifest: "/brana/manifest.webmanifest"') &&
    verejne.includes("index: true") &&
    verejne.includes("follow: true"),
  "indexace čtyř pohledů je vázaná na veřejné otevření a subdoménu",
);
assert(
  readFileSync(resolve(root, "src/lib/seo-verejne-adresy.ts"), "utf8").includes(
    "jeVerejneOtevreniNaKole()",
  ),
  "sitemap čte společné veřejné otevření",
);
assert(rodic.includes("index: false"), "rodič NA KOLE zůstává zavřený");
assert(admin.includes("index: false"), "administrace NA KOLE zůstává noindex");

if (selhalo > 0) {
  console.error(`SELHALO: ${selhalo}`);
  process.exit(1);
}
console.log("VŠE OK — sitemap a robots podle hostitele");
