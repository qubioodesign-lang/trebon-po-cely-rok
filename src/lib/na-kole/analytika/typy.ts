import {
  BRANA_ANALYTIKA_POHLEDY,
  type BranaAnalytikaDokument,
  type BranaAnalytikaPohled,
} from "@/lib/brana/analytika/model";

/**
 * Soukromé měsíční souhrny analytiky NA KOLE.
 * Nejsou to soubory kulturní BRÁNY ani historie jednotlivých návštěvníků.
 */

/**
 * Pražský den zahájení společného produkčního měření.
 * Prázdné, dokud není schválený konkrétní den. Není to začátek každého ukazatele zvlášť.
 */
export const SPOLECNE_MERENI_OD: string | null = "2026-12-12";

export const ANALYTIKA_VERZE = 1;

export const ANALYTIKA_VERZE_ZALOHY = 2;

export const ANALYTIKA_CAST = "na-kole" as const;

export const ANALYTIKA_PASMO = "Europe/Prague" as const;

export const ANALYTIKA_PREFIX = "na-kole/analytika/";

/** Nová návštěva po odchodu do pozadí trvajícím aspoň tuto dobu. */
export const NAVSTEVA_MIN_ODCHOD_MS = 30 * 60 * 1000;

/** Okamžik nejvýš o tuto dobu před hodinami příjmu se ještě přijme. */
export const SKLUZ_PRIRAZENI_MS = 2 * 60 * 1000;

export const ANALYTIKA_POKUSU_ZAPISU = 8;

/** Krátké doklady proti opakovanému započtení téhož odeslání. Není to osoba. */
export const ANALYTIKA_MAX_DOKLADU = 64;

export const ANALYTIKA_POHLEDY = ["dnes", "zitra", "vikend", "tyden"] as const;

export const ANALYTIKA_ZARIZENI = ["android", "ios", "pocitac", "ostatni"] as const;

export const ANALYTIKA_OBLASTI = ["trebonsko", "mimo_trebonsko", "neurceno"] as const;

export const ANALYTIKA_ZDROJE = [
  "qr",
  "sdileni",
  "trebondnes",
  "ostatni",
  "nerozpoznano",
] as const;

export const PRAVIDLA_PRIRAZENI = [
  "Den a měsíc události jsou kalendářní den a měsíc okamžiku události v pásmu Europe/Prague.",
  "Půlnoc v Praze otevírá nový den. 23:59 patří končícímu dni, 00:00 už dni novému.",
  "Měsíc a rok se řídí tímto pražským datem, ne datem v UTC a ne dnem, kdy dávka dorazila.",
  "Opožděná událost se zapíše do měsíčního souboru pražského dne, kdy nastala. Ostatní měsíce se při tom nečtou ani nepřepisují.",
  "Událost, jejíž pražský den je až po dnešku a která je víc než dvě minuty před hodinami příjmu, se odmítne a nic se nezapíše.",
  "Posun nejvýš o dvě minuty dopředu se přijme, aby přelom půlnoci nespadl kvůli rozdílu hodin.",
  "Starší měsíce se při novém zápisu nemažou a nepřepisují.",
] as const;

export type PohledAnalytiky = (typeof ANALYTIKA_POHLEDY)[number];

export type ZarizeniAnalytiky = (typeof ANALYTIKA_ZARIZENI)[number];

export type OblastAnalytiky = (typeof ANALYTIKA_OBLASTI)[number];

export type ZdrojAnalytiky = (typeof ANALYTIKA_ZDROJE)[number];

export type DvojicePohledu = {
  prvni: number;
  dalsi: number;
};

export type PruchodPohledu = {
  delsi: number;
  konec: number;
};

export type DenAnalytiky = {
  navstevy: number;
  novi: number;
  vracejici: number;
  spusteni: {
    ikona: number;
    prohlizec: number;
  };
  zarizeni: Record<ZarizeniAnalytiky, number>;
  oblast: Record<OblastAnalytiky, number>;
  pohledy: Record<PohledAnalytiky, DvojicePohledu>;
  prochazeni: Record<PohledAnalytiky, PruchodPohledu>;
  dobaSetrvaniSoucetMs: number;
  dobaSetrvaniPocet: number;
  sdileniKlik: number;
  zdroje: Record<ZdrojAnalytiky, number>;
  qrDesktop: number;
  spendlikKlik: number;
  nakouknout: number;
  plochaZobrazeni: number;
  plochaKlik: number;
  plochaZavreni: number;
};

