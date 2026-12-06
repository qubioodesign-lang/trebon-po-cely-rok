import { BlobPreconditionFailedError } from "@/lib/blob-sit";
import { okamzikZPrahy } from "@/lib/brana/cas";
import { cistRozsah } from "./cteni";
import { cestaMesice } from "./prirazeni";
import { prazdnyMesicAnalytiky, type MesicAnalytiky } from "./typy";
import { cistMesic, sestavitPrirustek, type PrirustekDne } from "./validace";
import { zapsatPrirustek, type AnalytikaIo, type CteniMesice } from "./zapis";

/**
 * Praktická zkouška úložiště na fiktivních dnech.
 * Běží jen v předané paměti a žádný měsíční soubor nezakládá na síti.
 */

export type KrokZkouskyAnalytiky = {
  nazev: string;
  stav: "prosel" | "zastaveno";
  poznamka: string;
};

export type VysledekZkouskyAnalytiky = {
  vysledek: "prosel" | "zastaveno";
  zaver: string;
  kroky: KrokZkouskyAnalytiky[];
};

type Soubor = { etag: string; text: string };

export type PametAnalytiky = {
  io: AnalytikaIo;
  cteni: string[];
  zapisy: string[];
  text: (mesic: string) => string | null;
  vlozit: (mesic: string, text: string) => void;
};

export function vytvoritPametAnalytiky(): PametAnalytiky {
  const soubory = new Map<string, Soubor>();
  let poradi = 1;
  const cteni: string[] = [];
  const zapisy: string[] = [];

  const io: AnalytikaIo = {
    async nacist(mesic): Promise<CteniMesice> {
      cteni.push(mesic);
      const soubor = soubory.get(mesic);
      if (!soubor) return { stav: "neexistuje" };
      let parsed: unknown;
      try {
        parsed = JSON.parse(soubor.text) as unknown;
      } catch {
        return { stav: "neplatny", etag: soubor.etag };
      }
      const dokument = cistMesic(parsed, mesic);
      if (!dokument) return { stav: "neplatny", etag: soubor.etag };
      return { stav: "platny", dokument, etag: soubor.etag };
    },
    async ulozit(mesic, dokument, etag) {
      zapisy.push(mesic);
      const stav = soubory.get(mesic);
      if (etag === null) {
        if (stav) throw new BlobPreconditionFailedError();
      } else if (!stav || stav.etag !== etag) {
        throw new BlobPreconditionFailedError();
      }
      const novy = String(poradi);
      poradi += 1;
      soubory.set(mesic, { etag: novy, text: JSON.stringify(dokument) });
      return { etag: novy };
    },
  };

  return {
    io,
    cteni,
    zapisy,
    text: (mesic) => soubory.get(mesic)?.text ?? null,
    vlozit: (mesic, text) => {
      const novy = String(poradi);
      poradi += 1;
      soubory.set(mesic, { etag: novy, text });
    },
  };
}

function fiktivniNavsteva(okamzik: Date, vracejiciSe = false): PrirustekDne {
  return sestavitPrirustek(okamzik, {
    navstevy: 1,
    novi: vracejiciSe ? 0 : 1,
    vracejici: vracejiciSe ? 1 : 0,
    spusteni: { prohlizec: 1 },
    zarizeni: { android: 1 },
    oblast: { trebonsko: 1 },
    pohledy: { tyden: { prvni: 1 } },
    zdroje: { qr: 1 },
  });
}

