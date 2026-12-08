"use client";

import { useState } from "react";
import {
  RASTR_GRAFU,
  indexZPozice,
  indexyPopiskuOsy,
  maximumHodnot,
  popisekBodu,
  popisekOkna,
  popisekOsy,
  posunVyber,
  souradniceBodu,
  stropOsy,
  textCisla,
  usekyHodnot,
} from "@/lib/brana/admin/analytika-zobrazeni";
import {
  ANALYTIKA_GRAF_VYCHOZI_OBDOBI,
  podilySkupiny,
  textDobyNaKole,
  textPoctuNaKole,
  textProcentNaKole,
  textPrumeruNaKole,
  type BodGrafuNaKole,
  type ObdobiGrafu,
  type PodkladyObdobi,
  type RadaGrafu,
} from "@/lib/na-kole/analytika/grafy";
import { ANALYTIKA_POHLEDY, type PohledAnalytiky } from "@/lib/na-kole/analytika/typy";

const OBDOBI: ReadonlyArray<{ id: ObdobiGrafu; label: string }> = [
  { id: 7, label: "7 dní" },
  { id: 30, label: "30 dní" },
  { id: 90, label: "90 dní" },
  { id: 365, label: "Rok" },
];

const POHLEDY: ReadonlyArray<{ id: PohledAnalytiky; nazev: string }> = [
  { id: "dnes", nazev: "Dnes" },
  { id: "zitra", nazev: "Zítra" },
  { id: "vikend", nazev: "Víkend" },
  { id: "tyden", nazev: "Týden" },
];

const VZHLED = [
  { barva: "#1B3A4B", carka: undefined },
  { barva: "#C47A4A", carka: "7 4" },
  { barva: "#2E6B4F", carka: "2 3" },
  { barva: "#6A4C93", carka: "9 3 2 3" },
  { barva: "#A33B3B", carka: "2 2 6 2" },
] as const;

const TEXT_NELZE = "Údaj nelze vypočítat.";
const TEXT_NEZAHJENO = "Měření ještě nezačalo. Nuly se nedoplňují.";
const TEXT_NEDOSTUPNE = "nedostupné";

export type Krivka = {
  nazev: string;
  barva: string;
  carka?: string;
  hodnoty: (number | null)[];
  poznamka: (index: number) => string;
};

export function krivka(nazev: string, poradi: number, rada: RadaGrafu, poznamka: (bod: BodGrafuNaKole) => string): Krivka {
  const vzhled = VZHLED[poradi] ?? VZHLED[0];
  return {
    nazev,
    barva: vzhled.barva,
    carka: vzhled.carka,
    hodnoty: rada.map((bod) => (bod.stav === "cislo" ? bod.hodnota : null)),
    poznamka: (index) => poznamka(rada[index] ?? { od: "", do: "", rok: 0, mesic: 1, den: null, pocetDnu: 0, hodnota: null, stav: "chybi" }),
  };
}

function poznamkaPoctu(bod: BodGrafuNaKole): string {
  if (bod.stav === "nezahajeno") return "Před zahájením měření.";
  if (bod.stav === "chybi") return TEXT_NEDOSTUPNE;
  if (bod.stav === "nelze" || bod.hodnota === null) return TEXT_NELZE;
  return textPoctuNaKole(bod.hodnota);
}

function poznamkaPrumeru(bod: BodGrafuNaKole): string {
  if (bod.stav === "nezahajeno") return "Před zahájením měření.";
  if (bod.stav === "chybi") return TEXT_NEDOSTUPNE;
  if (bod.stav === "nelze" || bod.hodnota === null) return TEXT_NELZE;
  return textPrumeruNaKole(bod.hodnota);
}

function poznamkaDoby(bod: BodGrafuNaKole): string {
  if (bod.stav === "chybi") return "nedostupné";
  if (bod.stav === "nelze" || bod.hodnota === null) return TEXT_NELZE;
  return textDobyNaKole(bod.hodnota * 1000);
}

function poznamkaPohledu(bod: BodGrafuNaKole): string {
  if (bod.stav !== "cislo" || bod.hodnota === null) return poznamkaPoctu(bod);
  return `${textPoctuNaKole(bod.hodnota)} (první ${textPoctuNaKole(bod.prvni ?? 0)}, další ${textPoctuNaKole(bod.dalsi ?? 0)})`;
}

