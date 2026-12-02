import { FormularMista } from "@/components/na-kole/admin/FormularMista";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { prazdnyNavrhMista } from "@/lib/na-kole/admin/mista";

export const dynamic = "force-dynamic";

export default async function StrankaNoveMisto({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ulozeno?: string }>;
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
        pocatecniHlaska={dotaz.ulozeno === "1" ? "Uloženo." : null}
      />
    </NaKoleAdminObal>
  );
}