/**
 * Denní součty společného měření. Chybějící pole není nula.
 * Nula je jen číslo, které bylo opravdu uloženo.
 * Pohledy města a kola zůstávají oddělené, aby pozdější období 7, 30, 90 a Rok
 * uměly sečíst každý ukazatel F01–F16 zvlášť.
 */
export type DenSpolecneAnalytiky = {
  celkem?: number;
  casti?: Partial<Record<"mesto" | "kolo", number>>;
  prechody?: Partial<Record<"mesto-kolo" | "kolo-mesto", number>>;
  novi?: number;
  vracejici?: number;
  spusteni?: { ikona?: number; prohlizec?: number };
  zarizeni?: Partial<Record<ZarizeniAnalytiky, number>>;
  oblast?: Partial<Record<OblastAnalytiky, number>>;
  zdroje?: Partial<Record<ZdrojAnalytiky, number>>;
  qrDesktop?: number;
  pohledy?: {
    mesto?: Partial<Record<BranaAnalytikaPohled, { prvni?: number; dalsi?: number }>>;
    kolo?: Partial<Record<PohledAnalytiky, { prvni?: number; dalsi?: number }>>;
  };
  prochazeni?: {
    mesto?: Partial<Record<BranaAnalytikaPohled, { delsi?: number; konec?: number }>>;
    kolo?: Partial<Record<PohledAnalytiky, { delsi?: number; konec?: number }>>;
  };
  setrvani?: {
    mesto?: { soucetMs?: number; pocet?: number };
    kolo?: { soucetMs?: number; pocet?: number };
    /** Společné návštěvy, které dobu skutečně ohlásily. Obě části počítají jednou. */
    navstevy?: number;
  };
  sdileniKlik?: Partial<Record<"mesto" | "kolo", number>>;
  nakouknout?: number;
  /** Proklik ze zápatí města na Třeboň po celý rok. Není to Nakouknout z NA KOLE. */
  proklikTrebon?: number;
  spendlikKlik?: number;
  plocha?: Partial<
    Record<"mesto" | "kolo", { zobrazeni?: number; klik?: number; zavreni?: number }>
  >;
};

export type SpolecneMesice = {
  dny: Record<string, DenSpolecneAnalytiky>;
};

export type MesicAnalytiky = {
  verze: typeof ANALYTIKA_VERZE;
  cast: typeof ANALYTIKA_CAST;
  casovePasmo: typeof ANALYTIKA_PASMO;
  mesic: string;
  dny: Record<string, DenAnalytiky>;
  /**
   * Poslední přijaté doklady odeslání. Otáčejí se.
   * Neidentifikují osobu a nejsou analytický ukazatel.
   */
  prijateDoklady?: string[];
  /** Společné denní součty. Starší měsíc bez tohoto objektu zůstává platný. */
  spolecne?: SpolecneMesice;
};

export const POZNAMKA_DOKLADU =
  "Pole prijateDoklady v měsíci je seznam posledních dokladů odeslání, aby se totéž doručení nezapočítalo dvakrát. Není to identifikátor osoby, nepopisuje chování a při záloze se nepoužívá jako ukazatel.";

export type UkazatelAnalytiky = {
  klic: string;
  nazev: string;
  vyznam: string;
  jednotka: string;
};

export type OdvozenyUkazatel = {
  klic: string;
  nazev: string;
  vyznam: string;
  jednotka: string;
  vzorec: string;
  ukladaSe: false;
};

export const DEFINICE_NAVSTEVY =
  "Návštěva je jeden vstup NA KOLE do popředí. Obnovení stránky ani přepnutí pohledu novou návštěvu nezakládá. Nová začne, když v prohlížeči žádná neběží, nebo když byl předchozí odchod do pozadí aspoň 30 minut. Není to počet lidí ani počet načtení stránky. Identifikátor osoby se neukládá.";

