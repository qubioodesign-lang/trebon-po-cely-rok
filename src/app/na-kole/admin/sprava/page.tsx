import { redirect } from "next/navigation";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { naKoleAdminCesta } from "@/lib/na-kole/admin/sekce";

export default async function StrankaNaKoleAdminSprava() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  redirect(naKoleAdminCesta("sprava/pozornost"));
}
