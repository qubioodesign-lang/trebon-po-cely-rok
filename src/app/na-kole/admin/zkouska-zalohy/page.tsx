import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { ZkouskaZalohy } from "./ZkouskaZalohy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Dočasná stránka praktické zkoušky záloh.
 * Po vyhodnocení se odstraní. Veřejná část NA KOLE ji nepoužívá.
 */
export default async function StrankaZkouskyZalohy() {
  if (!(await jeAdminPrihlasen())) return null;
  if (!jeNaKoleTestovaciBeh()) {
    return (
      <p className="px-6 py-10 text-sm text-text">
        Tahle zkouška běží jen na testovacím náhledu větve na-kole-etapa-1.
      </p>
    );
  }

  return <ZkouskaZalohy />;
}
