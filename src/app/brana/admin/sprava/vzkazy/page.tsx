import { headers } from "next/headers";
import { BranaAdminFacebook } from "@/components/brana/admin/BranaAdminFacebook";
import { BranaAdminObal } from "@/components/brana/admin/BranaAdminObal";
import { BranaAdminVzkazy } from "@/components/brana/admin/BranaAdminVzkazy";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { ziskatOidcZHlavicek } from "@/lib/env-blob";
import { nacistSpolecnouSchranku } from "@/lib/na-kole/vzkazy/cteni";

/** Správa → Vzkazy. Čtení až po přihlášení. */
export default async function StrankaBranaAdminVzkazy() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const host = (await headers()).get("host");
  const oidc = await ziskatOidcZHlavicek();
  const schranka = await nacistSpolecnouSchranku(oidc);

  return (
    <BranaAdminObal host={host} aktivniCast="sprava" aktivniSpravaSekce="vzkazy">
      <BranaAdminVzkazy vzkazy={schranka.radky} chyba={schranka.chyba} />
      <BranaAdminFacebook />
    </BranaAdminObal>
  );
}
