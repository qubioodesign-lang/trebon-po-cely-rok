/**
 * Typy obsahu galerie.
 * Fotografie – jeden snímek; prolnutí – 2–3 snímky (postupné prolínání); video – rezervováno.
 */
import type { ZdrojNavstevnika } from "@/lib/zdroj-navstev";
import type { TypZarizeni } from "@/lib/zarizeni-navstevnika";
import type { ProlnutiCasovaniNastaveni } from "@/lib/prolnuti-casovani";

export type { ProlnutiCasovaniNastaveni } from "@/lib/prolnuti-casovani";
export type { ZdrojNavstevnika, TypZarizeni };
export type TypObsahu = "fotografie" | "prolnuti" | "video";

/** Položka galerie */
export interface Polozka {
  id: string;
  typ: TypObsahu;
  /** Jeden soubor – fotografie nebo video */
  soubor?: string;
  /** Dva až tři soubory – prolnutí (postupné prolínání) */
  soubory?: string[];
  popis: string;
  datumPorizeni: string | null;
  datumPublikace: string;
  poradi: number;
  aktivni: boolean;
  /** Celý autorský text prolnutí. U fotografie se nepoužívá. */
  autorskyText?: string;
  /** Nabídka Číst dál. Chybějící hodnota znamená vypnuto. */
  cistDalAktivni?: boolean;
}

/** Veřejná reprezentace položky pro frontend */
export interface PolozkaVerejna {
  id: string;
  typ: TypObsahu;
  /** URL jednoho souboru – fotografie / video */
  url?: string;
  /** URL více souborů – prolnutí */
  urls?: string[];
  popis: string;
  /** Nabídka Číst dál. Chybějící hodnota znamená vypnuto. Celý autorský text se sem neposílá. */
  cistDalAktivni?: boolean;
}

/** Souhrn metriky komunity – noví vs. vracející se návštěvníci */
export interface KomunitaObdobiSouhrn {
  noviNavstevnici: number;
  vracejiciSeNavstevnici: number;
  podilVracejicichSe: number;
}

export interface KomunitaSouhrn {
  celkem: KomunitaObdobiSouhrn;
  poslednich7Dni: KomunitaObdobiSouhrn;
}

/** Agregované metriky pro administraci */
export interface MetrikySouhrn {
  pocetNavstev: number;
  pocetVracejicichSeNavstevniku: number;
  pocetZobrazeniFotografii: number;
  pocetPosunuVpred: number;
  pocetNavratuZpet: number;
  procentoNavratu: number;
  pocetKliknutiChciSeVracet: number;
  pocetKliknutiNaBranu: number;
  pocetPovolenychUpozorneni: number;
  pocetKliknutiPridatNaPlochu: number;
  pocetNavstevZePlochy: number;
  pocetReplayProlnuti: number;
  /** Denní geografický graf. Null v řadě je neměřený nebo nedostupný den, ne nula. */
  geografie: GeografieGrafyAdmin;
}

/** Stejná období jako graf Geografie na BRÁNĚ. Výchozí je 30 dní. */
export const GEOGRAFIE_OBDOBI = [7, 30, 90, 365] as const;

export type GeografieObdobi = (typeof GEOGRAFIE_OBDOBI)[number];

export interface BodGeografieGrafu {
  od: string;
  do: string;
  rok: number;
  mesic: number;
  den: number | null;
  pocetDnu: number;
  nedostupnychDnu: number;
  trebonsko: number | null;
  mimo_trebonsko: number | null;
  neurceno: number | null;
}

export interface SouctyGeografieGrafu {
  trebonsko: number | null;
  mimo_trebonsko: number | null;
  neurceno: number | null;
}

export interface GeografieObdobiPodklady {
  obdobi: GeografieObdobi;
  rozliseni: "den" | "mesic";
  okno: { od: string; do: string };
  body: BodGeografieGrafu[];
  soucty: SouctyGeografieGrafu;
  procenta: SouctyGeografieGrafu;
}

export type GeografieGrafyAdmin = Record<GeografieObdobi, GeografieObdobiPodklady>;

