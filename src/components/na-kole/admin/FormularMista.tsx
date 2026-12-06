"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  odstranitMistoAkce,
} from "@/app/na-kole/admin/sprava/mista/actions";
import {
  ulozitMistoSeSpolupraciAkce,
  vytvoritOdkazSpolupraceAkce,
  zneplatnitOdkazSpolupraceAkce,
  zkopirovatOdkazSpolupraceAkce,
  zobrazitQrSpolupraceAkce,
} from "@/app/na-kole/admin/sprava/mista/spoluprace-actions";
import {
  odkazZdrojeKOtevreni,
  otevritCast,
  pocatecniOtevreneCasti,
  prazdnyNavrhMista,
  prepnoutCast,
  sestavitNoveMisto,
  sestavitUpravuMista,
  type CastFormulareMista,
  type NavrhMistaFormulare,
  type ZapisZdrojeFormulare,
} from "@/lib/na-kole/admin/mista";
import { UpozorneniHistorie } from "@/components/na-kole/admin/UpozorneniHistorie";
import { prazdnyDen, type DenFormulare } from "@/lib/na-kole/admin/provoz";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";
import { NA_KOLE_POHLEDY, type NaKolePohled } from "@/lib/na-kole/pohledy";
import { radkyPohledu } from "@/lib/na-kole/vyhodnoceni";
import type { BranaDatum } from "@/lib/brana/cas";
import type { NaKoleMisto, NaKolePravidelnostKontroly } from "@/lib/na-kole/model";
import { SezonyAVyjimky } from "@/components/na-kole/admin/SezonyAVyjimky";
import { PoleData, TydenniProvoz } from "@/components/na-kole/admin/TydenniProvoz";
import {
  normalizovatTelefon,
  odkazNaSms,
  odkazNaTelefon,
  odkazNaWhatsapp,
  textVyzvy,
  type KontaktFormulare,
  type SpolupraceVychozi,
} from "@/lib/na-kole/admin/spoluprace-formular";

const NAROCNOST = [
  { hodnota: 1, barva: "#3f7d4e", text: "1 spolehlivý zdroj" },
  { hodnota: 2, barva: "#c4922a", text: "2 nepravidelný zdroj" },
  { hodnota: 3, barva: "#cf9168", text: "3 vlastní zjišťování" },
] as const;

const PRAVIDELNOST = [
  { hodnota: 7, text: "7 dní" },
  { hodnota: 14, text: "14 dní" },
  { hodnota: 30, text: "30 dní" },
  { hodnota: 90, text: "90 dní" },
  { hodnota: "individualni", text: "Individuální termín" },
] as const satisfies ReadonlyArray<{ hodnota: NaKolePravidelnostKontroly; text: string }>;

type CastDetailu = "misto" | "provoz" | "zdroje" | "nahled" | "spoluprace";

const CASTI: ReadonlyArray<{ id: CastDetailu; nazev: string }> = [
  { id: "misto", nazev: "Místo" },
  { id: "provoz", nazev: "Provoz" },
  { id: "zdroje", nazev: "Zdroje a kontrola" },
  { id: "nahled", nazev: "Veřejné zobrazení" },
  { id: "spoluprace", nazev: "Spolupráce" },
];

type FormularMistaProps = {
  rezim: "nove" | "uprava";
  puvodni: NaKoleMisto | null;
  vychozi: NavrhMistaFormulare;
  hledani: string;
  pohled: NaKolePohled;
  dnes: BranaDatum;
  pocatecniHlaska: string | null;
  pocatecniCast?: string | null;
  pocatecniUpozorneni?: string | null;
  navratZPozornosti?: boolean;
  otevritSpolupraci?: boolean;
  spoluprace: SpolupraceVychozi;
};

function parametryNavratu(hledani: string, pohled: NaKolePohled): URLSearchParams {
  const parametry = new URLSearchParams();
  if (hledani.trim() !== "") parametry.set("q", hledani.trim());
  parametry.set("pohled", pohled);
  return parametry;
}

function adresaSeznamu(
  hledani: string,
  pohled: NaKolePohled,
  stav: "ulozeno" | "odstraneno",
  id?: string,
  historieSelhala = false,
): string {
  const parametry = parametryNavratu(hledani, pohled);
  parametry.set(stav, "1");
  if (historieSelhala) parametry.set("historie", "selhala");
  const kotva = id ? `#misto-${id}` : "";
  return `${naKoleAdminCesta("sprava/mista")}?${parametry.toString()}${kotva}`;
}

