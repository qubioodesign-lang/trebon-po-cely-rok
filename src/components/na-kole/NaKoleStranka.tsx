import { dnesVPraze, formatDenDatum, jeNocniRezimVPraze } from "@/lib/brana/cas";
import { nacistPozvankuPrvnihoProlnuti } from "@/lib/brana/pozvanka-prolnuti-cteni";
import { nacistVztahPocet } from "@/lib/brana/vztah-uloziste";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import {
  parseNaKoleVzhled,
  sestavitNaKolePohled,
  textOrientacnihoObdobi,
  type NaKolePohled,
} from "@/lib/na-kole/pohledy";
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
  const [nacteni, vztah, pozvanka] = await Promise.all([
    nacistVerejnyDokumentNaKole(),
    nacistVztahPocet(),
    nacistPozvankuPrvnihoProlnuti(),
  ]);
  const sestava =
    nacteni.stav === "mista" ? sestavitNaKolePohled(nacteni.mista, pohled, dnes) : null;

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
      pocetSrdci={textPoctuSrdciNaKole(vztah, jeNaKoleTestovaciBeh())}
      prolnuti={textProlnutiNaKole(pozvanka?.popis)}
    />
  );
}
