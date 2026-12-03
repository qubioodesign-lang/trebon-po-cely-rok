import { BranaDesktopInformacniPanel } from "../BranaDesktopInformacniPanel";
import { BranaDenniDobaObal } from "../BranaDenniDobaObal";
import { BranaVzkazFormular } from "./BranaVzkazFormular";

type BranaVzkazStrankaProps = {
  vychoziNocRezim: boolean;
  navrat?: string | null;
};

export function BranaVzkazStranka({
  vychoziNocRezim,
  navrat = null,
}: BranaVzkazStrankaProps) {
  return (
    <BranaDenniDobaObal
      vychoziNocRezim={vychoziNocRezim}
      desktopPanel={<BranaDesktopInformacniPanel />}
    >
      <BranaVzkazFormular navrat={navrat} />
    </BranaDenniDobaObal>
  );
}