function poznamkaProchazeni(bod: BodGrafuNaKole): string {
  if (bod.stav === "chybi") return "nedostupné";
  if (bod.stav !== "cislo" || bod.hodnota === null) return TEXT_NELZE;
  return `${textProcentNaKole(bod.hodnota)} (konec ${textPoctuNaKole(bod.konec ?? 0)} z ${textPoctuNaKole(bod.delsi ?? 0)})`;
}

function textZmeny(zmena: number | null, maPredchozi: boolean, uplne: boolean): string | null {
  if (!maPredchozi) return null;
  if (!uplne) return "Období není úplné, proto změna není plně srovnatelná.";
  if (zmena === null) return "Změnu proti předchozímu období nelze spočítat.";
  const znamenko = zmena > 0 ? "+" : "";
  return `Změna proti předchozímu období: ${znamenko}${textCisla(zmena)} %.`;
}

function textPodilu(podily: Record<string, number | null> | null, klic: string): string {
  if (!podily || podily[klic] === null || podily[klic] === undefined) return "";
  return ` (${textProcentNaKole(podily[klic] ?? null)})`;
}

export function NaKoleAdminAnalytikaGrafy({
  podklady,
  vybraneObdobi,
  skrytVolbuObdobi = false,
}: {
  podklady: Record<ObdobiGrafu, PodkladyObdobi>;
  vybraneObdobi?: ObdobiGrafu;
  skrytVolbuObdobi?: boolean;
}) {
  const [vnitrni, setVnitrni] = useState<ObdobiGrafu>(ANALYTIKA_GRAF_VYCHOZI_OBDOBI);
  const obdobi = vybraneObdobi ?? vnitrni;
  const data = podklady[obdobi];
  const prazdne = data.navstevy.soucet === 0 && data.uplne;

  return (
    <div className="min-w-0 max-w-[600px] space-y-8">
      <div className="space-y-3">
        {skrytVolbuObdobi ? null : (
          <>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="brana-nadpis-sekce text-text">Analytika</h2>
          <StazeniHistorie />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Období">
          {OBDOBI.map((volba) => {
            const aktivni = volba.id === obdobi;
            return (
              <button
                key={volba.id}
                type="button"
                aria-pressed={aktivni}
                onClick={() => setVnitrni(volba.id)}
                className={
                  aktivni
                    ? "min-h-11 rounded-sm border border-text/40 px-3 text-sm font-medium text-text"
                    : "min-h-11 rounded-sm border border-text-velmiJemny/30 px-3 text-sm font-light text-text-jemny"
                }
              >
                {volba.label}
              </button>
            );
          })}
        </div>
          </>
        )}
        <p className="brana-text-jemny">{popisekOkna(data.okno, data.rozliseni)}</p>
        {data.uplne ? null : (
          <p className="brana-text-jemny">
            Období není úplné. Chybějící dny nejsou naměřená nula a součet není plně srovnatelný s jiným oknem.
          </p>
        )}
        {prazdne ? (
          <p className="brana-text-jemny">V tomto období zatím není žádná návštěva. Nula na grafu je naměřená nula.</p>
        ) : null}
      </div>

      <GrafNavstevnosti key={obdobi} data={data} />
      <GrafDvou
        key={`navrat-${obdobi}`}
        nadpis="Noví a vracející se"
        popis="Značka v tomto prohlížeči, ne unikátní osoba. Návštěva bez značky není v ani jedné skupině."
        souhrn={`Noví ${textPoctuNaKole(data.navratovost.soucetNovi)}. Vracející se ${textPoctuNaKole(data.navratovost.soucetVracejici)}.`}
        body={data.navratovost.novi}
        krivky={[
          krivka("Noví", 0, data.navratovost.novi, poznamkaPoctu),
          krivka("Vracející se", 1, data.navratovost.vracejici, poznamkaPoctu),
        ]}
      />
      <GrafSpusteni key={`spusteni-${obdobi}`} data={data} />
      <GrafZarizeni key={`zarizeni-${obdobi}`} data={data} />
      <GrafGeografie key={`geografie-${obdobi}`} data={data} />
      <GrafPohledu key={`pohledy-${obdobi}`} data={data} />
      <GrafProchazeni key={`prochazeni-${obdobi}`} data={data} />
      <GrafDoby key={`doba-${obdobi}`} data={data} />
      <GrafSpendliku key={`spendliky-${obdobi}`} data={data} />
      <GrafNakouknout key={`nakouknout-${obdobi}`} data={data} />
      <GrafSdileni key={`sdileni-${obdobi}`} data={data} />
      <GrafZdroju key={`zdroje-${obdobi}`} data={data} />
      <GrafPlochy key={`plocha-${obdobi}`} data={data} />
    </div>
  );
}

