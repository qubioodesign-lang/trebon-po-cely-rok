import { FormularTerminKontaktu } from "@/components/na-kole/admin/FormularTerminKontaktu";
import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import { terminUpozorneniProSpravu } from "@/lib/na-kole/upozorneni/sit";

export const dynamic = "force-dynamic";

function textChyby(nastaveni: Awaited<ReturnType<typeof terminUpozorneniProSpravu>>): string | null {
  if ("ok" in nastaveni) return nastaveni.ok ? null : nastaveni.hlaska;
  return nastaveni.hlaska;
}

export default async function StrankaUpozorneni() {
  if (!(await jeAdminPrihlasen())) return null;
  const nastaveni = await terminUpozorneniProSpravu();
  const chyba = textChyby(nastaveni);

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="upozorneni">
      <section className="min-w-0" aria-labelledby="na-kole-upozorneni">
        <h2 id="na-kole-upozorneni" className="brana-nadpis-sekce">
          Upozornění
        </h2>
        <p className="brana-text-jemny">Termín se opakuje každý rok podle pražského data (Europe/Prague).</p>
        {chyba || !("ok" in nastaveni) || !nastaveni.ok ? (
          <p className="brana-text">{chyba}</p>
        ) : (
          <FormularTerminKontaktu den={nastaveni.termin.den} mesic={nastaveni.termin.mesic} etag={nastaveni.etag} />
        )}
      </section>
    </NaKoleAdminObal>
  );
}
