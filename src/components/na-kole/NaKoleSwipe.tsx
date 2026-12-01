"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  naKoleHref,
  NA_KOLE_POHLEDY,
  sousedniNaKolePohled,
  type NaKolePohled,
  type NaKoleVzhled,
} from "@/lib/na-kole/pohledy";

const MIN_VZDALENOST_SWIPE = 50;
const PRAH_ROZHODNUTI_SMERU = 10;
const LISTOVANI_TRVANI_MS = 360;
const LISTOVANI_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

type TouchStav = {
  aktivni: boolean;
  vodorovne: boolean;
  rozhodnuto: boolean;
  startX: number;
  startY: number;
};

type ListovaniPending = {
  html: string;
  smer: 1 | -1;
  na: NaKolePohled;
};

type PrechodStav = {
  html: string;
  smer: 1 | -1;
  bezi: boolean;
};

let listovaniPending: ListovaniPending | null = null;
let zachytitZivyObsahHtml: (() => string | null) | null = null;

function indexPohledu(pohled: NaKolePohled): number {
  return NA_KOLE_POHLEDY.findIndex((polozka) => polozka.id === pohled);
}

function preferujeReducedMotion(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function pripravitNaKoleListovani(z: NaKolePohled, na: NaKolePohled): void {
  if (z === na || preferujeReducedMotion()) {
    listovaniPending = null;
    return;
  }

  const indexZ = indexPohledu(z);
  const indexNa = indexPohledu(na);
  const html = zachytitZivyObsahHtml?.();

  if (indexZ < 0 || indexNa < 0 || !html) {
    listovaniPending = null;
    return;
  }

  listovaniPending = {
    html,
    smer: indexNa > indexZ ? 1 : -1,
    na,
  };
}

function vzitListovaniPending(ocekavana: NaKolePohled): ListovaniPending | null {
  if (!listovaniPending || listovaniPending.na !== ocekavana) {
    return null;
  }
  const pending = listovaniPending;
  listovaniPending = null;
  return pending;
}

function jeInteraktivniPrvek(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  return !!target.closest(
    'a, button, input, textarea, select, label, [role="button"], [contenteditable="true"]',
  );
}

type NaKoleSwipeProps = {
  aktivniPohled: NaKolePohled;
  vzhled: NaKoleVzhled | null;
  children: ReactNode;
};

export function NaKoleSwipe({ aktivniPohled, vzhled, children }: NaKoleSwipeProps) {
  const router = useRouter();
  const stavRef = useRef<TouchStav | null>(null);
  const zivyObsahRef = useRef<HTMLDivElement | null>(null);
  const [prechod, setPrechod] = useState<PrechodStav | null>(() => {
    if (typeof window === "undefined" || preferujeReducedMotion()) {
      return null;
    }
    const pending = vzitListovaniPending(aktivniPohled);
    if (!pending) {
      return null;
    }
    return { html: pending.html, smer: pending.smer, bezi: false };
  });

  useEffect(() => {
    zachytitZivyObsahHtml = () => zivyObsahRef.current?.innerHTML ?? null;
    return () => {
      zachytitZivyObsahHtml = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!prechod || prechod.bezi) {
      return;
    }

    let zruseno = false;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (!zruseno) {
          setPrechod((stav) => (stav ? { ...stav, bezi: true } : null));
        }
      });
    });

    return () => {
      zruseno = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [prechod]);

  useEffect(() => {
    if (!prechod?.bezi) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setPrechod(null);
    }, LISTOVANI_TRVANI_MS + 80);
    return () => {
      window.clearTimeout(timeout);
    };
  }, [prechod?.bezi]);

  const naviguj = (smer: "predchozi" | "nasledujici") => {
    const cil = sousedniNaKolePohled(aktivniPohled, smer);
    if (!cil) {
      return;
    }
    pripravitNaKoleListovani(aktivniPohled, cil.id);
    router.push(naKoleHref(cil.cesta, vzhled));
  };

  const onTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    if (jeInteraktivniPrvek(event.target)) {
      return;
    }
    const touch = event.changedTouches[0] ?? event.touches[0];
    if (!touch) {
      return;
    }
    stavRef.current = {
      aktivni: true,
      vodorovne: false,
      rozhodnuto: false,
      startX: touch.clientX,
      startY: touch.clientY,
    };
  };

  const onTouchMove = (event: React.TouchEvent<HTMLElement>) => {
    const stav = stavRef.current;
    if (!stav?.aktivni || stav.rozhodnuto) {
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const dx = Math.abs(touch.clientX - stav.startX);
    const dy = Math.abs(touch.clientY - stav.startY);
    if (dx < PRAH_ROZHODNUTI_SMERU && dy < PRAH_ROZHODNUTI_SMERU) {
      return;
    }
    if (dy > dx) {
      stavRef.current = null;
      return;
    }
    stav.vodorovne = true;
    stav.rozhodnuto = true;
  };

  const onTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const stav = stavRef.current;
    stavRef.current = null;
    if (!stav?.aktivni || !stav.vodorovne) {
      return;
    }
    const touch = event.changedTouches[0];
    if (!touch) {
      return;
    }
    const dx = touch.clientX - stav.startX;
    if (Math.abs(dx) < MIN_VZDALENOST_SWIPE) {
      return;
    }
    naviguj(dx < 0 ? "nasledujici" : "predchozi");
  };

  const odjezdTransform = prechod
    ? prechod.bezi
      ? `translate3d(${-prechod.smer * 100}%, 0, 0)`
      : "translate3d(0, 0, 0)"
    : undefined;
  const prijezdTransform = prechod
    ? prechod.bezi
      ? "translate3d(0, 0, 0)"
      : `translate3d(${prechod.smer * 100}%, 0, 0)`
    : undefined;

  const viewportStyle = {
    ["--na-kole-listovani-trvani" as string]: `${LISTOVANI_TRVANI_MS}ms`,
    ["--na-kole-listovani-easing" as string]: LISTOVANI_EASING,
  } as CSSProperties;

  return (
    <section
      className="na-kole-obsah"
      aria-label="Zastávky"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        stavRef.current = null;
      }}
    >
      {prechod ? (
        <div className="na-kole-listovani" style={viewportStyle}>
          <div
            className={
              prechod.bezi
                ? "na-kole-listovani-panel na-kole-listovani-panel--odjezd na-kole-listovani-panel--bezi"
                : "na-kole-listovani-panel na-kole-listovani-panel--odjezd"
            }
            style={{ transform: odjezdTransform }}
            aria-hidden
            dangerouslySetInnerHTML={{ __html: prechod.html }}
          />
          <div
            ref={zivyObsahRef}
            className={
              prechod.bezi
                ? "na-kole-listovani-panel na-kole-listovani-panel--prijezd na-kole-listovani-panel--bezi"
                : "na-kole-listovani-panel na-kole-listovani-panel--prijezd"
            }
            style={{ transform: prijezdTransform }}
            onTransitionEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                event.propertyName === "transform"
              ) {
                setPrechod(null);
              }
            }}
          >
            {children}
          </div>
        </div>
      ) : (
        <div ref={zivyObsahRef}>{children}</div>
      )}
    </section>
  );
}
