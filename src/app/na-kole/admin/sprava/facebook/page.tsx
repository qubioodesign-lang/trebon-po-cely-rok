import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";

export default async function StrankaFacebook() {
  if (!(await jeAdminPrihlasen())) return null;

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="facebook">
      <section className="space-y-3" aria-labelledby="na-kole-facebook">
        <h2 id="na-kole-facebook" className="brana-nadpis-sekce">
          Facebook
        </h2>
        <p className="brana-text-jemny">
          Připravuje se. Teď se nenahrává žádný obrázek a nevytváří se žádný odkaz.
        </p>
        <ul className="space-y-2 text-sm font-light text-text">
          <li>výběr obrázku</li>
          <li>nahrání obrázku</li>
          <li>odkaz, který otevře NA KOLE v pohledu Dnes</li>
        </ul>
      </section>
    </NaKoleAdminObal>
  );
}