export function StazeniHistorie() {
  const [hlaseni, setHlaseni] = useState<string | null>(null);
  const [probiha, setProbiha] = useState(false);

  async function stahnout(): Promise<void> {
    setProbiha(true);
    setHlaseni(null);
    try {
      const odpoved = await fetch("/api/na-kole/analytika/stahnout", { cache: "no-store" });
      if (!odpoved.ok) {
        const telo = (await odpoved.json().catch(() => null)) as { chyba?: string } | null;
        setHlaseni(telo?.chyba ?? "Historii se nepodařilo stáhnout. Soubor nebyl vydán jako kompletní.");
        return;
      }
      const blob = await odpoved.blob();
      const odkaz = document.createElement("a");
      odkaz.href = URL.createObjectURL(blob);
      const hlavicka = odpoved.headers.get("Content-Disposition") ?? "";
      const nazev = /filename="([^"]+)"/.exec(hlavicka)?.[1] ?? "analytika-historie-v2.json";
      odkaz.download = nazev;
      odkaz.click();
      URL.revokeObjectURL(odkaz.href);
    } catch {
      setHlaseni("Historii se nepodařilo stáhnout. Soubor nebyl vydán jako kompletní.");
    } finally {
      setProbiha(false);
    }
  }

  return (
    <div className="space-y-1">
      <button type="button" className="nk-tlacitko" disabled={probiha} onClick={() => void stahnout()}>
        Stáhnout analytickou historii
      </button>
      {hlaseni ? <p className="brana-text-jemny">{hlaseni}</p> : null}
    </div>
  );
}

function GrafNavstevnosti({ data }: { data: PodkladyObdobi }) {
  const predchozi = data.navstevy.predchozi;
  const krivky = [krivka("Aktuální období", 0, data.navstevy.aktualni, poznamkaPoctu)];
  if (predchozi) {
    krivky.push({
      ...krivka("Předchozí období", 1, predchozi, poznamkaPoctu),
      poznamka: (index) => {
        const bod = predchozi[index];
        if (!bod) return "nedostupné";
        return `${popisekBodu(bod)}: ${poznamkaPoctu(bod)}`;
      },
    });
  }
  const souhrn = [
    `Celkem ${textPoctuNaKole(data.navstevy.soucet)}.`,
    predchozi ? `Předchozí období ${textPoctuNaKole(data.navstevy.soucetPredchozi)}.` : "U roku jen aktuální měsíce.",
    textZmeny(data.navstevy.zmenaProcent, predchozi !== null, data.uplne),
  ]
    .filter((radek): radek is string => radek !== null)
    .join(" ");

  return (
    <GrafKrivek
      nadpis="Návštěvnost"
      popis="Aktuální období a stejně dlouhé období před ním. U roku jen aktuální měsíce."
      souhrn={souhrn}
      body={data.navstevy.aktualni}
      krivky={krivky}
    />
  );
}

function GrafSpusteni({ data }: { data: PodkladyObdobi }) {
  const podily = podilySkupiny({
    ikona: data.spusteni.soucetIkona,
    prohlizec: data.spusteni.soucetProhlizec,
  });
  const souhrn = `Ikona ${textPoctuNaKole(data.spusteni.soucetIkona)}${textPodilu(podily, "ikona")}. Prohlížeč ${textPoctuNaKole(data.spusteni.soucetProhlizec)}${textPodilu(podily, "prohlizec")}.`;
  return (
    <GrafDvou
      nadpis="Ikona a prohlížeč"
      popis="Podíly jsou ze součtu ikony a prohlížeče za celé vybrané období."
      souhrn={podily === null ? `${souhrn} ${TEXT_NELZE}` : souhrn}
      body={data.spusteni.ikona}
      krivky={[
        krivka("Ikona", 0, data.spusteni.ikona, poznamkaPoctu),
        krivka("Prohlížeč", 1, data.spusteni.prohlizec, poznamkaPoctu),
      ]}
    />
  );
}

