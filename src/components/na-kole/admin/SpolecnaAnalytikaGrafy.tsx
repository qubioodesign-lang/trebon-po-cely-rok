"use client";

import { useState, type ComponentType } from "react";
import type { BranaAnalytikaGrafObdobi, PodkladyGrafuBrany } from "@/lib/brana/analytika/grafy";
import {
  textDobyNaKole,
  textPoctuNaKole,
  type ObdobiGrafu,
  type PodkladyObdobi,
} from "@/lib/na-kole/analytika/grafy";
import {
  textHraniceIntegrace,
  type PrehledSpolecny,
  type RadaSpolecna,
} from "@/lib/na-kole/analytika/grafy-spolecne";
import type { BodGrafuNaKole } from "@/lib/na-kole/analytika/grafy";
import {
  GrafKrivek,
  StazeniHistorie,
  krivka,
} from "@/components/na-kole/admin/NaKoleAdminAnalytikaGrafy";

const AKTIVNI = "min-h-11 rounded-sm border border-text/40 px-3 text-sm font-medium text-text";
const NEAKTIVNI = "min-h-11 rounded-sm border border-text-velmiJemny/30 px-3 text-sm font-light text-text-jemny";

const PREHLEDY = [
  { id: "celkem", label: "CELKEM" },
  { id: "mesto", label: "VE MĚSTĚ" },
  { id: "kolo", label: "NA KOLE" },
] as const;

const OBDOBI = [
  { id: 7, label: "7 dní" },
  { id: 30, label: "30 dní" },
  { id: 90, label: "90 dní" },
  { id: 365, label: "Rok" },
] as const;

