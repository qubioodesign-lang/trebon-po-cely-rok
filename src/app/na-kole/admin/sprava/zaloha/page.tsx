import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { NaKoleUceniPrehled } from "@/components/na-kole/admin/NaKoleUceniPrehled";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { prehledZCteniHistorie } from "@/lib/na-kole/historie/archiv";
import { nacistNaKoleHistoriiProZobrazeni } from "@/lib/na-kole/historie/blob";

export const dynamic = "force-dynamic";

export default async function StrankaZaloha() {
  if (!(await jeAdminPrihlasen())) return null;
  const prehled = prehledZCteniHistorie(await nacistNaKoleHistoriiProZobrazeni());

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="zaloha">
      <h2 className="brana-nadpis-sekce">Záloha</h2>
      <p className="text-sm text-text-jemny">Obsluha záchranných záloh tu zatím není.</p>
      <NaKoleUceniPrehled prehled={prehled} />
    </NaKoleAdminObal>
  );
}
