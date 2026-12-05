import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { NaKoleSpolupraceZalohyPrehled } from "@/components/na-kole/admin/NaKoleSpolupraceZalohyPrehled";
import { NaKoleUceniPrehled } from "@/components/na-kole/admin/NaKoleUceniPrehled";
import { NaKoleZalohyPrehled } from "@/components/na-kole/admin/NaKoleZalohyPrehled";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { prehledZCteniHistorie } from "@/lib/na-kole/historie/archiv";
import { nacistNaKoleHistoriiProZobrazeni } from "@/lib/na-kole/historie/blob";
import { nacistSeznamZalohDokumentuNaKole } from "@/lib/na-kole/zaloha/sit";
import { nacistSeznamSouboruZalohySpoluprace } from "@/lib/na-kole/zaloha-spoluprace/sit";

export const dynamic = "force-dynamic";

export default async function StrankaZaloha() {
  if (!(await jeAdminPrihlasen())) return null;
  const [prehledHistorie, seznam, seznamSpoluprace] = await Promise.all([
    nacistNaKoleHistoriiProZobrazeni(),
    nacistSeznamZalohDokumentuNaKole(),
    nacistSeznamSouboruZalohySpoluprace(),
  ]);
  const prehled = prehledZCteniHistorie(prehledHistorie);

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="zaloha">
      <h2 className="brana-nadpis-sekce">Záloha</h2>
      <NaKoleZalohyPrehled
        polozky={seznam.stav === "nacteno" ? seznam.polozky : []}
        hlaskaSeznamu={seznam.stav === "nacteno" ? null : seznam.hlaska}
      />
      <NaKoleUceniPrehled prehled={prehled} />
      <NaKoleSpolupraceZalohyPrehled
        polozky={seznamSpoluprace.stav === "nacteno" ? seznamSpoluprace.polozky : []}
        hlaskaSeznamu={seznamSpoluprace.stav === "nacteno" ? null : seznamSpoluprace.hlaska}
      />
    </NaKoleAdminObal>
  );
}
