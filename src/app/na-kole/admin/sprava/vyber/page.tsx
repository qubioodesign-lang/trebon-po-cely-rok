import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { NaKolePripravenaSekce } from "@/components/na-kole/admin/NaKolePripravenaSekce";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaVyber() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="vyber">
      <NaKolePripravenaSekce
        nadpis="Výběr"
        popis="Zařazení míst do Výběru a jejich pořadí tu zatím není. Seznam míst Výběr nemění."
      />
    </NaKoleAdminObal>
  );
}
