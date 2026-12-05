import { BranaVzkazStranka } from "@/components/brana/vzkaz/BranaVzkazStranka";
import { generateBranaViewport } from "@/components/brana/BranaVerejnaStranka";
import { jeNocniRezimVPraze } from "@/lib/brana/cas";
import { navratVzkazuNaKole } from "@/lib/na-kole/navrat-vzkazu";
import { nazevZastavkyProVzkaz } from "@/lib/na-kole/vzkaz-identifikace-cteni";

export const dynamic = "force-dynamic";

export const generateViewport = generateBranaViewport;

/** Stránka pro psaní vzkazu BRÁNĚ – /brana/vzkaz */
export default async function StrankaBranaVzkaz({
  searchParams,
}: {
  searchParams: Promise<{ navrat?: string | string[] }>;
}) {
  const dotaz = await searchParams;
  const surovy = Array.isArray(dotaz.navrat) ? dotaz.navrat[0] : dotaz.navrat;
  const vychoziNocRezim = jeNocniRezimVPraze();
  const priprava = await nazevZastavkyProVzkaz();

  return (
    <BranaVzkazStranka
      vychoziNocRezim={vychoziNocRezim}
      navrat={navratVzkazuNaKole(surovy)}
      nazevZastavky={priprava.nazev}
      potvrzeniZastavky={priprava.potvrzeni}
    />
  );
}