function GrafZarizeni({ data }: { data: PodkladyObdobi }) {
  const podily = podilySkupiny(data.zarizeni.soucty);
  const souhrn = [
    `Android ${textPoctuNaKole(data.zarizeni.soucty.android)}${textPodilu(podily, "android")}`,
    `iPhone / iOS ${textPoctuNaKole(data.zarizeni.soucty.ios)}${textPodilu(podily, "ios")}`,
    `Počítač ${textPoctuNaKole(data.zarizeni.soucty.pocitac)}${textPodilu(podily, "pocitac")}`,
    `Ostatní ${textPoctuNaKole(data.zarizeni.soucty.ostatni)}${textPodilu(podily, "ostatni")}`,
  ].join(". ");
  return (
    <GrafDvou
      nadpis="Zařízení"
      popis="Jedna návštěva má jedno zařízení. Podíly jsou ze součtu čtyř skupin za celé období."
      souhrn={podily === null ? `${souhrn}. ${TEXT_NELZE}` : `${souhrn}.`}
      body={data.zarizeni.android}
      krivky={[
        krivka("Android", 0, data.zarizeni.android, poznamkaPoctu),
        krivka("iPhone / iOS", 1, data.zarizeni.ios, poznamkaPoctu),
        krivka("Počítač", 2, data.zarizeni.pocitac, poznamkaPoctu),
        krivka("Ostatní", 3, data.zarizeni.ostatni, poznamkaPoctu),
      ]}
    />
  );
}

function GrafGeografie({ data }: { data: PodkladyObdobi }) {
  const podily = podilySkupiny(data.geografie.soucty);
  const souhrn = [
    `Třeboňsko ${textPoctuNaKole(data.geografie.soucty.trebonsko)}${textPodilu(podily, "trebonsko")}`,
    `Mimo Třeboňsko ${textPoctuNaKole(data.geografie.soucty.mimo_trebonsko)}${textPodilu(podily, "mimo_trebonsko")}`,
    `Neurčeno ${textPoctuNaKole(data.geografie.soucty.neurceno)}${textPodilu(podily, "neurceno")}`,
  ].join(". ");
  return (
    <GrafDvou
      nadpis="Geografie"
      popis="Přibližná poloha internetového připojení podle ORP Třeboň, ne poloha osoby."
      souhrn={podily === null ? `${souhrn}. ${TEXT_NELZE}` : `${souhrn}.`}
      body={data.geografie.trebonsko}
      krivky={[
        krivka("Třeboňsko", 0, data.geografie.trebonsko, poznamkaPoctu),
        krivka("Mimo Třeboňsko", 1, data.geografie.mimo_trebonsko, poznamkaPoctu),
        krivka("Neurčeno", 2, data.geografie.neurceno, poznamkaPoctu),
      ]}
    />
  );
}

function GrafPohledu({ data }: { data: PodkladyObdobi }) {
  return (
    <GrafKrivek
      nadpis="Časové pohledy"
      popis="Součet prvního a dalších otevření. Týden není sedmidenní pohled kulturní BRÁNY."
      souhrn={POHLEDY.map((pohled) => {
        const cast = data.pohledy[pohled.id];
        return `${pohled.nazev} ${textPoctuNaKole(cast.soucet)} (první ${textPoctuNaKole(cast.prvni)}, další ${textPoctuNaKole(cast.dalsi)})`;
      }).join(". ")}
      body={data.pohledy[ANALYTIKA_POHLEDY[0]].rada}
      krivky={POHLEDY.map((pohled, poradi) => krivka(pohled.nazev, poradi, data.pohledy[pohled.id].rada, poznamkaPohledu))}
    />
  );
}

