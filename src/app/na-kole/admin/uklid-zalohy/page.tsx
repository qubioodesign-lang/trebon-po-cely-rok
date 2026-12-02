import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { UklidZalohy } from "./UklidZalohy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Dočasné odstranění jedné bezpečnostní zálohy po praktické zkoušce.
 * Po vyhodnocení se stránka odstraní.
 */
export default async function StrankaUkliduZalohy() {
  if (!(await jeAdminPrihlasen())) return null;
  if (!jeNaKoleTestovaciBeh()) {
    return (
      <p className="px-6 py-10 text-sm text-text">
        Tenhle úklid běží jen na testovacím náhledu větve na-kole-etapa-1.
      </p>
    );
  }

  return <UklidZalohy />;
}
