import { cookies, headers } from "next/headers";
import { BranaDesktopInformacniPanel } from "@/components/brana/BranaDesktopInformacniPanel";
import { dnesVPraze, formatDenDatum, jeNocniRezimVPraze } from "@/lib/brana/cas";
import { branaOdkazNaTrebon, branaVerejnaCesta } from "@/lib/brana/cesty";
import { odkazNaTrebonSPolozkou } from "@/lib/brana/pozvanka-prolnuti";
import { nacistPozvankuPrvnihoProlnuti } from "@/lib/brana/pozvanka-prolnuti-cteni";
import { nacistVztahPocet } from "@/lib/brana/vztah-uloziste";
import { jeSpolecneMereniZapnute } from "@/lib/brana/analytika/napojeni-navstevy";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import {
  NA_KOLE_POHLEDY,
  parseNaKoleVzhled,
  sestavitNaKolePohled,
  textOrientacnihoObdobi,
  type NaKolePohled,
} from "@/lib/na-kole/pohledy";
import { hrefVzkazuNaKole } from "@/lib/na-kole/navrat-vzkazu";
import { NA_KOLE_COOKIE_RAZENI, parseNaKoleRazeni } from "@/lib/na-kole/razeni";
import { textPoctuSrdciNaKole, textProlnutiNaKole } from "@/lib/na-kole/spolecne-udaje";
import { nacistVerejnyDokumentNaKole } from "@/lib/na-kole/verejny-zdroj";
import { NaKoleObrazovka } from "./NaKoleObrazovka";

type NaKoleStrankaProps = {
  pohled: NaKolePohled;
  vzhled?: string | string[];
};

export async function NaKoleStranka({ pohled, vzhled }: NaKoleStrankaProps) {
  const vynucenyVzhled = parseNaKoleVzhled(vzhled);
  const dnes = dnesVPraze();
  const host = (await headers()).get("host");
  const pohledCesta = NA_KOLE_POHLEDY.find((polozka) => polozka.id === pohled)?.cesta ?? "/na-kole";
  const odkazVzkazu = hrefVzkazuNaKole(branaVerejnaCesta("vzkaz", host), pohledCesta);
  const [nacteni, vztah, pozvanka, uloziste] = await Promise.all([
    nacistVerejnyDokumentNaKole(),
    nacistVztahPocet(),
    nacistPozvankuPrvnihoProlnuti(),
    cookies(),
  ]);
  const razeni = parseNaKoleRazeni(uloziste.get(NA_KOLE_COOKIE_RAZENI)?.value);
  const sestava =
    nacteni.stav === "mista"
      ? sestavitNaKolePohled(nacteni.mista, pohled, dnes, razeni, nacteni.lokality)
      : null;

  return (
    <NaKoleObrazovka
      pohled={pohled}
      vynucenyVzhled={vynucenyVzhled}
      vychoziNoc={vynucenyVzhled ? vynucenyVzhled === "noc" : jeNocniRezimVPraze()}
      datum={formatDenDatum(dnes)}
      orientace={textOrientacnihoObdobi(pohled, dnes)}
      chyba={nacteni.stav === "chyba" ? nacteni.hlaska : null}
      vetaDnes={sestava?.vetaDnes ?? null}
      vyber={sestava?.vyber ?? []}
      ostatni={sestava?.ostatni ?? []}
      razeni={razeni}
      pocetSrdci={
        textPoctuSrdciNaKole(vztah, jeNaKoleTestovaciBeh()) === null || vztah.stav !== "ok"
          ? null
          : vztah.pocet
      }
      prolnuti={textProlnutiNaKole(pozvanka?.popis)}
      odkazTrebon={odkazNaTrebonSPolozkou(branaOdkazNaTrebon(host), pozvanka?.id)}
      odkazVzkazu={odkazVzkazu}
      odkazMesta={branaVerejnaCesta("dnes", host)}
      mereni={jeSpolecneMereniZapnute()}
      desktopPanel={<BranaDesktopInformacniPanel />}
    />
  );
}
