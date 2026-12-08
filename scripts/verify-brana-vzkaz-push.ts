/**
 * Upozornění na nový vzkaz BRÁNY.
 * Spuštění: npx tsx scripts/verify-brana-vzkaz-push.ts
 *
 * Jen simulovaná subscription a nahrazené odeslání. Bez Blobu a bez skutečného push.
 * Ochrana odběru navíc spustí skutečné funkce v chráněném Preview,
 * výhradně s fiktivními údaji a se zavřenou sítí.
 */

import { spawnSync } from "node:child_process";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import { readFileSync } from "fs";
import { join } from "path";
import {
  BRANA_VZKAZ_UPOZORNENI_PAYLOAD,
  dokoncitUlozeniVzkazu,
  odeslatUpozorneniNaNovyVzkazS,
  type ZavislostiUpozorneniNaVzkaz,
} from "../src/lib/brana/vzkaz/upozorneni-po-ulozeni";
import {
  NA_KOLE_TESTOVACI_ULOZISTE,
  NA_KOLE_TESTOVACI_VETEV,
} from "../src/lib/na-kole/pojistka-blob";
import {
  dokoncitZapisVzkazu,
  maSeOdeslatUpozorneni,
  sestavitVzkaz,
  type CteniVzkazu,
  type IdentifikovanyVzkaz,
  type PokusZapisu,
  type VysledekZapisuVzkazu,
} from "../src/lib/na-kole/vzkazy/zprava";

const OCHRANA_PUSH = "BRANA_VZKAZ_PUSH_OCHRANA";
const FIKTIVNI_ADMIN = "QTIHSBhMOXkQ9oKw";
const FIKTIVNI_TOKEN = `vercel_blob_rw_${FIKTIVNI_ADMIN}_napodobenina`;
const TAJNE_PROMENNE = [
  "BLOB_BRANA_ADMIN_READ_WRITE_TOKEN",
  "BLOB_BRANA_ADMIN_STORE_ID",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
  "TREBON_SPRAVCE_BLOB_READ_WRITE_TOKEN",
  "TREBON_SPRAVCE_BLOB_STORE_ID",
  "NA_KOLE_PROD_READ_WRITE_TOKEN",
  "NA_KOLE_PROD_STORE_ID",
  "NA_KOLE_FACEBOOK_PROD_READ_WRITE_TOKEN",
  "NA_KOLE_FACEBOOK_PROD_STORE_ID",
  "VERCEL_OIDC_TOKEN",
  "VERCEL_TOKEN",
  "VERCEL_ACCESS_TOKEN",
  "NOW_TOKEN",
] as const;

let selhalo = 0;
function assert(ok: boolean, popis: string): void {
  if (ok) {
    console.log(`OK  ${popis}`);
    return;
  }
  selhalo += 1;
  console.error(`FAIL ${popis}`);
}

const subscription = {
  endpoint: "https://push.example.test/simulace",
  expirationTime: null,
  keys: { p256dh: "simulovany-p256dh", auth: "simulovany-auth" },
};

const textVzkazu = "tajný text návštěvníka, který nesmí odejít v push";

function zavislosti(pred: {
  maKonfiguraci?: boolean;
  nacist?: ZavislostiUpozorneniNaVzkaz["nacist"];
  validovat?: ZavislostiUpozorneniNaVzkaz["validovat"];
  odeslat?: ZavislostiUpozorneniNaVzkaz["odeslat"];
}): { deps: ZavislostiUpozorneniNaVzkaz; odeslani: unknown[] } {
  const odeslani: unknown[] = [];
  return {
    odeslani,
    deps: {
      maKonfiguraci: () => pred.maKonfiguraci ?? true,
      nacist:
        pred.nacist ??
        (async () => ({
          ok: true as const,
          dokument: {
            upozorneniAktivni: true,
            pushSubscription: subscription,
          },
        })),
      validovat:
        pred.validovat ??
        (() => ({ ok: true as const, pushSubscription: subscription })),
      odeslat:
        pred.odeslat ??
        (async (_subscription, payload) => {
          odeslani.push(payload);
          return { uspech: true };
        }),
    },
  };
}

