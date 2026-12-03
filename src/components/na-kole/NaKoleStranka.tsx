import { dnesVPraze, formatDenDatum, jeNocniRezimVPraze } from "@/lib/brana/cas";
import {
  parseNaKoleVzhled,
  sestavitNaKolePohled,
  textOrientacnihoObdobi,
  type NaKolePohled,
} from "@/lib/na-kole/pohledy";
import { nacistVerejnyDokumentNaKole } from "@/lib/na-kole/verejny-zdroj";
import { NaKoleObrazovka } from "./NaKoleObrazovka";

type NaKoleStrankaProps = {
  pohled: NaKolePohled;
  vzhled?: string | string[];
};

export async function NaKoleStranka({ pohled, vzhled }: NaKoleStrankaProps) {
  const vynucenyVzhled = parseNaKoleVzhled(vzhled);
  const dnes = dnesVPraze();
  const nacteni = await nacistVerejnyDokumentNaKole();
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
    />
  );
}