export const VZTAH_K_BUDOUCIMU_CELKU =
  "Ukazatel CELKEM je samostatná řada společných návštěv. Přechod mezi NA KOLE a městem se k němu nepřičítá. Kulturní historie je v exportu jen jako vlastní dokument a nepřepisuje dny NA KOLE ani společné dny.";

export const UKAZATELE_ANALYTIKY: readonly UkazatelAnalytiky[] = [
  {
    klic: "navstevy",
    nazev: "Návštěvy",
    vyznam: DEFINICE_NAVSTEVY,
    jednotka: "počet",
  },
  {
    klic: "novi",
    nazev: "Noví návštěvníci",
    vyznam:
      "Návštěva v prohlížeči, který ještě nemá místní značku dřívější přijaté návštěvy. Značka není identifikátor osoby. Smazané úložiště prohlížeče začne znovu jako nový.",
    jednotka: "počet",
  },
  {
    klic: "vracejici",
    nazev: "Vracející se návštěvníci",
    vyznam:
      "Návštěva v prohlížeči, který už místní značku má. Součet nových a vracejících může být menší než návštěvy, když druh při návštěvě nebyl znám.",
    jednotka: "počet",
  },
  {
    klic: "spusteni.ikona",
    nazev: "Spuštění z ikony",
    vyznam:
      "Návštěva v samostatném zobrazení nebo na iOS s navigator.standalone. Počítá se jen u návštěvy.",
    jednotka: "počet",
  },
  {
    klic: "spusteni.prohlizec",
    nazev: "Spuštění z prohlížeče",
    vyznam: "Návštěva, která není spuštění z ikony.",
    jednotka: "počet",
  },
  {
    klic: "zarizeni.android",
    nazev: "Android",
    vyznam: "Návštěva, jejíž User-Agent se hlásí jako Android. Text hlavičky se neukládá.",
    jednotka: "počet",
  },
  {
    klic: "zarizeni.ios",
    nazev: "iOS",
    vyznam: "Návštěva, jejíž User-Agent se hlásí jako iPhone, iPad nebo iPod.",
    jednotka: "počet",
  },
  {
    klic: "zarizeni.pocitac",
    nazev: "Počítač",
    vyznam:
      "Návštěva z Windows, macOS, ChromeOS nebo desktopového Linuxu. iPad hlášený jen jako Macintosh zůstane počítač.",
    jednotka: "počet",
  },
  {
    klic: "zarizeni.ostatni",
    nazev: "Ostatní zařízení",
    vyznam: "Návštěva, kterou tři předchozí skupiny nepoznají, včetně prázdné hlavičky.",
    jednotka: "počet",
  },
  {
    klic: "oblast.trebonsko",
    nazev: "Třeboňsko",
    vyznam:
      "Odhad veřejné IP uvnitř správního obvodu ORP Třeboň. Není to město Třeboň, GPS ani uložená poloha.",
    jednotka: "počet",
  },
  {
    klic: "oblast.mimo_trebonsko",
    nazev: "Mimo Třeboňsko",
    vyznam: "Odhad veřejné IP vně polygonu ORP Třeboň.",
    jednotka: "počet",
  },
  {
    klic: "oblast.neurceno",
    nazev: "Neurčená oblast",
    vyznam: "Chybějící, neplatný odhad, nebo cizí země na bodu uvnitř ORP.",
    jednotka: "počet",
  },
  {
    klic: "pohledy.*.prvni",
    nazev: "První otevření pohledu",
    vyznam:
      "První otevření pohledu dnes, zítra, víkend nebo týden během návštěvy. Stejný pohled po obnovení se nepočítá znovu. Týden není sedmidenní pohled kulturní BRÁNY.",
    jednotka: "počet",
  },
  {
    klic: "pohledy.*.dalsi",
    nazev: "Další otevření pohledu",
    vyznam: "Skutečné pozdější otevření jiného stavu téhož pohledu během téže návštěvy.",
    jednotka: "počet",
  },
  {
    klic: "prochazeni.*.delsi",
    nazev: "Delší seznam",
    vyznam:
      "Jednou za pohled a návštěvu: konec seznamu není vidět v počáteční ploše. Není to procento scrollování.",
    jednotka: "počet",
  },
  {
    klic: "prochazeni.*.konec",
    nazev: "Dosažený konec",
    vyznam:
      "Jednou za pohled a návštěvu: seznam byl delší, návštěvník jím pohnul a konec se dostal do plochy. Nepřevýší počet delších seznamů.",
    jednotka: "počet",
  },
  {
    klic: "dobaSetrvaniSoucetMs",
    nazev: "Součet doby setrvání",
    vyznam: "Součet doby v popředí u návštěv, které délku ohlásily. Otevřená záložka se při sběru omezí, do souhrnu už vstupuje hotové číslo.",
    jednotka: "milisekunda",
  },
  {
    klic: "dobaSetrvaniPocet",
    nazev: "Návštěvy s dobou setrvání",
    vyznam: "Kolik návštěv do součtu doby přispělo. Průměr se dopočítá a neukládá.",
    jednotka: "počet",
  },
  {
    klic: "sdileniKlik",
    nazev: "Stisknutí sdílení",
    vyznam: "Stisk tlačítka Sdílet. Není to příchod ze sdíleného odkazu.",
    jednotka: "počet",
  },
  {
    klic: "zdroje.qr",
    nazev: "Příchod z QR",
    vyznam: "Návštěva, jejíž jediný zdroj je QR. Desktopový QR je její součást, ne další návštěva.",
    jednotka: "počet",
  },
  {
    klic: "qrDesktop",
    nazev: "Desktopový QR",
    vyznam: "Podmnožina příchodů z QR. Nepřevýší zdroje.qr.",
    jednotka: "počet",
  },
  {
    klic: "zdroje.sdileni",
    nazev: "Příchod ze sdíleného odkazu",
    vyznam: "Návštěva otevřená z adresy sdíleného odkazu. Není to stisk tlačítka Sdílet.",
    jednotka: "počet",
  },
  {
    klic: "zdroje.trebondnes",
    nazev: "Příchod z trebondnes.cz",
    vyznam: "Návštěva z trebondnes.cz. Není to QR ani sdílení.",
    jednotka: "počet",
  },
  {
    klic: "zdroje.ostatni",
    nazev: "Jiný rozpoznaný zdroj",
    vyznam: "Návštěva s jiným jednoznačným zdrojem, než jsou QR, sdílení a trebondnes.cz.",
    jednotka: "počet",
  },
  {
    klic: "zdroje.nerozpoznano",
    nazev: "Nerozpoznaný zdroj",
    vyznam: "Návštěva bez rozpoznaného zdroje. Na jednu návštěvu připadá nejvýš jeden zdroj.",
    jednotka: "počet",
  },
  {
    klic: "spendlikKlik",
    nazev: "Kliknutí na mapové špendlíky",
    vyznam:
      "Všechna kliknutí na odkaz mapy dohromady. Bez jednotlivých zastávek, bez rozdělení podle pohledů a bez žebříčku. Průměr na návštěvu se dopočítá.",
    jednotka: "počet",
  },
  {
    klic: "nakouknout",
    nazev: "Nakouknout do Třeboně",
    vyznam:
      "Proklik z NA KOLE na Třeboň po celý rok. Není to opačný proklik z kulturní BRÁNY. Podíl k návštěvám NA KOLE se dopočítá.",
    jednotka: "počet",
  },
  {
    klic: "plochaZobrazeni",
    nazev: "Zobrazení nabídky na plochu",
    vyznam: "Kolikrát se nabídka Přidat na plochu ukázala. Není to návštěva ani instalace.",
    jednotka: "počet",
  },
  {
    klic: "plochaKlik",
    nazev: "Klepnutí na Přidat",
    vyznam: "Klepnutí na přidání na plochu. Není to potvrzená instalace.",
    jednotka: "počet",
  },
  {
    klic: "plochaZavreni",
    nazev: "Zavření nabídky na plochu",
    vyznam: "Zavření nabídky bez přidání.",
    jednotka: "počet",
  },
];

