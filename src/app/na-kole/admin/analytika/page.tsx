import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { dnesVPraze } from "@/lib/brana/cas/cas";
import { vytvoritBlobAnalytiky } from "@/lib/na-kole/analytika/blob";
import { textDne, textMesice } from "@/lib/na-kole/analytika/prirazeni";
import { radkyDnesnihoSouhrnu, skupinyDnesnihoChovani } from "@/lib/na-kole/analytika/souhrn";
import { prazdnyDenAnalytiky, type DenAnalytiky } from "@/lib/na-kole/analytika/typy";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

export const dynamic = "force-dynamic";

/**
 * Dnešní počítadla pro praktické ověření.
 * Čtení soubor nezakládá a nic nezapisuje.
 */
export default async function StrankaNaKoleAnalytika() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const praha = dnesVPraze();
  const denKlic = textDne(praha.rok, praha.mesic, praha.den);
  const mesic = textMesice(praha.rok, praha.mesic);
  let hlaseni: string | null = null;
  let den: DenAnalytiky | null = null;

  if (!jeNaKoleTestovaciBeh()) {
    hlaseni = "Měření běží jen v testovacím náhledu.";
  } else {
    const cteni = await vytvoritBlobAnalytiky().nacist(mesic);
    if (cteni.stav === "neplatny") {
      hlaseni = "Dnešní souhrn je nečitelný a nebyl přepsán.";
    } else if (cteni.stav === "nedostupne") {
      hlaseni = "Dnešní souhrn se nepodařilo načíst.";
    } else {
      const ulozeny = cteni.stav === "platny" ? cteni.dokument.dny[denKlic] : undefined;
      den = ulozeny ?? prazdnyDenAnalytiky();
      if (!ulozeny || ulozeny.navstevy === 0) hlaseni = "Dnes ještě žádná návštěva.";
    }
  }

  const radky = den ? radkyDnesnihoSouhrnu(den) : [];
  const skupiny = den ? skupinyDnesnihoChovani(den) : [];

  return (
    <NaKoleAdminObal aktivniCast="analytika">
      <section className="space-y-2" aria-labelledby="na-kole-analytika-nadpis">
        <h2 id="na-kole-analytika-nadpis" className="brana-nadpis-sekce text-text">
          Analytika
        </h2>
        <p className="brana-text-jemny">Dnešní souhrn {denKlic}</p>
        {hlaseni ? <p className="brana-text-jemny">{hlaseni}</p> : null}
        {radky.length > 0 ? (
          <ul className="nk-souhrn">
            {radky.map((radek) => (
              <li key={radek.nazev}>
                <span>{radek.nazev}</span>
                <span>{radek.hodnota}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {skupiny.map((skupina) => (
          <section key={skupina.nazev} className="nk-souhrn-skupina" aria-label={skupina.nazev}>
            <h3 className="nk-souhrn-nazev">{skupina.nazev}</h3>
            <ul className="nk-souhrn">
              {skupina.radky.map((radek) => (
                <li key={radek.nazev}>
                  <span>{radek.nazev}</span>
                  <span>{radek.hodnota}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </NaKoleAdminObal>
  );
}
