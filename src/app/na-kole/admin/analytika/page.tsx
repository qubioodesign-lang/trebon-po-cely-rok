import { BranaAdminPlaceholder } from "@/components/brana/admin/BranaAdminPlaceholder";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaNaKoleAnalytika() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  return (
    <NaKoleAdminObal aktivniCast="analytika">
      <BranaAdminPlaceholder
        nadpis="Analytika"
        popis="Sekce je připravená. Zatím nesbírá žádná data."
      />
    </NaKoleAdminObal>
  );
}
