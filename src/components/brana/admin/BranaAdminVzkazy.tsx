"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { smazatBranaVzkazAkce, smazatIdentifikovanyVzkazAkce } from "@/app/brana/admin/actions";
import { VETA_INDIVIDUALNIHO_ODKAZU, type RadekSchranky } from "@/lib/na-kole/vzkazy/zprava";

type BranaAdminVzkazyProps = {
  vzkazy: RadekSchranky[];
  chyba: string | null;
};

function formatovatDatumCas(iso: string): string {
  const datum = new Date(iso);
  if (Number.isNaN(datum.getTime())) {
    return "neznámý čas";
  }

  return datum.toLocaleString("cs-CZ", {
    timeZone: "Europe/Prague",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function jeOdkazNaProvoz(hodnota: string | null): hodnota is string {
  return (
    typeof hodnota === "string" &&
    hodnota.startsWith("/na-kole/admin/sprava/mista/") &&
    !hodnota.includes("://") &&
    !hodnota.includes("..")
  );
}

export function BranaAdminVzkazy({
  vzkazy: vzkazyZServeru,
  chyba: chybaZServeru,
}: BranaAdminVzkazyProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [vzkazy, setVzkazy] = useState(vzkazyZServeru);
  const [mazeId, setMazeId] = useState<string | null>(null);
  const [chyba, setChyba] = useState<string | null>(chybaZServeru);

  useEffect(() => {
    setVzkazy(vzkazyZServeru);
    setChyba(chybaZServeru);
  }, [vzkazyZServeru, chybaZServeru]);

  const smazat = async (vzkaz: RadekSchranky) => {
    const klic = `${vzkaz.typ}:${vzkaz.id}`;
    setMazeId(klic);
    setChyba(null);

    try {
      const vysledek =
        vzkaz.typ === "anonymni"
          ? await smazatBranaVzkazAkce(vzkaz.id)
          : await smazatIdentifikovanyVzkazAkce(vzkaz.id);
      if (vysledek.uspech) {
        setVzkazy((predchozi) =>
          predchozi.filter((radek) => !(radek.typ === vzkaz.typ && radek.id === vzkaz.id)),
        );
        startTransition(() => {
          router.refresh();
        });
        return;
      }

      setChyba(vysledek.chyba);
    } catch {
      setChyba("Vzkaz se nepodařilo smazat.");
    } finally {
      setMazeId(null);
    }
  };

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-light text-text-jemny">Vzkazy</h2>

      {chyba ? (
        <p className="text-sm text-text" role="alert">
          {chyba}
        </p>
      ) : null}

      {vzkazy.length === 0 && !chybaZServeru ? (
        <p className="text-sm font-light text-text-jemny">Žádné vzkazy.</p>
      ) : vzkazy.length > 0 ? (
        <ul className="space-y-4">
          {vzkazy.map((vzkaz) => (
            <li
              key={`${vzkaz.typ}-${vzkaz.id}`}
              className="border-b border-text-velmiJemny/15 pb-4 last:border-b-0"
            >
              {vzkaz.typ === "anonymni" ? (
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-xs tabular-nums text-text-velmiJemny">
                      {formatovatDatumCas(vzkaz.vytvoreno)}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm font-light leading-relaxed text-text">
                      {vzkaz.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void smazat(vzkaz)}
                    disabled={mazeId === `${vzkaz.typ}:${vzkaz.id}`}
                    className="min-h-11 flex-shrink-0 border border-text-velmiJemny/30 px-3 py-1.5 text-sm text-text disabled:opacity-50"
                  >
                    {mazeId === `${vzkaz.typ}:${vzkaz.id}` ? "Mažu…" : "Smazat"}
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="break-words text-sm font-light text-text">{vzkaz.nazev}</p>
                    <p className="text-xs tabular-nums text-text-velmiJemny">
                      {formatovatDatumCas(vzkaz.vytvoreno)}
                    </p>
                    <p className="text-sm font-light text-text">{VETA_INDIVIDUALNIHO_ODKAZU}</p>
                    <p className="whitespace-pre-wrap break-words text-sm font-light leading-relaxed text-text">
                      {vzkaz.text}
                    </p>
                    {jeOdkazNaProvoz(vzkaz.uprava) ? (
                      <Link
                        href={vzkaz.uprava}
                        className="inline-flex min-h-11 items-center border border-text-velmiJemny/30 px-3 py-1.5 text-sm text-text"
                      >
                        Upravit provoz
                      </Link>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => void smazat(vzkaz)}
                    disabled={mazeId === `${vzkaz.typ}:${vzkaz.id}`}
                    className="min-h-11 flex-shrink-0 border border-text-velmiJemny/30 px-3 py-1.5 text-sm text-text disabled:opacity-50"
                  >
                    {mazeId === `${vzkaz.typ}:${vzkaz.id}` ? "Mažu…" : "Smazat"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