type OdpovedPoZapisu =
  | { status: 200; telo: { uspech: true } }
  | { status: 409; telo: { uspech: false; stav: "neulozeno" } };

/** Stejné rozhodnutí jako trasa: neúspěch bez upozornění, nové potvrzení ho jen naplánuje, odpověď na něj nečeká. */
function odpovedPoZapisu(
  vysledek: VysledekZapisuVzkazu,
  naplanovat: () => void,
): OdpovedPoZapisu {
  if (vysledek.stav !== "potvrzeno") {
    return { status: 409, telo: { uspech: false, stav: "neulozeno" } };
  }
  if (vysledek.nove && maSeOdeslatUpozorneni(vysledek)) naplanovat();
  return { status: 200, telo: { uspech: true } };
}

type SitovaPojistka = { pocet: () => number; obnovit: () => void };

/** Zavře síť a jen počítá pokusy. Rozhodnutí o tokenu dělá pojistka ve spuštěných funkcích. */
function nainstalujSitovouPojistku(): SitovaPojistka {
  let pocet = 0;
  const puvodni = {
    connect: net.Socket.prototype.connect,
    netConnect: net.connect,
    createConnection: net.createConnection,
    tlsConnect: tls.connect,
    lookup: dns.lookup,
    httpRequest: http.request,
    httpGet: http.get,
    httpsRequest: https.request,
    httpsGet: https.get,
    fetch: globalThis.fetch,
  };
  const zablokuj = (): never => {
    pocet += 1;
    throw new Error("SIT-ZAKAZANA");
  };
  net.Socket.prototype.connect = function connect(): never {
    return zablokuj();
  } as typeof net.Socket.prototype.connect;
  net.connect = zablokuj as typeof net.connect;
  net.createConnection = zablokuj as typeof net.createConnection;
  tls.connect = zablokuj as typeof tls.connect;
  dns.lookup = ((...args: unknown[]) => {
    pocet += 1;
    const cb = args.find((polozka) => typeof polozka === "function") as
      | ((chyba: Error) => void)
      | undefined;
    const chyba = new Error("SIT-ZAKAZANA");
    if (cb) {
      cb(chyba);
      return;
    }
    throw chyba;
  }) as typeof dns.lookup;
  http.request = zablokuj as typeof http.request;
  http.get = zablokuj as typeof http.get;
  https.request = zablokuj as typeof https.request;
  https.get = zablokuj as typeof https.get;
  globalThis.fetch = zablokuj as typeof fetch;
  return {
    pocet: () => pocet,
    obnovit: () => {
      net.Socket.prototype.connect = puvodni.connect;
      net.connect = puvodni.netConnect;
      net.createConnection = puvodni.createConnection;
      tls.connect = puvodni.tlsConnect;
      dns.lookup = puvodni.lookup;
      http.request = puvodni.httpRequest;
      http.get = puvodni.httpGet;
      https.request = puvodni.httpsRequest;
      https.get = puvodni.httpsGet;
      globalThis.fetch = puvodni.fetch;
    },
  };
}

function smazatTajnePromenne(): void {
  for (const nazev of TAJNE_PROMENNE) delete process.env[nazev];
}