export const ODVOZENE_UKAZATELE: readonly OdvozenyUkazatel[] = [
  {
    klic: "prumerDobySetrvaniMs",
    nazev: "Průměrná doba setrvání",
    vyznam: "Součet doby dělený počtem návštěv, které dobu ohlásily. Nula ve jmenovateli znamená, že průměr není.",
    jednotka: "milisekunda",
    vzorec: "dobaSetrvaniSoucetMs / dobaSetrvaniPocet",
    ukladaSe: false,
  },
  {
    klic: "prumerSpendlikuNaNavstevu",
    nazev: "Průměr kliknutí na špendlík",
    vyznam: "Kliknutí na špendlíky dělená návštěvami téhož dne nebo sečteného období. Nula návštěv znamená, že průměr není.",
    jednotka: "podíl",
    vzorec: "spendlikKlik / navstevy",
    ukladaSe: false,
  },
  {
    klic: "podilNakouknuti",
    nazev: "Podíl Nakouknutí",
    vyznam: "Prokliky na Třeboň po celý rok dělené návštěvami NA KOLE. Nula návštěv znamená, že podíl není.",
    jednotka: "podíl",
    vzorec: "nakouknout / navstevy",
    ukladaSe: false,
  },
  {
    klic: "podilPlochyNaNavstevy",
    nazev: "Podíl klepnutí na Přidat",
    vyznam:
      "Sto násobek klepnutí na Přidat dělený návštěvami téhož období. Klepnutí není instalace. Nula návštěv znamená, že podíl není.",
    jednotka: "procento",
    vzorec: "(100 * plochaKlik) / navstevy",
    ukladaSe: false,
  },
];

