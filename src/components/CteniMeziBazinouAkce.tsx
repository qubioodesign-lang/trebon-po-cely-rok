"use client";

import { useState } from "react";
import Link from "next/link";
import { sdiletPolozku, sestavitSdileciUrl } from "@/lib/sdileni";
import { useMetriky } from "@/hooks/useMetriky";
import {
  ulozitPoziciGalerie,
  ulozitPolozkuGalerie,
} from "@/lib/uloziste";
import { oznacitZonuChciSeVracet } from "@/lib/chovani-navstevnika";

function IkonaSdileniCteni() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.59 13.51l6.83 3.98" />
      <path d="M15.41 6.51l-6.82 3.98" />
    </svg>
  );
}

export function CteniMeziBazinouSdileni({ polozkaId }: { polozkaId: string }) {
  const [potvrzeni, setPotvrzeni] = useState("");
  const { odeslat } = useMetriky();
  const sdileciUrl = sestavitSdileciUrl(polozkaId);

  const handleSdilet = async () => {
    setPotvrzeni("");
    odeslat("sdileni_fotografie", polozkaId);

    try {
      const vysledek = await sdiletPolozku(polozkaId);
      if (vysledek === "zkopirovano") {
        setPotvrzeni("odkaz zkopírován");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
    }
  };

  return (
    <div className="absolute left-3 top-3 text-text-jemny">
      <button
        type="button"
        onClick={() => void handleSdilet()}
        aria-label="sdílet"
        data-sdileci-url={sdileciUrl}
        className="flex h-11 w-11 items-center justify-center"
      >
        <IkonaSdileniCteni />
      </button>
      {potvrzeni ? (
        <p className="pointer-events-none absolute left-0 top-full mt-1 whitespace-nowrap text-left text-[0.625rem] text-text-velmiJemny">
          {potvrzeni}
        </p>
      ) : null}
    </div>
  );
}

export function CteniMeziBazinouChciSeVracet({
  polozkaId,
  aktualniIndex,
}: {
  polozkaId: string;
  aktualniIndex: number;
}) {
  const { odeslat } = useMetriky();

  return (
    <Link
      href={`/chci-se-vracet?polozka=${encodeURIComponent(polozkaId)}`}
      onClick={() => {
        ulozitPoziciGalerie(aktualniIndex);
        ulozitPolozkuGalerie(polozkaId);
        oznacitZonuChciSeVracet();
        odeslat("klik_chci_se_vracet");
      }}
      className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm tracking-wide text-text-jemny"
    >
      Chci se vracet
    </Link>
  );
}

export function CteniMeziBazinouZpet({ polozkaId }: { polozkaId: string }) {
  return (
    <Link
      href={`/?polozka=${encodeURIComponent(polozkaId)}`}
      className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm tracking-wide text-text-velmiJemny"
    >
      Zpět
    </Link>
  );
}

export function CteniMeziBazinouZavrit({ polozkaId }: { polozkaId: string }) {
  return (
    <Link
      href={`/?polozka=${encodeURIComponent(polozkaId)}`}
      aria-label="Zavřít"
      className="odkaz-jemny absolute right-3 top-3 inline-flex min-h-11 min-w-11 items-center justify-center"
    >
      zavřít
    </Link>
  );
}