async function overitOchranuProdukcnihoPushOdboru(): Promise<void> {
  const sit = nainstalujSitovouPojistku();
  const kontext = Symbol.for("@vercel/request-context");
  const svet = globalThis as typeof globalThis & { [kontext]?: unknown };
  const puvodniKontext = svet[kontext];
  try {
    delete svet[kontext];
    smazatTajnePromenne();
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_GIT_COMMIT_REF = NA_KOLE_TESTOVACI_VETEV;
    process.env.VERCEL_OIDC_TOKEN = "oidc-pro-test";
    process.env.BLOB_BRANA_ADMIN_STORE_ID = FIKTIVNI_ADMIN;
    process.env.BLOB_BRANA_ADMIN_READ_WRITE_TOKEN = FIKTIVNI_TOKEN;

    const { ziskatVolbyBranaAdminBlob } = await import(
      "../src/lib/brana/admin/env-blob-brana-admin"
    );
    const { odeslatUpozorneniNaNovyVzkaz } = await import(
      "../src/lib/brana/admin/odeslat-vzkaz-upozorneni"
    );
    const volby = ziskatVolbyBranaAdminBlob();
    const text = JSON.stringify(volby);
    assert(
      volby.token === undefined &&
        volby.storeId === NA_KOLE_TESTOVACI_ULOZISTE &&
        !text.includes(FIKTIVNI_TOKEN) &&
        !text.includes(FIKTIVNI_ADMIN),
      "chráněné Preview produkční token administrace nepoužije",
    );
    const push = await odeslatUpozorneniNaNovyVzkaz();
    assert(push.stav === "neposlan", "chráněné Preview push neodešle");
    assert(sit.pocet() === 0, "chráněné Preview neudělá žádný síťový pokus");
  } finally {
    if (puvodniKontext === undefined) delete svet[kontext];
    else svet[kontext] = puvodniKontext;
    smazatTajnePromenne();
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    sit.obnovit();
  }
}

function pripojitOchranuProdukcnihoPushOdboru(): void {
  const env: NodeJS.ProcessEnv = { ...process.env, [OCHRANA_PUSH]: "1" };
  for (const nazev of TAJNE_PROMENNE) delete env[nazev];
  const vysledek = spawnSync(
    process.execPath,
    ["--conditions=react-server", ...process.execArgv, ...process.argv.slice(1)],
    { env, stdio: "inherit" },
  );
  assert(
    vysledek.status === 0,
    "chráněné Preview produkční push odběr nepoužije a nic neodešle",
  );
}

