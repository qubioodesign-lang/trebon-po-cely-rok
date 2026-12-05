import { BranaDesktopInformacniPanel } from "../BranaDesktopInformacniPanel";
import { BranaDenniDobaObal } from "../BranaDenniDobaObal";
import { BranaVzkazFormular } from "./BranaVzkazFormular";

type BranaVzkazStrankaProps = {
  vychoziNocRezim: boolean;
  navrat?: string | null;
  nazevZastavky?: string | null;
  potvrzeniZastavky?: string | null;
};

export function BranaVzkazStranka({
  vychoziNocRezim,
  navrat = null,
  nazevZastavky = null,
  potvrzeniZastavky = null,
}: BranaVzkazStrankaProps) {
  return (
    <BranaDenniDobaObal
      vychoziNocRezim={vychoziNocRezim}
      desktopPanel={<BranaDesktopInformacniPanel />}
    >
      <BranaVzkazFormular navrat={navrat} nazevZastavky={nazevZastavky} potvrzeniZastavky={potvrzeniZastavky} />
    </BranaDenniDobaObal>
  );
}
