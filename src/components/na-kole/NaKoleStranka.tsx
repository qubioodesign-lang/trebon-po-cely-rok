import { dnesVPraze, formatDenDatum, jeNocniRezimVPraze } from "@/lib/brana/cas";
import {
  parseNaKoleVzhled,
  sestavitNaKolePohled,
  textOrientacnihoObdobi,
  type NaKolePohled,
} from "@/lib/na-kole/pohledy";
import { NaKoleObrazovka } from "./NaKoleObrazovka";

type NaKoleStrankaProps = {
  pohled: NaKolePohled;
  vzhled?: string | string[];
};

export function NaKoleStranka({ pohled, vzhled }: NaKoleStrankaProps) {
  const vynucenyVzhled = parseNaKoleVzhled(vzhled);
  const dnes = dnesVPraze();
  const sestava = sestavitNaKolePohled(pohled, dnes);

  return (
    <NaKoleObrazovka
      pohled={pohled}
      vynucenyVzhled={vynucenyVzhled}
      vychoziNoc={vynucenyVzhled ? vynucenyVzhled === "noc" : jeNocniRezimVPraze()}
      datum={formatDenDatum(dnes)}
      orientace={textOrientacnihoObdobi(pohled, dnes)}
      vetaDnes={sestava.vetaDnes}
      vyber={sestava.vyber}
      ostatni={sestava.ostatni}
    />
  );
}