function spolecnyUkazatel(
  klic: string,
  nazev: string,
  vyznam: string,
  jednotka = "počet",
): UkazatelAnalytiky {
  return { klic, nazev, vyznam, jednotka };
}

const VYZNAM_CASTI_MESTA =
  "Společná návštěva, která vstoupila do města. Není to kulturní návštěva.";
const VYZNAM_CASTI_KOLA =
  "Společná návštěva, která vstoupila do NA KOLE. Není to samostatně měřená návštěva NA KOLE.";
const VYZNAM_PRECHODU = "Přechod mezi částmi. K ukazateli celkem se nepřičítá.";
const VYZNAM_POHLEDU =
  "Součet prvního a dalšího otevření pohledu ve společné návštěvě. Není to samostatně měřený počet zobrazení. Oba uložené počty musí být přítomné, jinak údaj chybí a není nula.";

export const UKAZATELE_SPOLECNE: readonly UkazatelAnalytiky[] = [
  spolecnyUkazatel("celkem", "CELKEM", "Jedna společná návštěva BRÁNY. Není to součet kulturních návštěv a návštěv NA KOLE."),
  spolecnyUkazatel("casti.mesto", "Společná návštěva města", VYZNAM_CASTI_MESTA),
  spolecnyUkazatel("casti.kolo", "Společná návštěva NA KOLE", VYZNAM_CASTI_KOLA),
  spolecnyUkazatel("prechody.mesto-kolo", "Přechod z města do NA KOLE", VYZNAM_PRECHODU),
  spolecnyUkazatel("prechody.kolo-mesto", "Přechod z NA KOLE do města", VYZNAM_PRECHODU),
  spolecnyUkazatel("novi", "Noví ve společné návštěvě", "Značka nové společné návštěvy. Počítá se jen když je společná návštěva jedna, aby se obě části nesčítaly."),
  spolecnyUkazatel("vracejici", "Vracející se ve společné návštěvě", "Značka vracející se společné návštěvy. Počítá se jen když je společná návštěva jedna."),
  spolecnyUkazatel("spusteni.ikona", "Spuštění z ikony ve společné návštěvě", "Způsob spuštění společné návštěvy. Není to součet spuštění obou částí."),
  spolecnyUkazatel("spusteni.prohlizec", "Spuštění z prohlížeče ve společné návštěvě", "Způsob spuštění společné návštěvy. Není to součet spuštění obou částí."),
  ...ANALYTIKA_ZARIZENI.map((klic) =>
    spolecnyUkazatel(`zarizeni.${klic}`, `Zařízení ${klic}`, "Zařízení společné návštěvy. Není to součet zařízení obou částí."),
  ),
  ...ANALYTIKA_OBLASTI.map((klic) =>
    spolecnyUkazatel(`oblast.${klic}`, `Oblast ${klic}`, "Odhad oblasti společné návštěvy. Není to GPS ani součet oblastí obou částí."),
  ),
  ...ANALYTIKA_ZDROJE.map((klic) =>
    spolecnyUkazatel(`zdroje.${klic}`, `Zdroj ${klic}`, "Jeden zdroj společné návštěvy. WhatsApp tu zdrojem není."),
  ),
  spolecnyUkazatel("qrDesktop", "Desktopový QR", "Desktopový QR je součástí zdroje qr, ne další společná návštěva."),
  ...BRANA_ANALYTIKA_POHLEDY.map((pohled) =>
    spolecnyUkazatel(`pohledy.mesto.${pohled}`, `Pohled města ${pohled}`, VYZNAM_POHLEDU),
  ),
  ...ANALYTIKA_POHLEDY.map((pohled) =>
    spolecnyUkazatel(`pohledy.kolo.${pohled}`, `Pohled NA KOLE ${pohled}`, VYZNAM_POHLEDU),
  ),
  ...BRANA_ANALYTIKA_POHLEDY.map((pohled) =>
    spolecnyUkazatel(`prochazeni.mesto.${pohled}.konec`, `Konec procházení města ${pohled}`, "Dosažený konec seznamu ve společné návštěvě města. Není to kulturní scroll."),
  ),
  ...ANALYTIKA_POHLEDY.map((pohled) =>
    spolecnyUkazatel(`prochazeni.kolo.${pohled}.konec`, `Konec procházení NA KOLE ${pohled}`, "Dosažený konec seznamu ve společné návštěvě NA KOLE."),
  ),
  spolecnyUkazatel("proklikTrebon", "Kulturní proklik", "Kliknutí ze zápatí města na Třeboň po celý rok. Není to Nakouknout."),
  spolecnyUkazatel("nakouknout", "Nakouknout", "Kliknutí Nakouknout ve společné návštěvě. Není to kulturní proklik."),
  spolecnyUkazatel("spendlikKlik", "Špendlík", "Souhrnné kliknutí na špendlík ve společném dni."),
  spolecnyUkazatel("sdileniKlik.mesto", "Stisk sdílení ve městě", "Stisk tlačítka Sdílet ve městě. Není to příchod ze sdíleného odkazu."),
  spolecnyUkazatel("sdileniKlik.kolo", "Stisk sdílení v NA KOLE", "Stisk tlačítka Sdílet v NA KOLE. Není to příchod ze sdíleného odkazu."),
  spolecnyUkazatel("plocha.mesto.zobrazeni", "Zobrazení plochy ve městě", "Zobrazení nabídky Přidat na plochu ve městě. Není to instalace."),
  spolecnyUkazatel("plocha.mesto.klik", "Klepnutí na plochu ve městě", "Klepnutí na nabídku ve městě. Není to potvrzená instalace."),
  spolecnyUkazatel("plocha.mesto.zavreni", "Zavření plochy ve městě", "Zavření nabídky ve městě."),
  spolecnyUkazatel("plocha.kolo.zobrazeni", "Zobrazení plochy v NA KOLE", "Zobrazení nabídky Přidat na plochu v NA KOLE. Není to instalace."),
  spolecnyUkazatel("plocha.kolo.klik", "Klepnutí na plochu v NA KOLE", "Klepnutí na nabídku v NA KOLE. Není to potvrzená instalace."),
  spolecnyUkazatel("plocha.kolo.zavreni", "Zavření plochy v NA KOLE", "Zavření nabídky v NA KOLE."),
];