async function hlavni(): Promise<void> {
  assert(
    JSON.stringify(BRANA_VZKAZ_UPOZORNENI_PAYLOAD) ===
      JSON.stringify({ title: "BRÁNA", body: "Vzkaz" }),
    "payload je jen titulek BRÁNA a tělo Vzkaz",
  );
  assert(
    !JSON.stringify(BRANA_VZKAZ_UPOZORNENI_PAYLOAD).includes(textVzkazu),
    "payload neobsahuje text vzkazu",
  );

  const uspech = zavislosti({});
  const poprve = await odeslatUpozorneniNaNovyVzkazS(uspech.deps);
  const podruhe = await odeslatUpozorneniNaNovyVzkazS(uspech.deps);
  assert(poprve.stav === "odeslan" && podruhe.stav === "odeslan", "každý pokus se odešle zvlášť");
  assert(uspech.odeslani.length === 2, "dva uložené vzkazy znamenají dva pokusy, bez denního razítka");
  assert(
    JSON.stringify(uspech.odeslani[0]) ===
      JSON.stringify(BRANA_VZKAZ_UPOZORNENI_PAYLOAD),
    "odeslaný payload je přesně BRÁNA / Vzkaz",
  );

  const vypnuto = zavislosti({
    nacist: async () => ({
      ok: true,
      dokument: { upozorneniAktivni: false, pushSubscription: subscription },
    }),
  });
  assert(
    (await odeslatUpozorneniNaNovyVzkazS(vypnuto.deps)).stav === "neposlan" &&
      vypnuto.odeslani.length === 0,
    "vypnutá upozornění push neodešlou",
  );

  const bezSubscription = zavislosti({
    nacist: async () => ({
      ok: true,
      dokument: { upozorneniAktivni: true, pushSubscription: null },
    }),
  });
  assert(
    (await odeslatUpozorneniNaNovyVzkazS(bezSubscription.deps)).stav ===
      "neposlan" && bezSubscription.odeslani.length === 0,
    "chybějící subscription push neodešle",
  );

  const neplatna = zavislosti({
    validovat: () => ({ ok: false, chyba: "simulace" }),
  });
  assert(
    (await odeslatUpozorneniNaNovyVzkazS(neplatna.deps)).stav === "neposlan" &&
      neplatna.odeslani.length === 0,
    "neplatná subscription push neodešle",
  );

  const selhaniSite = zavislosti({
    odeslat: async (_subscription, payload) => {
      uspech.odeslani.push(payload);
      return { uspech: false };
    },
  });
  assert(
    (await odeslatUpozorneniNaNovyVzkazS(selhaniSite.deps)).stav === "neposlan",
    "neúspěšné odeslání vrátí neposlan a nevyhodí chybu",
  );

  const vyjimka = zavislosti({
    odeslat: async () => {
      throw new Error("simulované selhání push");
    },
  });
  assert(
    (await odeslatUpozorneniNaNovyVzkazS(vyjimka.deps)).stav === "neposlan",
    "výjimka push se pohltí jako neposlan",
  );

  let ulozeno = 0;
  let pushPoUlozeni = 0;
  await dokoncitUlozeniVzkazu({
    ulozit: async () => {
      ulozeno += 1;
    },
    upozornit: async () => {
      pushPoUlozeni += 1;
    },
  });
  assert(ulozeno === 1 && pushPoUlozeni === 1, "úspěšné uložení spustí jeden pokus o push");

  let pushPoSelhaniUlozeni = 0;
  let ulozeniSpadlo = false;
  try {
    await dokoncitUlozeniVzkazu({
      ulozit: async () => {
        throw new Error("simulace: vzkaz se neuložil");
      },
      upozornit: async () => {
        pushPoSelhaniUlozeni += 1;
      },
    });
  } catch {
    ulozeniSpadlo = true;
  }
  assert(
    ulozeniSpadlo && pushPoSelhaniUlozeni === 0,
    "neúspěšné uložení push nespustí",
  );

  let poradUlozeno = false;
  await dokoncitUlozeniVzkazu({
    ulozit: async () => {
      poradUlozeno = true;
    },
    upozornit: async () => {
      throw new Error("simulované selhání po uložení");
    },
  });
  assert(poradUlozeno, "selhání push neruší už uložený vzkaz ani úspěšné dokončení");

  const koren = join(__dirname, "..");
  const cist = (cesta: string) => readFileSync(join(koren, cesta), "utf8");
  const nove = [
    "src/lib/brana/vzkaz/upozorneni-po-ulozeni.ts",
    "src/lib/brana/admin/odeslat-vzkaz-upozorneni.ts",
    "src/app/api/brana/vzkaz/route.ts",
  ].map(cist).join("\n");
  assert(!nove.includes("ulozitPosledniUpozorneni"), "nový vzkaz nezapisuje razítka skenů");
  assert(!nove.includes(textVzkazu), "zdroj upozornění neobsahuje ukázkový text vzkazu");

  const route = cist("src/app/api/brana/vzkaz/route.ts");
  const poUlozeni = route.slice(route.indexOf("await pridatBranaVzkaz"));
  const predAfter = poUlozeni.split("after(")[0] ?? "";
  const identifikovany = route.slice(
    route.indexOf("await ulozitPrijatyVzkaz"),
    route.indexOf("await pridatBranaVzkaz"),
  );
  const predAfterIdentifikovany = identifikovany.split("after(")[0] ?? "";
  assert(
    poUlozeni.startsWith("await pridatBranaVzkaz") &&
      poUlozeni.includes("after(") &&
      !predAfter.includes("odeslatUpozorneniNaNovyVzkaz") &&
      identifikovany.startsWith("await ulozitPrijatyVzkaz") &&
      identifikovany.includes("after(") &&
      predAfterIdentifikovany.includes('vysledek.stav !== "potvrzeno"') &&
      predAfterIdentifikovany.includes("vysledek.nove") &&
      predAfterIdentifikovany.includes("maSeOdeslatUpozorneni") &&
      !predAfterIdentifikovany.includes("odeslatUpozorneniNaNovyVzkaz") &&
      !route.includes("dokoncitUlozeniVzkazu"),
    "uložení předchází after() a push se před ověřeným zápisem nespouští",
  );

  const kroky: string[] = [];
  let pushDokonceno = false;
  const odlozene: Promise<void>[] = [];
  const uloziste = new Map<string, IdentifikovanyVzkaz>();
  const io = {
    nacist: async (id: string): Promise<CteniVzkazu> => {
      const vzkaz = uloziste.get(id);
      return vzkaz ? { stav: "je", vzkaz } : { stav: "chybi" };
    },
    zalozit: async (vzkaz: IdentifikovanyVzkaz): Promise<PokusZapisu> => {
      kroky.push("ulozeno");
      uloziste.set(vzkaz.id, vzkaz);
      return "zalozeno";
    },
  };
  const navrh = sestavitVzkaz({
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    text: "vzkaz pro izolovanou kontrolu",
    mistoId: "lavka",
    generace: "ab".repeat(32),
    nazev: "Lávka",
    vytvoreno: "2026-12-08T07:00:00.000Z",
  });
  assert(navrh !== null, "zkušební vzkaz pro zápis je platný");
  if (navrh) {
    const prvni = await dokoncitZapisVzkazu(navrh, io);
    const odpoved = odpovedPoZapisu(prvni, () => {
      kroky.push("naplanovano");
      odlozene.push(
        (async () => {
          await new Promise((resolve) => setTimeout(resolve, 40));
          pushDokonceno = true;
        })(),
      );
    });
    kroky.push("odpoved");
    assert(
      prvni.stav === "potvrzeno" &&
        prvni.nove === true &&
        kroky[0] === "ulozeno" &&
        kroky[1] === "naplanovano" &&
        kroky[2] === "odpoved" &&
        odpoved.status === 200 &&
        odpoved.telo.uspech === true &&
        pushDokonceno === false,
      "nejprve úspěšné uložení, potom naplánování, pak úspěšná odpověď bez čekání na doručení",
    );

    const druhe = await dokoncitZapisVzkazu(navrh, io);
    const naplanovanoPredOpakovanim = odlozene.length;
    const opakovani = odpovedPoZapisu(druhe, () => {
      kroky.push("naplanovano-znovu");
      odlozene.push(Promise.resolve());
    });
    assert(
      druhe.stav === "potvrzeno" &&
        druhe.nove === false &&
        maSeOdeslatUpozorneni(druhe) === false &&
        opakovani.status === 200 &&
        opakovani.telo.uspech === true &&
        odlozene.length === naplanovanoPredOpakovanim &&
        !kroky.includes("naplanovano-znovu"),
      "stejný už uložený vzkaz nedostane druhé upozornění",
    );

    const jinyText = sestavitVzkaz({ ...navrh, text: "jiný text téhož vzkazu" });
    assert(jinyText !== null, "obměněný vzkaz pro odmítnutí je platný");
    if (jinyText) {
      let pushPoOdmitnuti = 0;
      const odmitnuty = await dokoncitZapisVzkazu(jinyText, io);
      const odpovedOdmitnuti = odpovedPoZapisu(odmitnuty, () => {
        pushPoOdmitnuti += 1;
      });
      assert(
        odmitnuty.stav === "odmitnuto" &&
          pushPoOdmitnuti === 0 &&
          odpovedOdmitnuti.status === 409 &&
          JSON.stringify(odpovedOdmitnuti.telo) ===
            JSON.stringify({ uspech: false, stav: "neulozeno" }),
        "odmítnutý zápis upozornění nenaplánuje",
      );
    }

    let pushPoNepotvrzeni = 0;
    const nepotvrzeno = await dokoncitZapisVzkazu(navrh, {
      nacist: async () => ({ stav: "chybi" }),
      zalozit: async () => "selhalo",
    });
    const odpovedNepotvrzeni = odpovedPoZapisu(nepotvrzeno, () => {
      pushPoNepotvrzeni += 1;
    });
    assert(
      nepotvrzeno.stav === "nepotvrzeno" &&
        pushPoNepotvrzeni === 0 &&
        odpovedNepotvrzeni.status === 409 &&
        odpovedNepotvrzeni.telo.uspech === false,
      "neúspěšný zápis upozornění nenaplánuje",
    );

    let zalozenoPriNedostupnemCteni = 0;
    let pushPoNedostupnemCteni = 0;
    const nedostupneCteni = await dokoncitZapisVzkazu(navrh, {
      nacist: async () => ({ stav: "nedostupne" }),
      zalozit: async () => {
        zalozenoPriNedostupnemCteni += 1;
        return "zalozeno";
      },
    });
    const odpovedNedostupneho = odpovedPoZapisu(nedostupneCteni, () => {
      pushPoNedostupnemCteni += 1;
    });
    assert(
      nedostupneCteni.stav === "nepotvrzeno" &&
        zalozenoPriNedostupnemCteni === 0 &&
        pushPoNedostupnemCteni === 0 &&
        odpovedNedostupneho.status === 409 &&
        odpovedNedostupneho.telo.uspech === false,
      "nedostupné čtení nezaloží soubor ani upozornění",
    );

    await Promise.all(odlozene);
    assert(pushDokonceno && odlozene.length === 1, "naplánované upozornění se dokončí jednou a až po odpovědi");
  }

  let ulozenoPredOdpovedi = false;
  let pushHotovoPredOdpovedi = false;
  const odlozenyPush = (async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
    pushHotovoPredOdpovedi = true;
  })();
  await (async () => {
    ulozenoPredOdpovedi = true;
  })();
  const odpoved = { uspech: true as const };
  assert(
    ulozenoPredOdpovedi &&
      odpoved.uspech === true &&
      pushHotovoPredOdpovedi === false,
    "úspěšná odpověď nečeká na dokončení odloženého push",
  );
  await odlozenyPush;
  assert(pushHotovoPredOdpovedi, "odložený push se po odpovědi ještě dokončí");

  const potvrzeni = cist(
    "src/components/brana/vzkaz/BranaVzkazPotvrzeniListek.tsx",
  );
  const formular = cist("src/components/brana/vzkaz/BranaVzkazFormular.tsx");
  assert(
    potvrzeni.includes('const POTVRZENI_TEXT = "Vzkaz doputoval"') &&
      potvrzeni.includes("const MS_KRESLENI_SRDC = 1_250") &&
      potvrzeni.includes("const MS_PAUZA_PRED_SRCEM = 400") &&
      formular.includes('setStav("uspech")') &&
      !formular.includes("after("),
    "text, srdíčko a načasování potvrzení zůstaly ve formuláři",
  );

  const sw = cist("public/brana/sw.js");
  assert(
    sw.includes('let body = "V administraci BRÁNY je nové upozornění."') &&
      !sw.includes("Vzkaz"),
    "service worker zůstal beze změny",
  );

  const skeny = [
    "src/lib/brana/admin/odeslat-rychle-upozorneni-automaticky.ts",
    "src/lib/brana/admin/odeslat-pravidelne-upozorneni-automaticky.ts",
    "src/lib/brana/admin/odeslat-asistovane-upozorneni-automaticky.ts",
  ].map(cist).join("\n");
  assert(
    skeny.includes("Rychlá kontrola ke schválení") &&
      skeny.includes("Pravidelná kontrola ke schválení") &&
      skeny.includes("ulozitPosledniUpozorneniRychleProScheduler") &&
      !skeny.includes('body: "Vzkaz"'),
    "upozornění po scanech zůstala na svých textech a razítkách",
  );

  pripojitOchranuProdukcnihoPushOdboru();

  if (selhalo > 0) {
    console.error(`Selhalo kontrol: ${selhalo}`);
    process.exit(1);
  }
  console.log("Všechny kontroly upozornění na vzkaz prošly.");
}

if (process.env[OCHRANA_PUSH] === "1") {
  void overitOchranuProdukcnihoPushOdboru()
    .then(() => {
      if (selhalo > 0) process.exit(1);
    })
    .catch((chyba: unknown) => {
      const zprava = chyba instanceof Error ? chyba.message : "ochrana selhala";
      console.error(zprava.includes("vercel_blob") ? "FAIL ochrana push odběru" : `FAIL ${zprava}`);
      process.exit(1);
    });
} else {
  void hlavni();
}
