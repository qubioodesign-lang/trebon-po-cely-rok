import { FormularMista } from "@/components/na-kole/admin/FormularMista";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeChybaNacteni, navrhZMista } from "@/lib/na-kole/admin/mista";
import { nacistMistaProSpravu } from "@/lib/na-kole/admin/mista-sit";

export const dynamic = "force-dynamic";

export default async function StrankaMista({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  if (!(await jeAdminPrihlasen())) return null;
  const { id } = await params;
  const dotaz = await searchParams;
  const nacteni = await nacistMistaProSpravu();
  const misto =
    nacteni.stav === "platny"
      ? (nacteni.dokument.mista.find((polozka) => polozka.id === id) ?? null)
      : null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="mista">
      {nacteni.stav !== "platny" || jeChybaNacteni(nacteni) ? (
        <p className="brana-text">Místo se nepodařilo načíst. Úpravy se neotevřely.</p>
      ) : misto ? (
        <FormularMista
          rezim="uprava"
          puvodni={misto}
          vychozi={navrhZMista(misto)}
          hledani={typeof dotaz.q === "string" ? dotaz.q : ""}
          pocatecniHlaska={null}
        />
      ) : (
        <p className="brana-text">Tohle místo v dokumentu není.</p>
      )}
    </NaKoleAdminObal>
  );
}
