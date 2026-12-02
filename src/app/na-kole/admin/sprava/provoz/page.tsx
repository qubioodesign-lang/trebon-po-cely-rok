import { NaKoleAdminObal } from "@/components/na-kole/admin/NaKoleAdminObal";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import type { BranaDatum } from "@/lib/brana/cas";
import { seraditMista, textProvoznihoUdaje } from "@/lib/na-kole/pohledy";
import {
  NA_KOLE_UKAZKOVA_MISTA,
  type NaKoleMisto,
} from "@/lib/na-kole/ukazkova-data";

const DNY = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"] as const;

function formatData(datum: BranaDatum): string {
  return `${datum.den}. ${datum.mesic}. ${datum.rok}`;
}

function textVyjimky(misto: NaKoleMisto): string[] {
  return (misto.vyjimky ?? []).map((vyjimka) => {
    const od = formatData(vyjimka.od);
    const konec = formatData(vyjimka.do);
    const rozsah = od === konec ? od : `${od} – ${konec}`;
    return `${rozsah} · ${textProvoznihoUdaje(vyjimka.udaj)}`;
  });
}

export default async function StrankaNaKoleProvoz() {
  if (!(await jeAdminPrihlasen())) {
    return null;
  }

  const { vyber, ostatni } = seraditMista(NA_KOLE_UKAZKOVA_MISTA);

  return (
    <NaKoleAdminObal aktivniCast="sprava" aktivniSpravaSekce="provoz">
      <section className="space-y-8" aria-labelledby="na-kole-admin-provoz">
        <header className="space-y-2">
          <h2 id="na-kole-admin-provoz" className="brana-nadpis-sekce">
            Provoz
          </h2>
          <p className="brana-text-jemny">
            Ukázkový pravidelný týden a výjimky, jen ke čtení.
          </p>
        </header>

        <ul className="space-y-8">
          {[...vyber, ...ostatni].map((misto) => {
            const vyjimky = textVyjimky(misto);

            return (
              <li key={misto.id} className="space-y-2">
                <h3 className="text-sm font-medium text-text">
                  {misto.nazev}
                  {misto.lokalita ? (
                    <span className="font-light text-text-jemny">
                      {" "}
                      · {misto.lokalita}
                    </span>
                  ) : null}
                </h3>
                <ul className="space-y-1">
                  {misto.tyden.map((udaj, index) => (
                    <li
                      key={DNY[index]}
                      className="text-sm font-light text-text"
                    >
                      {DNY[index]} {textProvoznihoUdaje(udaj)}
                    </li>
                  ))}
                </ul>
                {vyjimky.length > 0 ? (
                  <ul className="space-y-1">
                    {vyjimky.map((radek) => (
                      <li
                        key={radek}
                        className="text-sm font-light text-text-jemny"
                      >
                        výjimka {radek}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </NaKoleAdminObal>
  );
}
