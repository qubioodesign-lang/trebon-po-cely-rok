import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { NaKolePripravenaSekce } from "@/components/na-kole/admin/NaKolePripravenaSekce";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaZaloha() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="zaloha">
      <NaKolePripravenaSekce
        nadpis="Záloha"
        popis="Obsluha záloh v administraci tu zatím není. Tahle stránka nic nestahuje ani neobnovuje."
      />
    </NaKoleAdminObal>
  );
}
