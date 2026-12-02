import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { NaKolePripravenaSekce } from "@/components/na-kole/admin/NaKolePripravenaSekce";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaPozornost() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="pozornost">
      <NaKolePripravenaSekce
        nadpis="Pozornost"
        popis="Až bude hotová, bude to výchozí stránka správy. Teď tu nejsou žádné provozní údaje."
      />
    </NaKoleAdminObal>
  );
}