function GrafProchazeni({ data }: { data: PodkladyObdobi }) {
  return (
    <GrafKrivek
      nadpis="Procházení seznamů"
      popis="Procento dosažení konce jen u seznamů, které vyžadovaly posouvání. Součet období je poměr součtů, ne průměr procent."
      souhrn={POHLEDY.map((pohled) => {
        const cast = data.prochazeni[pohled.id];
        return `${pohled.nazev}: ${textProcentNaKole(cast.procento)} (konec ${textPoctuNaKole(cast.konec)} z ${textPoctuNaKole(cast.delsi)})`;
      }).join(". ")}
      body={data.prochazeni.dnes.rada}
      krivky={POHLEDY.map((pohled, poradi) =>
        krivka(pohled.nazev, poradi, data.prochazeni[pohled.id].rada, poznamkaProchazeni),
      )}
      strop={100}
      jednotka="%"
    />
  );
}

function GrafDoby({ data }: { data: PodkladyObdobi }) {
  const prumer = data.doba.prumerMs === null ? TEXT_NELZE : textDobyNaKole(data.doba.prumerMs);
  return (
    <GrafKrivek
      nadpis="Doba setrvání"
      popis="Průměr doby v popředí u návštěv, které ji ohlásily. Jmenovatel není počet všech návštěv. V datech zůstávají milisekundy."
      souhrn={`Průměr období ${prumer}. Návštěvy s dobou ${textPoctuNaKole(data.doba.pocet)}.`}
      body={data.doba.rada}
      krivky={[krivka("Průměr", 0, data.doba.rada, poznamkaDoby)]}
      osa={(sekundy) => textDobyNaKole(sekundy * 1000)}
    />
  );
}

function GrafSpendliku({ data }: { data: PodkladyObdobi }) {
  return (
    <section className="min-w-0 max-w-full space-y-3 border-t border-text-velmiJemny/20 pt-6">
      <div className="space-y-1">
        <h3 className="text-base font-medium text-text">Špendlíky</h3>
        <p className="text-sm leading-snug text-text-jemny">
          Všechna kliknutí na mapu dohromady, bez žebříčku zastávek. Každý graf má vlastní měřítko.
        </p>
      </div>
      <GrafKrivek
        nadpis="Počet kliknutí na špendlíky"
        popis="Součet kliknutí v daném dni nebo měsíci."
        souhrn={`Celkem ${textPoctuNaKole(data.spendliky.soucetKlik)}.`}
        body={data.spendliky.klik}
        krivky={[krivka("Kliknutí", 0, data.spendliky.klik, poznamkaPoctu)]}
      />
      <GrafKrivek
        nadpis="Průměr kliknutí na návštěvu"
        popis="Součet kliknutí dělený návštěvami téhož bodu. Dvě desetinná místa."
        souhrn={`Průměr období ${textPrumeruNaKole(data.spendliky.prumerObdobi)}.`}
        body={data.spendliky.prumer}
        krivky={[krivka("Průměr", 0, data.spendliky.prumer, poznamkaPrumeru)]}
        osa={(hodnota) => textPrumeruNaKole(hodnota)}
      />
    </section>
  );
}

function GrafNakouknout({ data }: { data: PodkladyObdobi }) {
  if (data.nakouknout.stav !== "mereno") {
    return (
      <Nezahajeno
        nadpis="Nakouknout do Třeboně"
        popis="Proklik z NA KOLE na Třeboň po celý rok. Není to opačný proklik z kulturní BRÁNY."
        veta={data.nakouknout.stav === "nedostupne" ? TEXT_NEDOSTUPNE : TEXT_NEZAHJENO}
      />
    );
  }
  return (
    <section className="min-w-0 space-y-3 border-t border-text-velmiJemny/20 pt-6">
      <GrafKrivek
        nadpis="Nakouknout do Třeboně"
        popis="Proklik z NA KOLE na Třeboň po celý rok. Není to opačný proklik z kulturní BRÁNY."
        souhrn={`Kliknutí ${textPoctuNaKole(data.nakouknout.soucet)}. Průměr na návštěvu ${textPrumeruNaKole(data.nakouknout.prumerObdobi)}.`}
        body={data.nakouknout.klik}
        krivky={[krivka("Kliknutí", 0, data.nakouknout.klik, poznamkaPoctu)]}
      />
      <GrafKrivek
        nadpis="Průměr Nakouknutí na návštěvu"
        popis="Součet prokliků dělený návštěvami téhož bodu."
        souhrn={`Průměr období ${textPrumeruNaKole(data.nakouknout.prumerObdobi)}.`}
        body={data.nakouknout.prumer}
        krivky={[krivka("Průměr", 0, data.nakouknout.prumer, poznamkaPrumeru)]}
        osa={(hodnota) => textPrumeruNaKole(hodnota)}
      />
    </section>
  );
}