/** Období časové analytiky. Výchozí pohled v administraci je 7 dní. */
export const METRIKY_DNU_OBDOBI = [7, 30, 90, 365] as const;

export type MetrikyDnuObdobi = (typeof METRIKY_DNU_OBDOBI)[number];

export const METRIKY_DNU_RADY = [
  "navstevy",
  "navstevniciNovi",
  "navstevniciVracejici",
  "navstevyZIkony",
  "klikChciSeVracet",
  "klikPridatNaPlochu",
] as const;

export type KlicMetrikDne = (typeof METRIKY_DNU_RADY)[number];

export type SouctyMetrikDne = Record<KlicMetrikDne, number | null>;

/** Jeden bod grafu. Null znamená neměřený den, ne nulu. */
export interface BodMetrikDne {
  od: string;
  do: string;
  rok: number;
  mesic: number;
  den: number | null;
  pocetDnu: number;
  nedostupnychDnu: number;
  navstevy: number | null;
  navstevniciNovi: number | null;
  navstevniciVracejici: number | null;
  navstevyZIkony: number | null;
  klikChciSeVracet: number | null;
  klikPridatNaPlochu: number | null;
}

export interface MetrikyDnuObdobiPodklady {
  obdobi: MetrikyDnuObdobi;
  rozliseni: "den" | "mesic";
  /** Pražský den první sledované události. Null znamená, že měření ještě nezačalo. */
  merenoOd: string | null;
  okno: { od: string; do: string };
  /** Jen u 7, 30 a 90 dní a jen když jsou obě období celá po začátku měření. */
  predchoziOkno: { od: string; do: string } | null;
  body: BodMetrikDne[];
  soucty: SouctyMetrikDne;
  souctyPredchozi: SouctyMetrikDne | null;
  zmenaProcent: SouctyMetrikDne | null;
}

export type MetrikyPoDnechGrafy = Record<MetrikyDnuObdobi, MetrikyDnuObdobiPodklady>;

/** Souhrn analytics pro administraci */
export interface AnalyticsSouhrn {
  zdroje: Record<ZdrojNavstevnika, number>;
  navstevyPodleZarizeni: Record<TypZarizeni, number>;
  pushOdberyPodleZarizeni: Record<TypZarizeni, number>;
  fotografie: AnalyticsFotografieRadek[];
}

/** Řádek tabulky fotografií v analytics */
export interface AnalyticsFotografieRadek {
  polozkaId: string;
  popis: string;
  zobrazeni: number;
  sdileni: number;
  replay: number;
  /** Kliknutí na Číst dál. Chybějící starší počítadlo se ukáže jako nula. */
  cistDal: number;
}

/** Jeden bod samostatného grafu Číst dál. Null znamená neměřený den, ne nulu. */
export interface BodCistDalDne {
  od: string;
  do: string;
  rok: number;
  mesic: number;
  den: number | null;
  pocetDnu: number;
  nedostupnychDnu: number;
  klikCistDal: number | null;
}

export interface CistDalDnuSoucty {
  klikCistDal: number | null;
}

export interface CistDalDnuObdobiPodklady {
  obdobi: MetrikyDnuObdobi;
  rozliseni: "den" | "mesic";
  /** Pražský den první zaznamenané události Číst dál. Null znamená, že měření ještě nezačalo. */
  merenoOd: string | null;
  okno: { od: string; do: string };
  predchoziOkno: { od: string; do: string } | null;
  body: BodCistDalDne[];
  soucty: CistDalDnuSoucty;
  souctyPredchozi: CistDalDnuSoucty | null;
  zmenaProcent: CistDalDnuSoucty | null;
}

export type CistDalPoDnechGrafy = Record<MetrikyDnuObdobi, CistDalDnuObdobiPodklady>;

