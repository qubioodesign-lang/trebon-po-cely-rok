import { FormularMista } from "@/components/na-kole/admin/FormularMista";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { dnesVPraze } from "@/lib/brana/cas";
import { prazdnyNavrhMista } from "@/lib/na-kole/admin/mista";
import { prazdnaSpolupraceFormulare } from "@/lib/na-kole/admin/spoluprace-formular";
import { NA_KOLE_HLASKA_HISTORIE_ULOZENI } from "@/lib/na-kole/historie/archiv";
import { nacistCasovyPohled } from "@/lib/na-kole/vyhodnoceni";

export const dynamic = "force-dynamic";

export default async function StrankaNoveMisto({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ulozeno?: string; historie?: string; pohled?: string }>;
}) {
  if (!(await jeAdminPrihlasen())) return null;
  const dotaz = await searchParams;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="mista">
      <FormularMista
        rezim="nove"
        puvodni={null}
        vychozi={prazdnyNavrhMista()}
        hledani={typeof dotaz.q === "string" ? dotaz.q : ""}
        pohled={nacistCasovyPohled(dotaz.pohled)}
        dnes={dnesVPraze()}
        pocatecniHlaska={dotaz.ulozeno === "1" ? "Uloženo." : null}
        pocatecniUpozorneni={
          dotaz.historie === "selhala" ? NA_KOLE_HLASKA_HISTORIE_ULOZENI : null
        }
        spoluprace={prazdnaSpolupraceFormulare()}
      />
    </NaKoleAdminObal>
  );
}