function GrafSdileni({ data }: { data: PodkladyObdobi }) {
  return (
    <section className="min-w-0 space-y-3 border-t border-text-velmiJemny/20 pt-6">
      <GrafKrivek
        nadpis="Sdílení"
        popis="Příchod ze sdílené adresy už se měří. Stisk tlačítka Sdílet je jiná událost."
        souhrn={`Příchody ${textPoctuNaKole(data.sdileni.soucetPrichod)}. Stisknutí tlačítka: ${textStisku(data)}.`}
        body={data.sdileni.prichod}
        krivky={[krivka("Příchody ze sdílení", 0, data.sdileni.prichod, poznamkaPoctu)]}
      />
      {data.sdileni.stisk === "mereno" ? (
        <GrafKrivek
          nadpis="Stisknutí tlačítka Sdílet"
          popis="Stisk tlačítka není totéž co příchod ze sdílené adresy."
          souhrn={`Stisknutí ${textPoctuNaKole(data.sdileni.soucetStisk)}.`}
          body={data.sdileni.radaStisk}
          krivky={[krivka("Stisknutí", 0, data.sdileni.radaStisk, poznamkaPoctu)]}
        />
      ) : null}
    </section>
  );
}

function GrafZdroju({ data }: { data: PodkladyObdobi }) {
  return (
    <GrafDvou
      nadpis="Zdroje návštěv"
      popis="Jedna návštěva má jeden zdroj. Desktopový QR je část QR a nepřičítá se k němu. Příchod ze sdílení je v grafu Sdílení. Jiný rozpoznaný zdroj zatím nemá značku."
      souhrn={`QR ${textPoctuNaKole(data.zdroje.soucetQr)}. Desktopový QR ${textPoctuNaKole(data.zdroje.soucetDesktop)}. trebondnes.cz ${textPoctuNaKole(data.zdroje.soucetTrebondnes)}. Nerozpoznáno ${textPoctuNaKole(data.zdroje.soucetNerozpoznano)}.`}
      body={data.zdroje.qr}
      krivky={[
        krivka("QR", 0, data.zdroje.qr, poznamkaPoctu),
        krivka("Desktopový QR", 1, data.zdroje.qrDesktop, poznamkaPoctu),
        krivka("trebondnes.cz", 2, data.zdroje.trebondnes, poznamkaPoctu),
        krivka("Nerozpoznáno", 3, data.zdroje.nerozpoznano, poznamkaPoctu),
      ]}
    />
  );
}

function textStisku(data: PodkladyObdobi): string {
  if (data.sdileni.stisk === "nedostupne") return TEXT_NEDOSTUPNE;
  if (data.sdileni.stisk === "nezahajeno") return TEXT_NEZAHJENO;
  return textPoctuNaKole(data.sdileni.soucetStisk);
}

function GrafPlochy({ data }: { data: PodkladyObdobi }) {
  if (data.plocha.stav !== "mereno") {
    return (
      <Nezahajeno
        nadpis="Přidat na plochu"
        popis="Zobrazení, klepnutí a zavření. Klepnutí není instalace."
        veta={data.plocha.stav === "nedostupne" ? TEXT_NEDOSTUPNE : TEXT_NEZAHJENO}
      />
    );
  }
  return (
    <GrafDvou
      nadpis="Přidat na plochu"
      popis="Klepnutí není instalace. Procento je 100 × klepnutí / návštěvy téhož období a může překročit 100 %."
      souhrn={`Zobrazení ${textPoctuNaKole(data.plocha.soucetZobrazeni)}. Klepnutí ${textPoctuNaKole(data.plocha.soucetKlik)}. Zavření ${textPoctuNaKole(data.plocha.soucetZavreni)}. Kliknutí / návštěvy ${textProcentNaKole(data.plocha.procento)}.`}
      body={data.plocha.zobrazeni}
      krivky={[
        krivka("Zobrazení nabídky", 0, data.plocha.zobrazeni, poznamkaPoctu),
        krivka("Klepnutí na Přidat", 1, data.plocha.klik, poznamkaPoctu),
        krivka("Zavření nabídky", 2, data.plocha.zavreni, poznamkaPoctu),
      ]}
    />
  );
}

