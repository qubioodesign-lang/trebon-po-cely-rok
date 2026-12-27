"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useMetriky } from "@/hooks/useMetriky";

interface PropsBlokPopisuCistDalGalerie {
  polozkaId: string;
  children: ReactNode;
}

/**
 * Jedna klikací plocha pro popis a Číst dál.
 * Jedno běžné aktivování odešle jednu událost a otevře čtecí stránku.
 * Odeslání metriky navigaci nezdržuje.
 */
export function BlokPopisuCistDalGalerie({
  polozkaId,
  children,
}: PropsBlokPopisuCistDalGalerie) {
  const { odeslatAVypravit } = useMetriky();

  return (
    <Link
      href={`/mezi-bazinou-a-kavarnou?polozka=${encodeURIComponent(polozkaId)}`}
      className="flex flex-col items-center text-center no-underline"
      onClick={() => {
        odeslatAVypravit("klik_cist_dal", polozkaId);
      }}
    >
      {children}
      <span className="mt-2 text-center text-sm font-normal tracking-wide text-white">
        Číst dál{" "}
        <span aria-hidden="true" className="font-light">
          →
        </span>
      </span>
    </Link>
  );
}