/** Typy událostí pro měření návratů */
export type TypUdalostiMetriky =
  | "navsteva"
  | "zobrazeni_fotografie"
  | "sdileni_fotografie"
  | "posun_vpred"
  | "navrat_zpet"
  | "klik_chci_se_vracet"
  | "klik_na_branu"
  | "povoleno_upozorneni"
  | "klik_pridat_na_plochu"
  | "navsteva_standalone"
  | "replay_prolnuti"
  | "klik_cist_dal"
  | "odchod_navstevy";

/** Kategorie místa odchodu návštěvníka ze stránky */
export type KategorieOdchoduNavstevy = "pribeh" | "chci_se_vracet" | "ostatni";

export interface ChovaniNavstevObdobiSouhrn {
  pocetNavstev: number;
  prumerDelkaMs: number;
  odchodPribeh: number;
  odchodChciSeVracet: number;
  odchodOstatni: number;
}

export interface ChovaniNavstevnikuSouhrn {
  celkem: ChovaniNavstevObdobiSouhrn;
  poslednich7Dni: ChovaniNavstevObdobiSouhrn;
}

/** Payload pro záznam metriky */
export interface PayloadMetriky {
  typ: TypUdalostiMetriky;
  polozkaId?: string;
  navstevnikId?: string;
  zdroj?: ZdrojNavstevnika;
  zarizeni?: TypZarizeni;
  /** Délka návštěvy v ms – u odchod_navstevy */
  delkaMs?: number;
  /** Odkud návštěvník odešel – u odchod_navstevy */
  odchod?: KategorieOdchoduNavstevy;
}

/** Dávka metrik z klienta */
export interface PayloadMetrikyBatch {
  udalosti: PayloadMetriky[];
}

/** Vzkaz návštěvníka pro Třeboň – bez jména a e-mailu */
export interface VzkazTreboni {
  id: string;
  text: string;
  vytvoreno: string;
}

/** Diagnostika Blob úložiště (serializovatelná pro klienta) */
export interface DiagnozaBlob {
  trvaleUloziste: boolean;
  maAutentizaci: boolean;
  lzeZalohovat: boolean;
  zalohaDoBlobu: boolean;
  jeBuild: boolean;
  prostredi: { vercel: boolean; nodeEnv: string };
  promenne: {
    BLOB_STORE_ID: boolean;
    BLOB_READ_WRITE_TOKEN: boolean;
    VERCEL_OIDC_TOKEN: boolean;
    OIDC_Z_HEADERU: boolean;
  };
  nahledStoreId: string | null;
  doporuceni: string | null;
}

/** Data administrace načtená na serveru */
export interface AdminData {
  polozky: Polozka[];
  metriky: MetrikySouhrn;
  komunita: KomunitaSouhrn;
  analytics: AnalyticsSouhrn;
  pocetPushOdberu: number;
  trvaleUloziste: boolean;
  lzeVytvoritZalohu: boolean;
  diagnoza: DiagnozaBlob;
  prolnutiCasovani: ProlnutiCasovaniNastaveni;
  desktopPozvankaFotografie: string | null;
  desktopPozvankaFotografieUrl: string;
  vzkazyTreboni: VzkazTreboni[];
  chovaniNavstevniku: ChovaniNavstevnikuSouhrn;
  /** Začátek rotace viditelných prolnutí. Null znamená, že rotace ještě neběží. */
  rotaceProlnutiOd: string | null;
  /** První aktivní položka uloženého pořadí. Push se řídí jí, ne otočenou galerií. */
  polozkaPosledniPublikace: Polozka | null;
  /** Denní řady pěti ukazatelů. Chybějící začátek měření není nula. */
  metrikyPoDnech: MetrikyPoDnechGrafy;
  /** Samostatná denní řada kliknutí na Číst dál. Chybějící začátek měření není nula. */
  cistDalPoDnech: CistDalPoDnechGrafy;
}

/** Chyby při načítání jednotlivých částí administrace */
export interface AdminChyby {
  uloziste?: string;
  polozky?: string;
  metriky?: string;
  vzkazyTreboni?: string;
}

/** Výsledek načtení administrace – data jsou vždy k dispozici, chyby odděleně */
export interface AdminVysledek {
  data: AdminData;
  chyby: AdminChyby;
}
