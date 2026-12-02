import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaUpozorneni() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="upozorneni">
      <section className="space-y-3" aria-labelledby="na-kole-upozorneni">
        <h2 id="na-kole-upozorneni" className="brana-nadpis-sekce">
          Upozornění
        </h2>
        <p className="brana-text-jemny">Připravuje se. Teď se nic neodesílá a nic se nezapíná.</p>
        <ul className="space-y-2 text-sm font-light text-text">
          <li>stav upozornění na tomto telefonu</li>
          <li>zapnutí a vypnutí</li>
          <li>testovací upozornění</li>
          <li>pondělí 9:00 a čtvrtek 9:00, čas Europe/Prague</li>
          <li>upozornění jen tehdy, když něco vyžaduje pozornost</li>
        </ul>
      </section>
    </NaKoleAdminObal>
  );
}
