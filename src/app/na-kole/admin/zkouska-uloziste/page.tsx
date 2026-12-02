import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { ZkouskaUlozeni } from "./ZkouskaUlozeni";

export const dynamic = "force-dynamic";

/**
 * Dočasná stránka praktické zkoušky.
 * Po vyhodnocení se odstraní. Veřejná část NA KOLE ji nepoužívá.
 */
export default async function StrankaZkouskyUlozeni() {
  if (!(await jeAdminPrihlasen())) return null;
  if (!jeNaKoleTestovaciBeh()) {
    return (
      <p className="px-6 py-10 text-sm text-text">
        Tahle zkouška běží jen na testovacím náhledu větve na-kole-etapa-1.
      </p>
    );
  }

  return <ZkouskaUlozeni />;
}
