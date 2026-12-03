import { NaKoleAdminFacebook } from "@/components/na-kole/admin/NaKoleAdminFacebook";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaFacebook() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="facebook">
      <NaKoleAdminFacebook />
    </NaKoleAdminObal>
  );
}