function adresaPoUlozeniZPozornosti(id: string, historieSelhala: boolean): string {
  const parametry = new URLSearchParams();
  parametry.set("ulozeno", "1");
  if (historieSelhala) parametry.set("historie", "selhala");
  return `${naKoleAdminCesta("sprava/pozornost")}?${parametry.toString()}#misto-${id}`;
}

function adresaZpet(
  hledani: string,
  pohled: NaKolePohled,
  id: string | null,
  navratZPozornosti: boolean,
): string {
  if (navratZPozornosti && id) {
    return `${naKoleAdminCesta("sprava/pozornost")}#misto-${id}`;
  }
  const parametry = parametryNavratu(hledani, pohled);
  const kotva = id ? `#misto-${id}` : "";
  return `${naKoleAdminCesta("sprava/mista")}?${parametry.toString()}${kotva}`;
}

function noveIdZdroje(): string {
  const nahoda = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `z${nahoda}`;
}

function zdrojeSChybou(zdroje: readonly ZapisZdrojeFormulare[]): string[] {
  return zdroje
    .filter((zdroj) => {
      const nazev = zdroj.nazev.trim();
      const odkaz = zdroj.odkaz.trim();
      const poznamka = zdroj.poznamka.trim();
      if (nazev === "" && (odkaz !== "" || poznamka !== "")) return true;
      return odkaz !== "" && odkazZdrojeKOtevreni(odkaz) === null;
    })
    .map((zdroj) => zdroj.id);
}

