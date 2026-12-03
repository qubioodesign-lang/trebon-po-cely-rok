import { VyberMist } from "@/components/na-kole/admin/VyberMist";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeChybaNacteni } from "@/lib/na-kole/admin/mista";
import { nacistMistaProSpravu } from "@/lib/na-kole/admin/mista-sit";

export const dynamic = "force-dynamic";

function textChyby(nacteni: { stav: string; hlaska?: string }): string {
  if (nacteni.stav === "odmitnuto") {
    return nacteni.hlaska ?? "Přihlášení správce je nutné.";
  }
  if (nacteni.stav === "neplatny") {
    return "Uložený dokument je neplatný. Výběr se nezobrazil.";
  }
  if (nacteni.stav === "neexistuje") {
    return "Dokument v úložišti není. Výběr se nezobrazil.";
  }
  return nacteni.hlaska ?? "Úložiště je nedostupné. Výběr se nenačetl.";
}

export default async function StrankaVyber() {
  if (!(await jeAdminPrihlasen())) return null;

  const nacteni = await nacistMistaProSpravu();

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="vyber">
      {jeChybaNacteni(nacteni) || nacteni.stav !== "platny" ? (
        <section className="w-full min-w-0 max-w-[600px] space-y-2" aria-labelledby="na-kole-admin-vyber-chyba">
          <h2 id="na-kole-admin-vyber-chyba" className="brana-nadpis-sekce">
            Výběr
          </h2>
          <p className="brana-text">{textChyby(nacteni)}</p>
        </section>
      ) : (
        <VyberMist mista={nacteni.dokument.mista} />
      )}
    </NaKoleAdminObal>
  );
}