const KARTY: { nadpis: string; popis: string; klice: { klic: string; nazev: string }[] }[] = [
  {
    nadpis: "Společné návštěvy",
    popis: "Každá řada má vlastní význam. Společná návštěva, která vstoupila do města, není kulturní návštěva. Společná návštěva, která vstoupila do NA KOLE, není samostatně měřená návštěva NA KOLE.",
    klice: [
      { klic: "celkem", nazev: "CELKEM" },
      { klic: "casti.mesto", nazev: "Vstup do města" },
      { klic: "casti.kolo", nazev: "Vstup do NA KOLE" },
    ],
  },
  {
    nadpis: "Přechody",
    popis: "Oba směry jsou samostatné řady. Nepřičítají se ke společným návštěvám.",
    klice: [
      { klic: "prechody.mesto-kolo", nazev: "Město → NA KOLE" },
      { klic: "prechody.kolo-mesto", nazev: "NA KOLE → město" },
    ],
  },
  {
    nadpis: "Noví a vracející se",
    popis: "Značka jedné společné návštěvy. Součet obou částí by tutéž návštěvu započítal dvakrát.",
    klice: [
      { klic: "novi", nazev: "Noví" },
      { klic: "vracejici", nazev: "Vracející se" },
    ],
  },
  {
    nadpis: "Spuštění",
    popis: "Způsob spuštění společné návštěvy. Není to součet spuštění města a NA KOLE.",
    klice: [
      { klic: "spusteni.ikona", nazev: "Ikona" },
      { klic: "spusteni.prohlizec", nazev: "Prohlížeč" },
    ],
  },
  {
    nadpis: "Zařízení",
    popis: "Zařízení společné návštěvy. Není to součet zařízení obou částí.",
    klice: [
      { klic: "zarizeni.android", nazev: "Android" },
      { klic: "zarizeni.ios", nazev: "iPhone / iOS" },
      { klic: "zarizeni.pocitac", nazev: "Počítač" },
      { klic: "zarizeni.ostatni", nazev: "Ostatní" },
    ],
  },
  {
    nadpis: "Oblast",
    popis: "Odhad oblasti společné návštěvy podle ORP. Není to GPS ani součet oblastí obou částí.",
    klice: [
      { klic: "oblast.trebonsko", nazev: "Třeboňsko" },
      { klic: "oblast.mimo_trebonsko", nazev: "Mimo Třeboňsko" },
      { klic: "oblast.neurceno", nazev: "Neurčeno" },
    ],
  },
  {
    nadpis: "Zdroj společné návštěvy",
    popis: "Jeden zdroj na společnou návštěvu. WhatsApp tu zdrojem není a zůstává ve městě. Desktopový QR je součástí QR.",
    klice: [
      { klic: "zdroje.qr", nazev: "QR" },
      { klic: "qrDesktop", nazev: "Desktopový QR" },
      { klic: "zdroje.sdileni", nazev: "Sdílení" },
      { klic: "zdroje.trebondnes", nazev: "trebondnes.cz" },
      { klic: "zdroje.ostatni", nazev: "Ostatní" },
      { klic: "zdroje.nerozpoznano", nazev: "Nerozpoznáno" },
    ],
  },
  {
    nadpis: "Pohledy společné návštěvy ve městě",
    popis: "Otevření pohledu ve společné návštěvě. Není to kulturní počet zobrazení.",
    klice: [
      { klic: "pohledy.mesto.dnes", nazev: "Dnes" },
      { klic: "pohledy.mesto.zitra", nazev: "Zítra" },
      { klic: "pohledy.mesto.vikend", nazev: "Víkend" },
      { klic: "pohledy.mesto.7-dni", nazev: "7 dní" },
      { klic: "pohledy.mesto.vyhled", nazev: "Výhled" },
    ],
  },
  {
    nadpis: "Pohledy společné návštěvy v NA KOLE",
    popis: "Otevření pohledu ve společné návštěvě. Není to samostatně měřená návštěva NA KOLE.",
    klice: [
      { klic: "pohledy.kolo.dnes", nazev: "Dnes" },
      { klic: "pohledy.kolo.zitra", nazev: "Zítra" },
      { klic: "pohledy.kolo.vikend", nazev: "Víkend" },
      { klic: "pohledy.kolo.tyden", nazev: "Týden" },
    ],
  },
  {
    nadpis: "Konec procházení",
    popis: "Dosažený konec seznamu ve společné návštěvě. Kulturní scroll zůstává ve městě.",
    klice: [
      { klic: "prochazeni.mesto.dnes.konec", nazev: "Město dnes" },
      { klic: "prochazeni.mesto.zitra.konec", nazev: "Město zítra" },
      { klic: "prochazeni.mesto.vikend.konec", nazev: "Město víkend" },
      { klic: "prochazeni.mesto.7-dni.konec", nazev: "Město 7 dní" },
      { klic: "prochazeni.mesto.vyhled.konec", nazev: "Město výhled" },
      { klic: "prochazeni.kolo.dnes.konec", nazev: "NA KOLE dnes" },
      { klic: "prochazeni.kolo.zitra.konec", nazev: "NA KOLE zítra" },
      { klic: "prochazeni.kolo.vikend.konec", nazev: "NA KOLE víkend" },
      { klic: "prochazeni.kolo.tyden.konec", nazev: "NA KOLE týden" },
    ],
  },
  {
    nadpis: "Prokliky",
    popis: "Kulturní proklik, Nakouknout a špendlík jsou tři samostatné řady.",
    klice: [
      { klic: "proklikTrebon", nazev: "Proklik města" },
      { klic: "nakouknout", nazev: "Nakouknout" },
      { klic: "spendlikKlik", nazev: "Špendlík" },
    ],
  },
  {
    nadpis: "Stisk sdílení",
    popis: "Stisk tlačítka. Není to příchod ze sdíleného odkazu.",
    klice: [
      { klic: "sdileniKlik.mesto", nazev: "Město" },
      { klic: "sdileniKlik.kolo", nazev: "NA KOLE" },
    ],
  },
  {
    nadpis: "Přidat na plochu ve společné návštěvě",
    popis: "Zobrazení, klepnutí a zavření. Klepnutí není potvrzená instalace a k společným návštěvám se nepřičítá.",
    klice: [
      { klic: "plocha.mesto.zobrazeni", nazev: "Město zobrazení" },
      { klic: "plocha.mesto.klik", nazev: "Město klepnutí" },
      { klic: "plocha.mesto.zavreni", nazev: "Město zavření" },
      { klic: "plocha.kolo.zobrazeni", nazev: "NA KOLE zobrazení" },
      { klic: "plocha.kolo.klik", nazev: "NA KOLE klepnutí" },
      { klic: "plocha.kolo.zavreni", nazev: "NA KOLE zavření" },
    ],
  },
];

type Prehled = (typeof PREHLEDY)[number]["id"];

type Spolecne =
  | { stav: "mimoTest" }
  | { stav: "nedostupne" }
  | {
      stav: "pripraveno";
      zkusebni: boolean;
      zahajeni: string | null;
      podklady: Record<ObdobiGrafu, PrehledSpolecny>;
    };

