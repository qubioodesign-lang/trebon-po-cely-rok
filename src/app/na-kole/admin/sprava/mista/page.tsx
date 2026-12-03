import { SeznamMist } from "@/components/na-kole/admin/SeznamMist";
import { UpozorneniHistorie } from "@/components/na-kole/admin/UpozorneniHistorie";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeChybaNacteni } from "@/lib/na-kole/admin/mista";
import {
  NA_KOLE_HLASKA_HISTORIE_ODSTRANENI,
  NA_KOLE_HLASKA_HISTORIE_ULOZENI,
} from "@/lib/na-kole/historie/archiv";
import { dnesVPraze } from "@/lib/brana/cas";
import { nacistMistaProSpravu } from "@/lib/na-kole/admin/mista-sit";
import { nacistCasovyPohled } from "@/lib/na-kole/vyhodnoceni";

export const dynamic = "force-dynamic";

function textChyby(nacteni: { stav: string; hlaska?: string }): string {
  if (nacteni.stav === "odmitnuto") {
    return nacteni.hlaska ?? "Přihlášení správce je nutné.";
  }
  if (nacteni.stav === "neplatny") {
    return "Uložený dokument je neplatný. Seznam se nezobrazil.";
  }
  if (nacteni.stav === "neexistuje") {
    return "Dokument v úložišti není. Seznam se nezobrazil.";
  }
  return nacteni.hlaska ?? "Úložiště je nedostupné. Seznam míst se nenačetl.";
}

export default async function StrankaMist({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    ulozeno?: string;
    odstraneno?: string;
    historie?: string;
    pohled?: string;
  }>;
}) {
  if (!(await jeAdminPrihlasen())) return null;

  const dotaz = await searchParams;
  const nacteni = await nacistMistaProSpravu();
  const hlaska =
    dotaz.odstraneno === "1"
      ? "Místo je odstraněné."
      : dotaz.ulozeno === "1"
        ? "Uloženo."
        : null;
  const upozorneni =
    dotaz.historie === "selhala"
      ? dotaz.odstraneno === "1"
        ? NA_KOLE_HLASKA_HISTORIE_ODSTRANENI
        : NA_KOLE_HLASKA_HISTORIE_ULOZENI
      : null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="mista">
      {jeChybaNacteni(nacteni) || nacteni.stav !== "platny" ? (
        <section className="space-y-2" aria-labelledby="na-kole-admin-mista-chyba">
          <UpozorneniHistorie text={upozorneni} />
          <h2 id="na-kole-admin-mista-chyba" className="brana-nadpis-sekce">
            Místa
          </h2>
          <p className="brana-text">{textChyby(nacteni)}</p>
        </section>
      ) : (
        <SeznamMist
          mista={nacteni.dokument.mista}
          pocatecniHledani={typeof dotaz.q === "string" ? dotaz.q : ""}
          pohled={nacistCasovyPohled(dotaz.pohled)}
          dnes={dnesVPraze()}
          hlaska={hlaska}
          upozorneni={upozorneni}
        />
      )}
    </NaKoleAdminObal>
  );
}