function dokument(text: string | null): MesicAnalytiky | null {
  if (!text) return null;
  try {
    return cistMesic(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

/**
 * Fiktivní leden a únor 2099. Stejné příkazy, jaké později dostane sběr,
 * ale data zůstávají v paměti zkoušky.
 */
export async function spustitZkouskuUlozeniAnalytiky(): Promise<VysledekZkouskyAnalytiky> {
  const kroky: KrokZkouskyAnalytiky[] = [];
  const pamet = vytvoritPametAnalytiky();
  const ted = okamzikZPrahy(2099, 2, 2, 12, 0);
  const ledenDen = okamzikZPrahy(2099, 1, 2, 10, 0);
  const unorDen = okamzikZPrahy(2099, 2, 2, 11, 0);

  const zastavit = (nazev: string, poznamka: string): VysledekZkouskyAnalytiky => {
    kroky.push({ nazev, stav: "zastaveno", poznamka });
    return {
      vysledek: "zastaveno",
      zaver: "Praktická zkouška analytiky se zastavila dřív, než by sahala na úložiště.",
      kroky,
    };
  };

  const prvni = await zapsatPrirustek(pamet.io, fiktivniNavsteva(ledenDen), ted);
  const ledenPoPrvnim = dokument(pamet.text("2099-01"));
  if (
    prvni.stav !== "ulozeno" ||
    !ledenPoPrvnim ||
    ledenPoPrvnim.dny["2099-01-02"]?.navstevy !== 1 ||
    cestaMesice("2099-01") !== "na-kole/analytika/2099-01.json"
  ) {
    return zastavit("první měsíční dokument", "Leden 2099 nevznikl jako jeden denní souhrn.");
  }
  kroky.push({
    nazev: "první měsíční dokument",
    stav: "prosel",
    poznamka: "Fiktivní 2. leden 2099 založil jen na-kole/analytika/2099-01.json.",
  });

  const druhy = await zapsatPrirustek(pamet.io, fiktivniNavsteva(ledenDen, true), ted);
  const stisk = await zapsatPrirustek(
    pamet.io,
    sestavitPrirustek(ledenDen, { spendlikKlik: 3, nakouknout: 1 }),
    ted,
  );
  const leden = dokument(pamet.text("2099-01"));
  const den = leden?.dny["2099-01-02"];
  if (
    druhy.stav !== "ulozeno" ||
    stisk.stav !== "ulozeno" ||
    den?.navstevy !== 2 ||
    den.novi !== 1 ||
    den.vracejici !== 1 ||
    den.spendlikKlik !== 3 ||
    den.nakouknout !== 1 ||
    Object.keys(leden?.dny ?? {}).length !== 1
  ) {
    return zastavit("aktualizace dne", "Druhý zápis nevznikl v tomtéž dni.");
  }
  kroky.push({
    nazev: "aktualizace dne",
    stav: "prosel",
    poznamka: "Tentýž fiktivní den má 2 návštěvy, 3 špendlíky a 1 Nakouknutí.",
  });

  const textLedna = pamet.text("2099-01");
  const unor = await zapsatPrirustek(pamet.io, fiktivniNavsteva(unorDen), ted);
  if (unor.stav !== "ulozeno" || pamet.text("2099-01") !== textLedna) {
    return zastavit("starší měsíc", "Únorový zápis změnil leden.");
  }
  kroky.push({
    nazev: "starší měsíc",
    stav: "prosel",
    poznamka: "Únor 2099 se zapsal zvlášť a leden zůstal beze změny.",
  });

  pamet.cteni.length = 0;
  pamet.zapisy.length = 0;
  const rozsah = await cistRozsah(pamet.io, "2098-12", "2099-02");
  const stavy = rozsah.ok ? rozsah.polozky.map((polozka) => polozka.cteni.stav) : [];
  if (
    !rozsah.ok ||
    stavy.join(",") !== "neexistuje,platny,platny" ||
    pamet.text("2098-12") !== null ||
    pamet.zapisy.length !== 0
  ) {
    return zastavit("čtení rozsahu", "Chybějící prosinec se buď založil, nebo se rozsah špatně složil.");
  }
  kroky.push({
    nazev: "čtení rozsahu",
    stav: "prosel",
    poznamka: "Prosinec 2098 chybí a nevznikl. Leden a únor se jen přečetly.",
  });

  const poskozeny = "{";
  pamet.vlozit("2099-03", poskozeny);
  const odmitnuty = await zapsatPrirustek(
    pamet.io,
    fiktivniNavsteva(okamzikZPrahy(2099, 3, 1, 9, 0)),
    okamzikZPrahy(2099, 3, 1, 12, 0),
  );
  if (odmitnuty.stav !== "neplatnyDokument" || pamet.text("2099-03") !== poskozeny) {
    return zastavit("poškozený dokument", "Poškozený březen byl přepsán.");
  }
  kroky.push({
    nazev: "poškozený dokument",
    stav: "prosel",
    poznamka: "Nečitelný březen 2099 zůstal nedotčený.",
  });

  if (JSON.stringify(prazdnyMesicAnalytiky("2099-01")).includes("navstevnik")) {
    return zastavit("bez osob", "Prázdný měsíc by nesl identifikátor osoby.");
  }
  kroky.push({
    nazev: "bez osob",
    stav: "prosel",
    poznamka: "Souhrn neobsahuje historii jednotlivých návštěvníků.",
  });

  return {
    vysledek: "prosel",
    zaver: "Fiktivní měsíce 2099 prošly v paměti. Skutečná analytika se nezaložila.",
    kroky,
  };
}