export const ODVOZENE_SPOLECNE: readonly OdvozenyUkazatel[] = [
  {
    klic: "prumerDobySetrvaniCelkemMs",
    nazev: "Průměr doby setrvání CELKEM",
    vyznam:
      "Součet milisekund města a NA KOLE dělený počtem společných návštěv, které dobu skutečně ohlásily. Není to dělení ukazatelem celkem ani součtem počtů obou částí. Nevyužitá část je nula milisekund. Den bez jediné milisekundy průměr nemá a nenahrazuje se nulou.",
    jednotka: "milisekunda",
    vzorec: "(setrvani.mesto.soucetMs + setrvani.kolo.soucetMs) / setrvani.navstevy",
    ukladaSe: false,
  },
  {
    klic: "prumerDobySetrvaniMestaMs",
    nazev: "Průměr doby setrvání města",
    vyznam:
      "Milisekundy města dělené počtem hlášení města. Kulturní historie tuto dobu nemá. Před zahájením se nedoplňuje nulou.",
    jednotka: "milisekunda",
    vzorec: "setrvani.mesto.soucetMs / setrvani.mesto.pocet",
    ukladaSe: false,
  },
];

export const POZNAMKA_VYLOUCENI =
  "Vlastní zařízení správce se do souhrnů nezapočítává. Rozhodnutí vzniká před zápisem a v souhrnu nezůstává identifikátor zařízení.";