function Sipka({ otevreno }: { otevreno: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden
      className={`shrink-0 text-text-jemny ${otevreno ? "rotate-90" : ""}`}
    >
      <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function IkonaOdkazu() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M6 3.5H3.5v9h9V10M9 3.5h3.5V7M12.5 3.5 7 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function IkonaTuzky() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M11.2 2.2 13.8 4.8 5.2 13.4 2.2 13.8 2.6 10.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function FormularMista({
  rezim,
  puvodni,
  vychozi,
  hledani,
  pohled,
  dnes,
  pocatecniHlaska,
  pocatecniCast = null,
  pocatecniUpozorneni = null,
  navratZPozornosti = false,
  otevritSpolupraci = false,
  spoluprace,
}: FormularMistaProps) {
  const router = useRouter();
  const [navrh, setNavrh] = useState<NavrhMistaFormulare>(vychozi);
  const [zaklad, setZaklad] = useState<NaKoleMisto | null>(puvodni);
  const [kontakt, setKontakt] = useState<KontaktFormulare>({
    telefon: spoluprace.telefon,
    poznamka: spoluprace.poznamka,
    overeniKontaktu: spoluprace.overeniKontaktu,
  });
  const [odkaz, setOdkaz] = useState<string | null>(spoluprace.url);
  const [maPlatnyOdkaz, setMaPlatnyOdkaz] = useState(spoluprace.maPlatnyOdkaz);
  const [qr, setQr] = useState<string | null>(null);
  const [potvrzeniOdkazu, setPotvrzeniOdkazu] = useState(false);
  const [hlaska, setHlaska] = useState<string | null>(pocatecniHlaska);
  const [upozorneni, setUpozorneni] = useState<string | null>(pocatecniUpozorneni);
  const [jeChyba, setJeChyba] = useState(false);
  const [probiha, setProbiha] = useState(false);
  const [potvrzeni, setPotvrzeni] = useState(false);
  const [otevrene, setOtevrene] = useState<Set<CastDetailu>>(() => {
    const casti = new Set<CastDetailu>(pocatecniOtevreneCasti(rezim, pocatecniCast));
    if (otevritSpolupraci && rezim === "uprava") casti.add("spoluprace");
    return casti;
  });
  const [rozbaleneZdroje, setRozbaleneZdroje] = useState<Set<string>>(() => new Set());
  const [rozbaleneSezony, setRozbaleneSezony] = useState<Set<string>>(() => new Set());
  const [rozbaleneVyjimky, setRozbaleneVyjimky] = useState<Set<string>>(() => new Set());
  const [vzorySezon, setVzorySezon] = useState<Record<string, DenFormulare>>({});
  const [vzor, setVzor] = useState<DenFormulare>(() => prazdnyDen("otevreno"));

  const zpet = adresaZpet(hledani, pohled, zaklad?.id ?? null, navratZPozornosti);
  const telefonSpojeni = normalizovatTelefon(kontakt.telefon);
  const e164 = telefonSpojeni.stav === "platny" ? telefonSpojeni.e164 : null;
  const whatsapp = telefonSpojeni.stav === "platny" ? telefonSpojeni.whatsapp : null;
  const textZpravy = odkaz ? textVyzvy(odkaz) : null;

  function nastavitHlaseni(text: string | null, chyba: boolean) {
    setHlaska(text);
    setJeChyba(chyba && text !== null);
  }

  function zmenit(zmena: Partial<NavrhMistaFormulare>) {
    setNavrh((stav) => ({ ...stav, ...zmena }));
    nastavitHlaseni(null, false);
  }

  function zmenitZdroj(id: string, zmena: Partial<ZapisZdrojeFormulare>) {
    setNavrh((stav) => ({
      ...stav,
      zdroje: stav.zdroje.map((zdroj) => (zdroj.id === id ? { ...zdroj, ...zmena } : zdroj)),
    }));
    nastavitHlaseni(null, false);
  }

  function zobrazitChybu(
    text: string,
    cast?: CastFormulareMista,
    rozbalit?: { sezony?: readonly string[]; vyjimky?: readonly string[] },
  ) {
    nastavitHlaseni(text, true);
    if (rozbalit?.sezony && rozbalit.sezony.length > 0) {
      setRozbaleneSezony((stav) => {
        const dalsi = new Set(stav);
        for (const id of rozbalit.sezony ?? []) dalsi.add(id);
        return dalsi;
      });
    }
    if (rozbalit?.vyjimky && rozbalit.vyjimky.length > 0) {
      setRozbaleneVyjimky((stav) => {
        const dalsi = new Set(stav);
        for (const id of rozbalit.vyjimky ?? []) dalsi.add(id);
        return dalsi;
      });
    }
    if (!cast) return;
    setOtevrene((stav) => otevritCast(stav, cast));
    if (cast === "zdroje") {
      const chybne = zdrojeSChybou(navrh.zdroje);
      if (chybne.length > 0) {
        setRozbaleneZdroje((stav) => {
          const dalsi = new Set(stav);
          for (const id of chybne) dalsi.add(id);
          return dalsi;
        });
      }
    }
  }

  useEffect(() => {
    if (!jeChyba || !hlaska) return;
    document.getElementById("na-kole-chyba")?.scrollIntoView({ block: "start" });
  }, [jeChyba, hlaska]);

  async function ulozit(dalsi: boolean) {
    if (probiha) return;
    setProbiha(true);
    nastavitHlaseni(null, false);
    setUpozorneni(null);
    try {
      const vysledek = await ulozitMistoSeSpolupraciAkce(zaklad, navrh, {
        nacteno: spoluprace.nacteno,
        telefon: kontakt.telefon,
        poznamka: kontakt.poznamka,
        overeniKontaktu: kontakt.overeniKontaktu,
        ulozenyTelefon: spoluprace.telefon,
        ulozenaPoznamka: spoluprace.poznamka,
        ulozeneOvereni: spoluprace.overeniKontaktu,
      });
      if (vysledek.stav !== "ulozeno") {
        if (vysledek.stav === "neulozeno" && vysledek.misto) setZaklad(vysledek.misto);
        if (vysledek.stav === "neulozeno" && vysledek.upozorneni) setUpozorneni(vysledek.upozorneni);
        zobrazitChybu(
          vysledek.hlaska,
          vysledek.stav === "neulozeno" ? vysledek.cast : undefined,
          vysledek.stav === "neulozeno"
            ? { sezony: vysledek.sezony, vyjimky: vysledek.vyjimky }
            : undefined,
        );
        return;
      }
      if (dalsi) {
        setNavrh(prazdnyNavrhMista());
        setVzor(prazdnyDen("otevreno"));
        setVzorySezon({});
        setOtevrene(new Set(["misto"]));
        setRozbaleneZdroje(new Set());
        setRozbaleneSezony(new Set());
        setRozbaleneVyjimky(new Set());
        setKontakt({ telefon: "", poznamka: "", overeniKontaktu: "" });
        setOdkaz(null);
        setMaPlatnyOdkaz(false);
        setQr(null);
        setZaklad(null);
        nastavitHlaseni("Uloženo.", false);
        setUpozorneni(vysledek.upozorneni);
        const parametry = parametryNavratu(hledani, pohled);
        parametry.set("ulozeno", "1");
        if (vysledek.upozorneni) parametry.set("historie", "selhala");
        router.replace(`${naKoleAdminCesta("sprava/mista/nove")}?${parametry.toString()}`);
        router.refresh();
        return;
      }
      router.push(
        navratZPozornosti
          ? adresaPoUlozeniZPozornosti(vysledek.id, Boolean(vysledek.upozorneni))
          : adresaSeznamu(hledani, pohled, "ulozeno", vysledek.id, Boolean(vysledek.upozorneni)),
      );
      router.refresh();
    } catch {
      nastavitHlaseni("Údaje se nepodařilo uložit. Rozpracované údaje zůstávají.", true);
    } finally {
      setProbiha(false);
    }
  }

  function zmenitKontakt(zmena: Partial<KontaktFormulare>) {
    setKontakt((stav) => ({ ...stav, ...zmena }));
    nastavitHlaseni(null, false);
  }

  async function vytvoritOdkaz() {
    if (probiha || !zaklad) return;
    setProbiha(true);
    nastavitHlaseni(null, false);
    try {
      const vysledek = await vytvoritOdkazSpolupraceAkce(zaklad.id);
      if (vysledek.stav !== "vytvoren") {
        nastavitHlaseni(vysledek.hlaska, true);
        return;
      }
      setOdkaz(vysledek.url);
      setMaPlatnyOdkaz(true);
      setQr(null);
      nastavitHlaseni("Odkaz je vytvořený.", false);
    } catch {
      nastavitHlaseni("Odkaz se nepodařilo vytvořit. Rozpracované údaje zůstávají.", true);
    } finally {
      setProbiha(false);
    }
  }

  async function zneplatnitOdkaz() {
    if (probiha || !zaklad) return;
    setProbiha(true);
    nastavitHlaseni(null, false);
    try {
      const vysledek = await zneplatnitOdkazSpolupraceAkce(zaklad.id);
      if (vysledek.stav !== "zneplatneno") {
        nastavitHlaseni(vysledek.hlaska, true);
        return;
      }
      setOdkaz(null);
      setMaPlatnyOdkaz(false);
      setQr(null);
      setPotvrzeniOdkazu(false);
      nastavitHlaseni("Odkaz je zneplatněný. Znovu ho zapnout nejde.", false);
    } catch {
      nastavitHlaseni("Odkaz se nepodařilo zneplatnit. Rozpracované údaje zůstávají.", true);
    } finally {
      setProbiha(false);
    }
  }

  async function zobrazitQr() {
    if (probiha || !zaklad) return;
    if (qr) {
      setQr(null);
      return;
    }
    setProbiha(true);
    nastavitHlaseni(null, false);
    try {
      const vysledek = await zobrazitQrSpolupraceAkce(zaklad.id);
      if (vysledek.stav !== "zobrazeno") {
        nastavitHlaseni(vysledek.hlaska, true);
        return;
      }
      setQr(vysledek.svg);
    } catch {
      nastavitHlaseni("QR se nepodařilo zobrazit.", true);
    } finally {
      setProbiha(false);
    }
  }

  async function kopirovatOdkaz() {
    if (probiha || !zaklad) return;
    setProbiha(true);
    nastavitHlaseni(null, false);
    try {
      const vysledek = await zkopirovatOdkazSpolupraceAkce(zaklad.id);
      if (vysledek.stav !== "pripraveno") {
        nastavitHlaseni(vysledek.hlaska, true);
        return;
      }
      await navigator.clipboard.writeText(vysledek.url);
      nastavitHlaseni("Odkaz je zkopírovaný.", false);
    } catch {
      nastavitHlaseni("Odkaz se nepodařilo zkopírovat. Zkuste to znovu.", true);
    } finally {
      setProbiha(false);
    }
  }

  async function odstranit() {
    if (probiha || !zaklad) return;
    setProbiha(true);
    nastavitHlaseni(null, false);
    setUpozorneni(null);
    try {
      const vysledek = await odstranitMistoAkce(zaklad);
      if (vysledek.stav !== "ulozeno") {
        nastavitHlaseni(vysledek.hlaska, true);
        return;
      }
      router.push(
        adresaSeznamu(hledani, pohled, "odstraneno", undefined, Boolean(vysledek.upozorneni)),
      );
      router.refresh();
    } catch {
      nastavitHlaseni("Místo se nepodařilo odstranit. Rozpracované údaje zůstávají.", true);
    } finally {
      setProbiha(false);
    }
  }

  function pridatZdroj() {
    const id = noveIdZdroje();
    zmenit({
      zdroje: [...navrh.zdroje, { id, nazev: "", odkaz: "", poznamka: "" }],
    });
    setRozbaleneZdroje((stav) => otevritCast(stav, id));
  }

  return (
    <form
      className="min-w-0"
      onSubmit={(udalost) => {
        udalost.preventDefault();
        void ulozit(false);
      }}
    >
      <header className="mb-1">
        <h2 className="brana-nadpis-sekce">
          {rezim === "nove" ? "Nové místo" : navrh.nazev.trim() || "Místo"}
          {puvodni?.vyber.zarazeno ? (
            <span className="ml-1" aria-label="ve Výběru">
              ★
            </span>
          ) : null}
        </h2>
        {hlaska ? (
          <p
            id={jeChyba ? "na-kole-chyba" : undefined}
            className={jeChyba ? "nk-chyba mt-1" : "mt-1 text-sm text-text"}
            role={jeChyba ? "alert" : "status"}
          >
            {hlaska}
          </p>
        ) : null}
        <UpozorneniHistorie text={upozorneni} />
      </header>

      {CASTI.map((cast) => {
        const otevreno = otevrene.has(cast.id);
        return (
          <section key={cast.id} id={`na-kole-cast-${cast.id}`} className="border-b border-text-velmiJemny/15">
            <h3>
              <button
                type="button"
                className="nk-cast"
                aria-expanded={otevreno}
                onClick={() => setOtevrene((stav) => prepnoutCast(stav, cast.id))}
              >
                {cast.nazev}
                <Sipka otevreno={otevreno} />
              </button>
            </h3>
            {otevreno ? (
              <div className="nk-skupina">
                {cast.id === "misto" ? (
                  <>
                    <label className="nk-pole-obal">
                      Název
                      <input
                        value={navrh.nazev}
                        onChange={(udalost) => zmenit({ nazev: udalost.target.value })}
                        className="nk-pole"
                      />
                    </label>
                    <label className="nk-pole-obal">
                      Místo
                      <input
                        value={navrh.interniLokalita}
                        onChange={(udalost) => zmenit({ interniLokalita: udalost.target.value })}
                        className="nk-pole"
                      />
                    </label>
                    <label className="nk-pole-obal">
                      Odkaz Mapy.com
                      <input
                        type="url"
                        inputMode="url"
                        value={navrh.odkazMapy}
                        onChange={(udalost) => zmenit({ odkazMapy: udalost.target.value })}
                        className="nk-pole"
                      />
                    </label>
                    <label className="nk-volba">
                      <input
                        type="checkbox"
                        checked={navrh.verejne}
                        onChange={(udalost) => zmenit({ verejne: udalost.target.checked })}
                        className="h-5 w-5"
                      />
                      Veřejně viditelné
                    </label>
                    {navrh.verejne ? null : (
                      <p className="text-sm text-text-jemny">Skryté místo v seznamu zůstane.</p>
                    )}
                  </>
                ) : null}

                {cast.id === "provoz" ? (
                  <>
                    <TydenniProvoz
                      tyden={navrh.tyden}
                      onChange={(tyden) => zmenit({ tyden })}
                      vzor={vzor}
                      onVzor={(den) => {
                        setVzor(den);
                        nastavitHlaseni(null, false);
                      }}
                      onHlaseni={(text) => nastavitHlaseni(text, true)}
                    />
                    <fieldset className="nk-pole-obal">
                      <legend>Platnost běžného týdne</legend>
                      <div className="nk-volby">
                        <label className="nk-volba">
                          <input
                            type="radio"
                            name="platnost-tydne"
                            checked={navrh.platnost.typ === "neomezena"}
                            onChange={() => zmenit({ platnost: { ...navrh.platnost, typ: "neomezena" } })}
                            className="h-5 w-5"
                          />
                          Neomezená
                        </label>
                        <label className="nk-volba">
                          <input
                            type="radio"
                            name="platnost-tydne"
                            checked={navrh.platnost.typ === "omezena"}
                            onChange={() => zmenit({ platnost: { ...navrh.platnost, typ: "omezena" } })}
                            className="h-5 w-5"
                          />
                          Od–do
                        </label>
                      </div>
                    </fieldset>
                    <p className="text-sm text-text-jemny">
                      Platí jen pro běžný týden. Sezony a výjimky mají vlastní data.
                    </p>
                    {navrh.platnost.typ === "omezena" ? (
                      <>
                        <label className="nk-pole-obal">
                          Začátek
                          <PoleData
                            oznaceni="Začátek platnosti běžného týdne"
                            hodnota={navrh.platnost.od}
                            onChange={(od) => zmenit({ platnost: { ...navrh.platnost, od } })}
                          />
                        </label>
                        <label className="nk-pole-obal">
                          Konec
                          <PoleData
                            oznaceni="Konec platnosti běžného týdne"
                            hodnota={navrh.platnost.do}
                            onChange={(konec) => zmenit({ platnost: { ...navrh.platnost, do: konec } })}
                          />
                        </label>
                      </>
                    ) : null}
                    <SezonyAVyjimky
                      sezony={navrh.sezony}
                      vyjimky={navrh.vyjimky}
                      rozbaleneSezony={rozbaleneSezony}
                      rozbaleneVyjimky={rozbaleneVyjimky}
                      vzorSezony={(id) => vzorySezon[id] ?? prazdnyDen("otevreno")}
                      onSezony={(sezony) => zmenit({ sezony })}
                      onVyjimky={(vyjimky) => zmenit({ vyjimky })}
                      onPrepnoutSezonu={(id) => setRozbaleneSezony((stav) => prepnoutCast(stav, id))}
                      onPrepnoutVyjimku={(id) => setRozbaleneVyjimky((stav) => prepnoutCast(stav, id))}
                      onOtevritSezonu={(id) => setRozbaleneSezony((stav) => otevritCast(stav, id))}
                      onOtevritVyjimku={(id) => setRozbaleneVyjimky((stav) => otevritCast(stav, id))}
                      onVzorSezony={(id, den) => {
                        setVzorySezon((stav) => ({ ...stav, [id]: den }));
                        nastavitHlaseni(null, false);
                      }}
                      onHlaseni={(text) => nastavitHlaseni(text, true)}
                    />
                  </>
                ) : null}

                {cast.id === "zdroje" ? (
                  <>
                    <ul>
                      {navrh.zdroje.map((zdroj) => {
                        const odkaz = odkazZdrojeKOtevreni(zdroj.odkaz);
                        const rozbaleno = rozbaleneZdroje.has(zdroj.id);
                        const nazev = zdroj.nazev.trim() || "Nový zdroj";
                        return (
                          <li key={zdroj.id} className="border-t border-text-velmiJemny/10">
                            <div className="nk-zdroj-radek">
                              {odkaz ? (
                                <a
                                  href={odkaz}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="nk-zdroj-nazev"
                                >
                                  {nazev}
                                </a>
                              ) : (
                                <span className="nk-zdroj-nazev">{nazev}</span>
                              )}
                              {odkaz ? (
                                <a
                                  href={odkaz}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Otevřít odkaz zdroje ${nazev}`}
                                  className="nk-ikonka"
                                >
                                  <IkonaOdkazu />
                                </a>
                              ) : null}
                              <button
                                type="button"
                                aria-label={`Upravit zdroj ${nazev}`}
                                aria-expanded={rozbaleno}
                                className="nk-ikonka"
                                onClick={() => setRozbaleneZdroje((stav) => prepnoutCast(stav, zdroj.id))}
                              >
                                <IkonaTuzky />
                              </button>
                            </div>
                            {rozbaleno ? (
                              <div className="nk-skupina">
                                <label className="nk-pole-obal">
                                  Název zdroje
                                  <input
                                    value={zdroj.nazev}
                                    onChange={(udalost) => zmenitZdroj(zdroj.id, { nazev: udalost.target.value })}
                                    className="nk-pole"
                                  />
                                </label>
                                <label className="nk-pole-obal">
                                  Odkaz zdroje
                                  <input
                                    type="url"
                                    inputMode="url"
                                    value={zdroj.odkaz}
                                    onChange={(udalost) => zmenitZdroj(zdroj.id, { odkaz: udalost.target.value })}
                                    className="nk-pole"
                                  />
                                </label>
                                <label className="nk-pole-obal">
                                  Poznámka ke zdroji
                                  <textarea
                                    value={zdroj.poznamka}
                                    onChange={(udalost) =>
                                      zmenitZdroj(zdroj.id, { poznamka: udalost.target.value })
                                    }
                                    className="nk-poznamka"
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="nk-tlacitko"
                                  onClick={() =>
                                    zmenit({
                                      zdroje: navrh.zdroje.filter((polozka) => polozka.id !== zdroj.id),
                                    })
                                  }
                                >
                                  Odebrat zdroj
                                </button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    <button type="button" className="nk-tlacitko" onClick={pridatZdroj}>
                      Přidat zdroj
                    </button>
                    <fieldset className="nk-pole-obal">
                      <legend>Náročnost správy</legend>
                      <div className="nk-volby">
                        {NAROCNOST.map((volba) => (
                          <label key={volba.hodnota} className="nk-volba">
                            <input
                              type="radio"
                              name="narocnost"
                              checked={navrh.kategorieNarocnosti === volba.hodnota}
                              onChange={() => zmenit({ kategorieNarocnosti: volba.hodnota })}
                              className="h-5 w-5"
                            />
                            <span className="nk-bod" style={{ backgroundColor: volba.barva }} aria-hidden />
                            {volba.text}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label className="nk-pole-obal">
                      Poslední ověření
                      <PoleData
                        oznaceni="Poslední ověření"
                        hodnota={navrh.posledniOvereni}
                        onChange={(posledniOvereni) => zmenit({ posledniOvereni })}
                      />
                    </label>
                    <label className="nk-pole-obal">
                      Termín příští kontroly
                      <PoleData
                        oznaceni="Termín příští kontroly"
                        hodnota={navrh.nejblizsiKontrola}
                        onChange={(nejblizsiKontrola) => zmenit({ nejblizsiKontrola })}
                      />
                    </label>
                    <fieldset className="nk-pole-obal">
                      <legend>Pravidelnost kontroly</legend>
                      <div className="nk-volby">
                        {PRAVIDELNOST.map((volba) => (
                          <label key={volba.text} className="nk-volba">
                            <input
                              type="radio"
                              name="pravidelnost-kontroly"
                              checked={navrh.pravidelnost === volba.hodnota}
                              onChange={() => zmenit({ pravidelnost: volba.hodnota })}
                              className="h-5 w-5"
                            />
                            {volba.text}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <p className="text-sm text-text-jemny">
                      Termín se zadává ručně. Volba intervalu datum neposouvá.
                    </p>
                    <label className="nk-pole-obal">
                      Interní poznámka
                      <textarea
                        value={navrh.poznamka}
                        onChange={(udalost) => zmenit({ poznamka: udalost.target.value })}
                        className="nk-poznamka"
                      />
                    </label>
                  </>
                ) : null}

                {cast.id === "nahled" ? <NahledProvozu navrh={navrh} puvodni={zaklad} dnes={dnes} /> : null}

                {cast.id === "spoluprace" ? (
                  <>
                    {spoluprace.nacteno ? null : (
                      <p className="text-sm text-text-jemny">
                        Kontakt se nepodařilo načíst. Uložení místa ho nepřepíše, dokud ho tady nezměníte.
                      </p>
                    )}
                    <div className="nk-skupina" style={{ paddingBottom: 0 }}>
                      <label className="nk-pole-obal">
                        Telefon
                        <input
                          type="tel"
                          inputMode="tel"
                          autoComplete="off"
                          value={kontakt.telefon}
                          onChange={(udalost) => zmenitKontakt({ telefon: udalost.target.value })}
                          onBlur={() => {
                            const cislo = normalizovatTelefon(kontakt.telefon);
                            if (cislo.stav === "platny") zmenitKontakt({ telefon: cislo.e164 });
                            if (cislo.stav === "prazdny") zmenitKontakt({ telefon: "" });
                          }}
                          className="nk-pole"
                        />
                      </label>
                      <div className="nk-akce" style={{ paddingTop: 0 }}>
                        {e164 ? (
                          <a className="nk-tlacitko nk-tlacitko-vyber" href={odkazNaTelefon(e164)}>
                            Zavolat
                          </a>
                        ) : (
                          <button type="button" className="nk-tlacitko nk-tlacitko-vyber" disabled>
                            Zavolat
                          </button>
                        )}
                        {e164 && whatsapp && textZpravy ? (
                          <a className="nk-tlacitko nk-tlacitko-vyber" href={odkazNaSms(e164, textZpravy)}>
                            SMS
                          </a>
                        ) : (
                          <button type="button" className="nk-tlacitko nk-tlacitko-vyber" disabled>
                            SMS
                          </button>
                        )}
                        {e164 && whatsapp && textZpravy ? (
                          <a className="nk-tlacitko nk-tlacitko-vyber" href={odkazNaWhatsapp(whatsapp, textZpravy)}>
                            WhatsApp
                          </a>
                        ) : (
                          <button type="button" className="nk-tlacitko nk-tlacitko-vyber" disabled>
                            WhatsApp
                          </button>
                        )}
                      </div>
                    </div>
                    <label className="nk-pole-obal">
                      Poslední ověření kontaktu
                      <PoleData
                        oznaceni="Poslední ověření kontaktu"
                        hodnota={kontakt.overeniKontaktu}
                        onChange={(overeniKontaktu) => zmenitKontakt({ overeniKontaktu })}
                      />
                    </label>
                    <label className="nk-pole-obal">
                      Interní poznámka
                      <textarea
                        aria-label="Interní poznámka ke spolupráci"
                        value={kontakt.poznamka}
                        onChange={(udalost) => zmenitKontakt({ poznamka: udalost.target.value })}
                        className="nk-poznamka"
                      />
                    </label>
                    <div className="nk-skupina">
                      <p className="text-sm">Individuální odkaz</p>
                      <p className="flex items-center gap-1.5 text-sm text-text-jemny">
                        {maPlatnyOdkaz ? (
                          <>
                            <span className="nk-bod" style={{ backgroundColor: "#3f7d4e" }} aria-hidden />
                            Platný
                          </>
                        ) : (
                          "Bez platného odkazu"
                        )}
                      </p>
                      {zaklad ? null : (
                        <p className="text-sm text-text-jemny">Odkaz lze vytvořit až po uložení místa.</p>
                      )}
                      {maPlatnyOdkaz && !odkaz ? (
                        <p className="text-sm text-text-jemny">Odkaz jde použít jen na testovací adrese.</p>
                      ) : null}
                      <div className="nk-akce">
                        {maPlatnyOdkaz ? (
                          <>
                            <button
                              type="button"
                              className="nk-tlacitko"
                              disabled={probiha || !zaklad || !odkaz}
                              onClick={() => void zobrazitQr()}
                            >
                              {qr ? "Skrýt QR" : "Zobrazit QR"}
                            </button>
                            <button
                              type="button"
                              className="nk-tlacitko"
                              disabled={probiha || !zaklad || !odkaz}
                              onClick={() => void kopirovatOdkaz()}
                            >
                              Kopírovat odkaz
                            </button>
                            {potvrzeniOdkazu ? (
                              <>
                                <button
                                  type="button"
                                  className="nk-tlacitko"
                                  disabled={probiha}
                                  onClick={() => void zneplatnitOdkaz()}
                                >
                                  Opravdu zneplatnit
                                </button>
                                <button
                                  type="button"
                                  className="nk-tlacitko"
                                  onClick={() => setPotvrzeniOdkazu(false)}
                                >
                                  Ponechat
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="nk-tlacitko"
                                disabled={probiha || !zaklad}
                                onClick={() => setPotvrzeniOdkazu(true)}
                              >
                                Zneplatnit odkaz
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="nk-tlacitko"
                            disabled={probiha || !zaklad}
                            onClick={() => void vytvoritOdkaz()}
                          >
                            Vytvořit odkaz
                          </button>
                        )}
                      </div>
                      {qr ? (
                        <div
                          className="w-full max-w-[280px]"
                          role="img"
                          aria-label="QR kód odkazu pro provozovatele"
                          dangerouslySetInnerHTML={{ __html: qr }}
                        />
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}

      <div className="nk-akce">
        <button type="submit" disabled={probiha} className="nk-tlacitko">
          Uložit
        </button>
        {rezim === "nove" ? (
          <button type="button" disabled={probiha} className="nk-tlacitko" onClick={() => void ulozit(true)}>
            Uložit a přidat další
          </button>
        ) : null}
        <Link href={zpet} className="nk-tlacitko">
          Zpět
        </Link>
      </div>

      {rezim === "uprava" && zaklad ? (
        <div className="nk-akce">
          {potvrzeni ? (
            <>
              <button type="button" disabled={probiha} className="nk-tlacitko" onClick={() => void odstranit()}>
                Opravdu odstranit
              </button>
              <button type="button" className="nk-tlacitko" onClick={() => setPotvrzeni(false)}>
                Ponechat
              </button>
            </>
          ) : (
            <button type="button" className="nk-tlacitko" onClick={() => setPotvrzeni(true)}>
              Odstranit místo
            </button>
          )}
        </div>
      ) : null}
    </form>
  );
}

function NahledProvozu({
  navrh,
  puvodni,
  dnes,
}: {
  navrh: NavrhMistaFormulare;
  puvodni: NaKoleMisto | null;
  dnes: BranaDatum;
}) {
  const sestaveni = puvodni ? sestavitUpravuMista(puvodni, navrh) : sestavitNoveMisto(navrh);
  const misto = sestaveni.ok ? sestaveni.misto : puvodni;
  if (!misto) {
    return (
      <p className="text-sm text-text-jemny">
        Až budou údaje platné, ukáže se tu provoz pro návštěvníky.
      </p>
    );
  }
  return (
    <div className="nk-skupina">
      {misto.verejne ? null : (
        <p className="text-sm text-text-jemny">Návštěvníci tohle místo nevidí.</p>
      )}
      {NA_KOLE_POHLEDY.map((polozka) => (
        <p key={polozka.id} className="text-sm">
          <span className="font-semibold">{polozka.label}</span>
          {radkyPohledu(misto, polozka.id, dnes).map((radek, index) => (
            <span key={`${polozka.id}-${index}`} className="block">
              {radek}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