type Kolo =
  | { stav: "mimoTest" }
  | { stav: "nedostupne" }
  | { stav: "poskozeno" }
  | { stav: "pripraveno"; podklady: Record<ObdobiGrafu, PodkladyObdobi> };

type Mesto =
  | { stav: "pripraveno"; podklady: Record<BranaAnalytikaGrafObdobi, PodkladyGrafuBrany> }
  | { stav: "poskozeno" }
  | { stav: "nedostupne" };

function textSouctu(rada: RadaSpolecna | undefined, doba = false): string {
  if (!rada || rada.stav === "nezahajeno") return "Měření ještě nezačalo.";
  if (rada.stav === "nedostupne") return "nedostupné";
  if (rada.stav !== "cislo" || rada.soucet === null) return "Údaj nelze vypočítat.";
  return doba ? textDobyNaKole(rada.soucet) : textPoctuNaKole(rada.soucet);
}

function poznamkaPoctu(zahajeni: string, bod: BodGrafuNaKole): string {
  if (bod.stav === "cislo" && bod.hodnota !== null) return textPoctuNaKole(bod.hodnota);
  if (bod.do < zahajeni) return "Před zahájením společného měření.";
  if (bod.stav === "nelze") return "Údaj nelze vypočítat.";
  return "nedostupné";
}

function poznamkaDoby(zahajeni: string, bod: BodGrafuNaKole): string {
  if (bod.stav === "cislo" && bod.hodnota !== null) return textDobyNaKole(bod.hodnota);
  if (bod.do < zahajeni) return "Před zahájením společného měření.";
  if (bod.stav === "nelze") return "Údaj nelze vypočítat.";
  return "nedostupné";
}

function GrafyCelkem({ data, zahajeni }: { data: PrehledSpolecny; zahajeni: string }) {
  return (
    <>
      {KARTY.map((karta) => {
        const prvni = data.rady[karta.klice[0]?.klic ?? ""];
        if (!prvni) return null;
        return (
          <GrafKrivek
            key={`${data.obdobi}-${karta.nadpis}`}
            nadpis={karta.nadpis}
            popis={karta.popis}
            souhrn={karta.klice.map((polozka) => `${polozka.nazev} ${textSouctu(data.rady[polozka.klic])}`).join(". ")}
            body={prvni.rada}
            krivky={karta.klice.map((polozka, index) =>
              krivka(polozka.nazev, index, data.rady[polozka.klic]?.rada ?? [], (bod) => poznamkaPoctu(zahajeni, bod)),
            )}
          />
        );
      })}
      <GrafKrivek
        key={`${data.obdobi}-doba`}
        nadpis="Doba setrvání CELKEM"
        popis="Průměr z unikátních společných návštěv, které dobu skutečně ohlásily. Nevyužitá část je nula milisekund. Den bez jediné milisekundy průměr nemá a nenahrazuje se nulou."
        souhrn={textSouctu(data.dobaCelkem, true)}
        body={data.dobaCelkem.rada}
        osa={(hodnota) => textDobyNaKole(hodnota)}
        krivky={[krivka("Průměr", 0, data.dobaCelkem.rada, (bod) => poznamkaDoby(zahajeni, bod))]}
      />
    </>
  );
}

