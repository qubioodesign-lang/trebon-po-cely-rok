import { SeznamPozornosti } from "@/components/na-kole/admin/SeznamPozornosti";
import { UpozorneniHistorie } from "@/components/na-kole/admin/UpozorneniHistorie";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { dnesVPraze } from "@/lib/brana/cas";
import { jeChybaNacteni } from "@/lib/na-kole/admin/mista";
import { nacistMistaProSpravu } from "@/lib/na-kole/admin/mista-sit";
import { NA_KOLE_HLASKA_HISTORIE_ULOZENI } from "@/lib/na-kole/historie/archiv";
import { sestavitRadkyPozornosti } from "@/lib/na-kole/pozornost/zobrazeni";
import type { PodkladSpolupracePozornosti } from "@/lib/na-kole/pozornost/vypocet";
import { odlozitKontroluAkce, overitKontroluBezeZmenyAkce } from "./actions";
import { nacistSpolupraciProSpravu } from "@/lib/na-kole/spoluprace/sit";
import { terminUpozorneniProSpravu } from "@/lib/na-kole/upozorneni/sit";

export const dynamic = "force-dynamic";

function textChybyMist(nacteni: { stav: string; hlaska?: string }): string {
  if (nacteni.stav === "odmitnuto") {
    return nacteni.hlaska ?? "Přihlášení správce je nutné.";
  }
  if (nacteni.stav === "neplatny") {
    return "Uložený dokument je neplatný. Seznam se nezobrazil.";
  }
  if (nacteni.stav === "neexistuje") {
    return "Dokument v úložišti není. Seznam se nezobrazil.";
  }
  return nacteni.hlaska ?? "Úložiště je nedostupné. Seznam se nenačetl.";
}

export default async function StrankaPozornost({
  searchParams,
}: {
  searchParams: Promise<{ ulozeno?: string; historie?: string }>;
}) {
  if (!(await jeAdminPrihlasen())) return null;
  const dotaz = await searchParams;
  const dnes = dnesVPraze();

  const [mista, spoluprace, nastaveni] = await Promise.all([
    nacistMistaProSpravu(),
    nacistSpolupraciProSpravu(),
    terminUpozorneniProSpravu(),
  ]);

  if (jeChybaNacteni(mista) || mista.stav !== "platny") {
    return (
      <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="pozornost">
        <section className="min-w-0" aria-labelledby="na-kole-admin-pozornost-chyba">
          <h2 id="na-kole-admin-pozornost-chyba" className="brana-nadpis-sekce">
            Pozornost
          </h2>
          <p className="brana-text">{textChybyMist(mista)}</p>
        </section>
      </NaKoleAdminObal>
    );
  }

  if (spoluprace.stav !== "platny" && spoluprace.stav !== "neexistuje") {
    return (
      <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="pozornost">
        <section className="min-w-0" aria-labelledby="na-kole-admin-pozornost-chyba">
          <h2 id="na-kole-admin-pozornost-chyba" className="brana-nadpis-sekce">
            Pozornost
          </h2>
          <p className="brana-text">Kontakty se nepodařilo načíst. Seznam se nezobrazil.</p>
        </section>
      </NaKoleAdminObal>
    );
  }

  if (!("ok" in nastaveni) || !nastaveni.ok) {
    const text = "hlaska" in nastaveni ? nastaveni.hlaska : "Nastavení kontroly kontaktů se nepodařilo načíst. Seznam se nezobrazil.";
    return (
      <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="pozornost">
        <section className="min-w-0" aria-labelledby="na-kole-admin-pozornost-chyba">
          <h2 id="na-kole-admin-pozornost-chyba" className="brana-nadpis-sekce">
            Pozornost
          </h2>
          <p className="brana-text">{text}</p>
        </section>
      </NaKoleAdminObal>
    );
  }

  const podklady: PodkladSpolupracePozornosti[] =
    spoluprace.stav === "platny"
      ? spoluprace.dokument.zaznamy.map((zaznam) => ({
          mistoId: zaznam.mistoId,
          generace: zaznam.generace,
          telefon: zaznam.telefon,
          overeniKontaktu: zaznam.overeniKontaktu,
          odkazy: zaznam.odkazy.map((odkaz) => ({
            generace: odkaz.generace,
            stav: odkaz.stav,
          })),
        }))
      : [];

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="pozornost">
      <UpozorneniHistorie
        text={dotaz.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null}
      />
      <SeznamPozornosti
        radky={sestavitRadkyPozornosti(mista.dokument.mista, podklady, dnes, nastaveni.termin)}
        dnes={dnes}
        overit={overitKontroluBezeZmenyAkce}
        odlozit={odlozitKontroluAkce}
        ulozeno={dotaz.ulozeno === "1"}
      />
    </NaKoleAdminObal>
  );
}
