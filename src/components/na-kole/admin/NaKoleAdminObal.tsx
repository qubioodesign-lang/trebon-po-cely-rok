import Link from "next/link";
import { NaKoleAdminOdhlaseni } from "@/components/na-kole/admin/NaKoleAdminOdhlaseni";
import {
  NA_KOLE_ADMIN_HLAVNI_CASTI,
  NA_KOLE_ADMIN_NADPIS,
  NA_KOLE_ADMIN_SPRAVA_SEKCE,
  naKoleAdminCesta,
  type NaKoleAdminHlavniCast,
  type NaKoleAdminSpravaSekce,
} from "@/lib/na-kole/admin/sekce";

type NaKoleAdminObalProps = {
  aktivniCast: NaKoleAdminHlavniCast;
  aktivniSpravaSekce?: NaKoleAdminSpravaSekce;
  children: React.ReactNode;
};

const ODKAZ =
  "inline-flex min-h-11 items-center text-sm";

/**
 * Obal administrace Na kole.
 * Stejný navigační princip jako městská BRÁNA, vlastní sekce.
 */
export function NaKoleAdminObal({
  aktivniCast,
  aktivniSpravaSekce,
  children,
}: NaKoleAdminObalProps) {
  return (
    <>
      <header className="brana-admin-hlavicka space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="brana-admin-nadpis min-w-0">{NA_KOLE_ADMIN_NADPIS}</h1>
          <NaKoleAdminOdhlaseni />
        </div>

        <nav className="flex flex-wrap gap-x-4" aria-label="Hlavní části administrace">
          {NA_KOLE_ADMIN_HLAVNI_CASTI.map((cast) => {
            const aktivni = cast.id === aktivniCast;

            return (
              <Link
                key={cast.id}
                href={naKoleAdminCesta(cast.segment)}
                className={`${ODKAZ} ${
                  aktivni ? "font-medium text-text" : "font-light text-text-jemny"
                }`}
                aria-current={aktivni ? "page" : undefined}
              >
                {cast.label}
              </Link>
            );
          })}
        </nav>

        {aktivniCast === "sprava" ? (
          <nav
            className="flex flex-wrap gap-x-4 border-t border-text-velmiJemny/15 pt-3"
            aria-label="Sekce správy"
          >
            {NA_KOLE_ADMIN_SPRAVA_SEKCE.map((sekce) => {
              const aktivni = sekce.id === aktivniSpravaSekce;

              return (
                <Link
                  key={sekce.id}
                  href={naKoleAdminCesta(sekce.segment)}
                  className={`${ODKAZ} ${
                    aktivni ? "font-medium text-text" : "font-light text-text-jemny"
                  }`}
                  aria-current={aktivni ? "page" : undefined}
                >
                  {sekce.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>

      <main className="brana-obal flex min-w-0 flex-1 flex-col">{children}</main>
    </>
  );
}
