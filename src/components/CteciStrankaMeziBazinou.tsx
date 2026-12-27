import type { ReactNode } from "react";

/** Schválené znění záhlaví čtecí stránky. Zalamuje se podle šířky displeje. */
export const CTENI_NADPIS = "Mezi bažinou a kavárnou";

export const CTENI_PREDSTAVENi = [
  "Kdysi jsem se do Třeboně jen občas vracel, dnes tu žiji.",
  "Mezi bažinou a kavárnou, mezi touláním krajinou a návraty do města.",
  "Poznávám Třeboň v čase letního ruchu i v měsících, kdy se všechno trochu ztiší.",
] as const;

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

interface PropsCteciStrankaMeziBazinou {
  autorskyText: string;
  /** Náhled nechává sdílení, návrat i Chci se vracet jen vizuální. */
  pouzeNahled?: boolean;
  akceSdileni?: ReactNode;
  akceChciSeVracet?: ReactNode;
  akceZpet?: ReactNode;
}

/**
 * Prezentační čtecí stránka. Používá ji náhled i veřejná adresa.
 * V náhledu nic neukládá, nesdílí, nespouští instalaci ani analytiku.
 */
export function CteciStrankaMeziBazinou({
  autorskyText,
  pouzeNahled = true,
  akceSdileni,
  akceChciSeVracet,
  akceZpet,
}: PropsCteciStrankaMeziBazinou) {
  const nahled = pouzeNahled !== false;

  return (
    <div className="relative flex h-full w-full flex-col bg-krem text-text">
      {nahled || !akceSdileni ? (
        <div
          className="pointer-events-none absolute right-3 top-3 text-text-jemny"
          aria-hidden={nahled ? true : undefined}
        >
          <span className="flex h-11 w-11 items-center justify-center">
            <IkonaSdileniCteni />
          </span>
        </div>
      ) : (
        akceSdileni
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-14">
        <header className="mx-auto max-w-sm text-center">
          <h1 className="text-[0.9375rem] font-normal tracking-tight text-text">
            {CTENI_NADPIS}
          </h1>
          <div className="mt-4 space-y-0 text-[0.7rem] font-light leading-snug text-text-jemny">
            {CTENI_PREDSTAVENi.map((veta) => (
              <p key={veta}>{veta}</p>
            ))}
          </div>
        </header>

        <div className="mx-auto mt-8 max-w-sm whitespace-pre-wrap break-words text-left text-[0.9375rem] font-normal leading-relaxed text-text">
          {autorskyText}
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 px-6 pb-6 pt-2 text-center">
        {nahled || !akceChciSeVracet ? (
          <span className="text-sm tracking-wide text-text-jemny">
            Chci se vracet
          </span>
        ) : (
          akceChciSeVracet
        )}
        {nahled || !akceZpet ? (
          <span className="text-sm tracking-wide text-text-velmiJemny">Zpět</span>
        ) : (
          akceZpet
        )}
      </div>
    </div>
  );
}