export const POZNAMKA_POROVNANI =
  "Období se do souboru neskládá. Meziroční okno se spočítá ze stejných kalendářních dnů jednotlivých let, aniž by se uložené dny měnily.";

export type ZalohaAnalytiky = {
  verzeFormatu: typeof ANALYTIKA_VERZE_ZALOHY;
  cast: typeof ANALYTIKA_CAST;
  casovePasmo: typeof ANALYTIKA_PASMO;
  ucel: "kompletni-historie" | "bez-kulturniho-dokumentu";
  vytvoreno: string;
  minOdchodNavstevyMs: typeof NAVSTEVA_MIN_ODCHOD_MS;
  skluzPrirazeniMs: typeof SKLUZ_PRIRAZENI_MS;
  definiceNavstevy: string;
  pravidlaPrirazeni: string[];
  vztahKBudoucimuCelku: string;
  porovnavani: string;
  vylouceniVlastnichZarizeni: string;
  poznamkaDokladu: string;
  stavDat: "prazdna" | "sMezerami" | "souvisla";
  rozsah: { od: string; do: string } | null;
  chybejiciMesice: string[];
  ukazatele: UkazatelAnalytiky[];
  odvozeneUkazatele: OdvozenyUkazatel[];
  ukazateleSpolecne: UkazatelAnalytiky[];
  odvozeneUkazateleSpolecne: OdvozenyUkazatel[];
  ukazateleKulturni: UkazatelAnalytiky[];
  /**
   * Produkční den zahájení. Zůstává prázdný, dokud není schválený.
   * Zkušební den v náhledu se do tohoto pole nezapisuje.
   */
  zahajeniSpolecne: string | null;
  kulturni:
    | { stav: "nepripojena" }
    | { stav: "neexistuje" }
    | { stav: "dokument"; dokument: BranaAnalytikaDokument };
  mesice: MesicAnalytiky[];
};

export function prazdnyDenAnalytiky(): DenAnalytiky {
  const pohledy = {} as Record<PohledAnalytiky, DvojicePohledu>;
  const prochazeni = {} as Record<PohledAnalytiky, PruchodPohledu>;
  for (const pohled of ANALYTIKA_POHLEDY) {
    pohledy[pohled] = { prvni: 0, dalsi: 0 };
    prochazeni[pohled] = { delsi: 0, konec: 0 };
  }

  const zarizeni = {} as Record<ZarizeniAnalytiky, number>;
  for (const klic of ANALYTIKA_ZARIZENI) zarizeni[klic] = 0;

  const oblast = {} as Record<OblastAnalytiky, number>;
  for (const klic of ANALYTIKA_OBLASTI) oblast[klic] = 0;

  const zdroje = {} as Record<ZdrojAnalytiky, number>;
  for (const klic of ANALYTIKA_ZDROJE) zdroje[klic] = 0;

  return {
    navstevy: 0,
    novi: 0,
    vracejici: 0,
    spusteni: { ikona: 0, prohlizec: 0 },
    zarizeni,
    oblast,
    pohledy,
    prochazeni,
    dobaSetrvaniSoucetMs: 0,
    dobaSetrvaniPocet: 0,
    sdileniKlik: 0,
    zdroje,
    qrDesktop: 0,
    spendlikKlik: 0,
    nakouknout: 0,
    plochaZobrazeni: 0,
    plochaKlik: 0,
    plochaZavreni: 0,
  };
}

export function prazdnyMesicAnalytiky(mesic: string): MesicAnalytiky {
  return {
    verze: ANALYTIKA_VERZE,
    cast: ANALYTIKA_CAST,
    casovePasmo: ANALYTIKA_PASMO,
    mesic,
    dny: {},
  };
}