export function SpolecnaAnalytikaGrafy({
  mesto,
  kolo,
  spolecne,
  grafMesta: GrafMesta,
  grafKola: GrafKola,
}: {
  mesto: Mesto;
  kolo: Kolo;
  spolecne: Spolecne;
  grafMesta: ComponentType<{
    podklady: Record<BranaAnalytikaGrafObdobi, PodkladyGrafuBrany>;
    vybraneObdobi?: BranaAnalytikaGrafObdobi;
    skrytVolbuObdobi?: boolean;
  }>;
  grafKola: ComponentType<{
    podklady: Record<ObdobiGrafu, PodkladyObdobi>;
    vybraneObdobi?: ObdobiGrafu;
    skrytVolbuObdobi?: boolean;
  }>;
}) {
  const [prehled, setPrehled] = useState<Prehled>("celkem");
  const [obdobi, setObdobi] = useState<ObdobiGrafu>(30);
  const data = spolecne.stav === "pripraveno" ? spolecne.podklady[obdobi] : null;
  const zahajeni = spolecne.stav === "pripraveno" ? spolecne.zahajeni : null;
  const mereniBezi = zahajeni !== null;

  return (
    <div className="min-w-0 max-w-full space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="brana-nadpis-sekce text-text">Analytika</h2>
          <StazeniHistorie />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Přehled">
          {PREHLEDY.map((volba) => {
            const aktivni = volba.id === prehled;
            return (
              <button
                key={volba.id}
                type="button"
                aria-pressed={aktivni}
                onClick={() => setPrehled(volba.id)}
                className={aktivni ? AKTIVNI : NEAKTIVNI}
              >
                {volba.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Období">
          {OBDOBI.map((volba) => {
            const aktivni = volba.id === obdobi;
            return (
              <button
                key={volba.id}
                type="button"
                aria-pressed={aktivni}
                onClick={() => setObdobi(volba.id)}
                className={aktivni ? AKTIVNI : NEAKTIVNI}
              >
                {volba.label}
              </button>
            );
          })}
        </div>
        {spolecne.stav === "pripraveno" && spolecne.zkusebni && zahajeni !== null ? (
          <p className="brana-text-jemny">
            Zkušební hranice integrace {textHraniceIntegrace(zahajeni)}. Dny před ní jsou dosavadní samostatná historie. Produkční datum zahájení zůstává prázdné. Samostatné řady města a NA KOLE na této hranici nemění vzorec.
            {obdobi === 365 ? " Rok je po měsících a nemá předchozí období." : ""}
          </p>
        ) : mereniBezi && zahajeni !== null ? (
          <p className="brana-text-jemny">
            Společné měření od {textHraniceIntegrace(zahajeni)}. Dny před ním se nedoplňují nulou. Samostatné řady města a NA KOLE na této hranici nemění vzorec.
            {obdobi === 365 ? " Rok je po měsících a nemá předchozí období." : ""}
          </p>
        ) : spolecne.stav === "nedostupne" ? (
          <p className="brana-text-jemny">Společné součty se nepodařilo načíst. Toto není nulová návštěvnost.</p>
        ) : (
          <p className="brana-text-jemny">Produkční datum zahájení zůstává prázdné. Společné měření ještě nezačalo.</p>
        )}
      </div>

      {prehled === "celkem" && mereniBezi && zahajeni !== null && data ? (
        <GrafyCelkem data={data} zahajeni={zahajeni} />
      ) : null}
      {prehled === "celkem" && !mereniBezi && spolecne.stav !== "nedostupne" ? (
        <p className="brana-text-jemny">Společné měření ještě nezačalo. Nuly se nedoplňují.</p>
      ) : null}

      {prehled === "mesto" ? (
        <>
          {mesto.stav === "pripraveno" ? (
            <GrafMesta podklady={mesto.podklady} vybraneObdobi={obdobi} skrytVolbuObdobi />
          ) : (
            <p className="brana-text">
              {mesto.stav === "poskozeno"
                ? "Uložená analytika je poškozená a nebyla přepsána. Součty se nezobrazují jako nuly."
                : "Analytiku se nepodařilo načíst. Toto není nulová návštěvnost."}
            </p>
          )}
          {data && mereniBezi && zahajeni !== null ? (
            <GrafKrivek
              key={`${obdobi}-doba-mesta`}
              nadpis="Doba setrvání města"
              popis="Jen společné měření města. Kulturní historie tuto dobu nemá, proto se před zahájením nedoplňuje nulou."
              souhrn={textSouctu(data.dobaMesta, true)}
              body={data.dobaMesta.rada}
              osa={(hodnota) => textDobyNaKole(hodnota)}
              krivky={[
                krivka("Město", 0, data.dobaMesta.rada, (bod) => poznamkaDoby(zahajeni, bod)),
              ]}
            />
          ) : (
            <p className="brana-text-jemny">Doba setrvání města před zahájením společného měření není a nedoplňuje se nulou.</p>
          )}
        </>
      ) : null}

      {prehled === "kolo" ? (
        kolo.stav === "poskozeno" || kolo.stav === "nedostupne" ? (
          <p className="brana-text-jemny">
            {kolo.stav === "poskozeno"
              ? "Uložená analytika je poškozená a nebyla přepsána. Součty se nezobrazují jako nuly."
              : "Analytiku se nepodařilo načíst. Toto není nulová návštěvnost."}
          </p>
        ) : kolo.stav === "pripraveno" && mereniBezi ? (
          <GrafKola podklady={kolo.podklady} vybraneObdobi={obdobi} skrytVolbuObdobi />
        ) : (
          <p className="brana-text-jemny">
            Produkční datum zahájení zůstává prázdné. Společné měření ještě nezačalo. Nuly se nedoplňují.
          </p>
        )
      ) : null}
    </div>
  );
}