function Nezahajeno({ nadpis, popis, veta }: { nadpis: string; popis: string; veta: string }) {
  return (
    <section className="min-w-0 space-y-1 border-t border-text-velmiJemny/20 pt-6">
      <h3 className="text-base font-medium text-text">{nadpis}</h3>
      <p className="text-sm leading-snug text-text-jemny">{popis}</p>
      <p className="text-sm leading-snug text-text">{veta}</p>
    </section>
  );
}

function GrafDvou(props: {
  nadpis: string;
  popis: string;
  souhrn: string;
  body: RadaGrafu;
  krivky: Krivka[];
  strop?: number;
  jednotka?: string;
  osa?: (hodnota: number) => string;
}) {
  return <GrafKrivek {...props} />;
}

export function GrafKrivek({
  nadpis,
  popis,
  souhrn,
  body,
  krivky,
  strop,
  jednotka = "",
  osa,
}: {
  nadpis: string;
  popis: string;
  souhrn: string;
  body: RadaGrafu;
  krivky: readonly Krivka[];
  strop?: number;
  jednotka?: string;
  osa?: (hodnota: number) => string;
}) {
  const [vyber, setVyber] = useState(() => Math.max(0, body.length - 1));
  const index = body.length === 0 ? 0 : Math.min(vyber, body.length - 1);
  const stropGrafu = strop ?? stropOsy(maximumHodnot(krivky.map((krivkaGrafu) => krivkaGrafu.hodnoty)));
  const plotH = RASTR_GRAFU.vyska - RASTR_GRAFU.horni - RASTR_GRAFU.dolni;
  const zaklad = RASTR_GRAFU.horni + plotH;
  const popisky = indexyPopiskuOsy(body.length);
  const bod = body[index];
  const textOsy = osa ?? ((hodnota: number) => textCisla(hodnota));

  function vybratZUdalosti(udalost: React.PointerEvent<SVGSVGElement>): void {
    const ctm = udalost.currentTarget.getScreenCTM();
    if (!ctm) return;
    let bodUkazatele: DOMPoint;
    try {
      bodUkazatele = new DOMPoint(udalost.clientX, udalost.clientY).matrixTransform(ctm.inverse());
    } catch {
      return;
    }
    if (
      !Number.isFinite(bodUkazatele.x) ||
      !Number.isFinite(bodUkazatele.y) ||
      bodUkazatele.x < 0 ||
      bodUkazatele.y < 0 ||
      bodUkazatele.x > RASTR_GRAFU.sirka ||
      bodUkazatele.y > RASTR_GRAFU.vyska
    ) {
      return;
    }
    setVyber(indexZPozice(bodUkazatele.x, body.length));
  }

  return (
    <section className="min-w-0 max-w-full space-y-3 border-t border-text-velmiJemny/20 pt-6">
      <div className="space-y-1">
        <h3 className="text-base font-medium text-text">{nadpis}</h3>
        <p className="text-sm leading-snug text-text-jemny">{popis}</p>
        <p className="text-sm leading-snug text-text">{souhrn}</p>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {krivky.map((krivkaGrafu) => (
          <li key={krivkaGrafu.nazev} className="flex items-center gap-2 text-sm text-text">
            <svg width="28" height="8" viewBox="0 0 28 8" aria-hidden="true">
              <line
                x1="1"
                y1="4"
                x2="27"
                y2="4"
                stroke={krivkaGrafu.barva}
                strokeWidth="2"
                strokeDasharray={krivkaGrafu.carka}
              />
            </svg>
            {krivkaGrafu.nazev}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${RASTR_GRAFU.sirka} ${RASTR_GRAFU.vyska}`}
        className="block h-44 w-full max-w-full touch-pan-y"
        role="img"
        aria-label={nadpis}
        tabIndex={0}
        onPointerDown={vybratZUdalosti}
        onPointerMove={vybratZUdalosti}
        onKeyDown={(udalost) => {
          if (udalost.key === "ArrowLeft") {
            udalost.preventDefault();
            setVyber((aktualni) => posunVyber(aktualni, -1, body.length));
          }
          if (udalost.key === "ArrowRight") {
            udalost.preventDefault();
            setVyber((aktualni) => posunVyber(aktualni, 1, body.length));
          }
        }}
      >
        {[0, 0.5, 1].map((pomer) => {
          const y = RASTR_GRAFU.horni + plotH - pomer * plotH;
          const hodnota = stropGrafu * pomer;
          return (
            <g key={pomer}>
              <line
                x1={RASTR_GRAFU.levy}
                x2={RASTR_GRAFU.sirka - RASTR_GRAFU.pravy}
                y1={y}
                y2={y}
                stroke="#E4E0DA"
                strokeWidth="1"
              />
              <text x={RASTR_GRAFU.levy - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#6B6B6B">
                {textOsy(hodnota)}
                {jednotka}
              </text>
            </g>
          );
        })}
        {krivky.map((krivkaGrafu) =>
          usekyHodnot(krivkaGrafu.hodnoty).map((usek) => {
            const bodyUseku = usek.map((poradi) => {
              const hodnota = krivkaGrafu.hodnoty[poradi] ?? 0;
              return souradniceBodu(poradi, body.length, hodnota, stropGrafu);
            });
            const klic = `${krivkaGrafu.nazev}-${usek[0]}`;
            const jediny = bodyUseku[0];
            if (bodyUseku.length === 1 && jediny) {
              return <circle key={klic} cx={jediny.x} cy={jediny.y} r="3.5" fill={krivkaGrafu.barva} />;
            }
            return (
              <polyline
                key={klic}
                points={bodyUseku.map((souradnice) => `${souradnice.x},${souradnice.y}`).join(" ")}
                fill="none"
                stroke={krivkaGrafu.barva}
                strokeWidth="2"
                strokeDasharray={krivkaGrafu.carka}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          }),
        )}
        {bod ? (
          <line
            x1={souradniceBodu(index, body.length, 0, stropGrafu).x}
            x2={souradniceBodu(index, body.length, 0, stropGrafu).x}
            y1={RASTR_GRAFU.horni}
            y2={zaklad}
            stroke="#1B3A4B"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        ) : null}
        {krivky.map((krivkaGrafu) => {
          const hodnota = krivkaGrafu.hodnoty[index];
          if (hodnota === null || hodnota === undefined) return null;
          const souradnice = souradniceBodu(index, body.length, hodnota, stropGrafu);
          return (
            <circle
              key={`${krivkaGrafu.nazev}-vyber`}
              cx={souradnice.x}
              cy={souradnice.y}
              r="4"
              fill="#FAF8F5"
              stroke={krivkaGrafu.barva}
              strokeWidth="2"
            />
          );
        })}
        {popisky.map((poradi) => {
          const popisek = body[poradi];
          if (!popisek) return null;
          const x = souradniceBodu(poradi, body.length, 0, stropGrafu).x;
          return (
            <text key={poradi} x={x} y={RASTR_GRAFU.vyska - 8} textAnchor="middle" fontSize="10" fill="#6B6B6B">
              {popisekOsy(popisek)}
            </text>
          );
        })}
      </svg>
      <div className="space-y-1 text-sm leading-snug text-text" aria-live="polite">
        <p className="font-medium">{bod ? popisekBodu(bod) : "Bez údajů"}</p>
        {krivky.map((krivkaGrafu) => (
          <p key={krivkaGrafu.nazev}>
            <span className="text-text-jemny">{krivkaGrafu.nazev}: </span>
            {krivkaGrafu.poznamka(index)}
          </p>
        ))}
      </div>
    </section>
  );
}
