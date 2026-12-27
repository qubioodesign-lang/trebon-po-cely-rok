"use client";

import { useEffect } from "react";
import { CteciStrankaMeziBazinou } from "@/components/CteciStrankaMeziBazinou";

interface PropsAdminNahledCteni {
  autorskyText: string;
  onZavrit: () => void;
}

const REFERENCNI_SIRKA_NAHLEDU_PX = 320;
const POMER_SIRKA = 390;
const POMER_VYSKA = 844;
const VIDITELNA_SIRKA = `min(${REFERENCNI_SIRKA_NAHLEDU_PX}px, calc(100vw - 2rem), calc((100dvh - 4.5rem) * ${POMER_SIRKA} / ${POMER_VYSKA}))`;
const MERITKO = `min(1, calc((100vw - 2rem) / ${REFERENCNI_SIRKA_NAHLEDU_PX}px), calc((100dvh - 4.5rem) / (${REFERENCNI_SIRKA_NAHLEDU_PX}px * ${POMER_VYSKA} / ${POMER_SIRKA})))`;

/** Náhled čtecí stránky v mobilních proporcích. Nic neukládá. */
export function AdminNahledCteni({
  autorskyText,
  onZavrit,
}: PropsAdminNahledCteni) {
  useEffect(() => {
    const zavritKlavesou = (event: KeyboardEvent) => {
      if (event.key === "Escape") onZavrit();
    };
    window.addEventListener("keydown", zavritKlavesou);
    return () => window.removeEventListener("keydown", zavritKlavesou);
  }, [onZavrit]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Náhled čtecí stránky"
      onClick={onZavrit}
    >
      <div
        className="flex max-h-full flex-col items-center gap-3"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onZavrit}
          className="text-xs text-white/85"
        >
          zavřít
        </button>

        <div
          className="relative overflow-hidden"
          style={{
            width: VIDITELNA_SIRKA,
            aspectRatio: `${POMER_SIRKA} / ${POMER_VYSKA}`,
          }}
        >
          <div
            className="absolute left-0 top-0 overflow-hidden bg-krem"
            style={{
              width: REFERENCNI_SIRKA_NAHLEDU_PX,
              height: `calc(${REFERENCNI_SIRKA_NAHLEDU_PX}px * ${POMER_VYSKA} / ${POMER_SIRKA})`,
              transform: `scale(${MERITKO})`,
              transformOrigin: "top left",
            }}
          >
            <CteciStrankaMeziBazinou autorskyText={autorskyText} pouzeNahled />
          </div>
        </div>
      </div>
    </div>
  );
}
