"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BranaTextAktualizace } from "@/components/brana/BranaTextAktualizace";
import { BranaAtmosferaVez } from "@/components/brana/BranaAtmosferaVez";
import { NaKoleIkonaKolo } from "@/components/na-kole/NaKoleIkony";

export type StranaPrepinace = "mesto" | "kolo";

/** Aktivní strana odkaz není. Zavřený směr zůstane viditelný text. */
export function odkazStranyPrepinace(aktivni: boolean, href: string | null): string | null {
  if (aktivni || !href) return null;
  return href;
}

/** V Preview `/na-kole`. Mimo něj směr v hlavičce cíl nemá. */
export function odkazNaKoleVHlavicce(otevrenySmer: boolean): string | null {
  return otevrenySmer ? "/na-kole" : null;
}

const STYL_PREPINACE = `
.na-kole-prepinac {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: end;
  min-height: calc(2rem + 0.125rem + 0.9375rem * 1.375);
  margin-top: -0.5rem;
  padding: 0 0.75rem;
}
.na-kole-prepinac-strana {
  display: flex;
  justify-content: center;
  min-width: 0;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 400;
  line-height: 1.15;
}
.na-kole-prepinac-strana--aktivni {
  color: var(--na-kole-znacna);
  font-weight: 500;
}
.na-kole-prepinac a {
  color: inherit;
  text-decoration: none;
}
.na-kole-prepinac-stred {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.12rem;
}
.na-kole-prepinac-popis {
  position: relative;
  white-space: nowrap;
}
.na-kole-sipka {
  position: absolute;
  top: 50%;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  opacity: 0.7;
}
.na-kole-sipka--vlevo {
  right: calc(100% + 0.28rem);
  transform: translateY(-50%);
  animation: na-kole-sipka-vlevo 1.7s ease-in-out infinite;
}
.na-kole-sipka--vpravo {
  left: calc(100% + 0.28rem);
  transform: translateY(-50%);
  animation: na-kole-sipka-vpravo 1.7s ease-in-out infinite;
}
@keyframes na-kole-sipka-vlevo {
  0%, 68%, 100% { transform: translateY(-50%); }
  30% { transform: translateY(-50%) translateX(-3px); }
}
@keyframes na-kole-sipka-vpravo {
  0%, 68%, 100% { transform: translateY(-50%); }
  30% { transform: translateY(-50%) translateX(3px); }
}
.na-kole-radnice {
  width: calc(1.5rem * 0.875);
  height: calc(2.15rem * 0.875);
  flex-shrink: 0;
}
.na-kole-kolo {
  width: 2.5rem;
  height: 1.66rem;
  flex-shrink: 0;
}
.na-kole-aktualizace {
  position: absolute;
  top: 0.35rem;
  left: 0;
  right: 0;
  margin: 0;
  color: rgb(255 255 255 / 0.7);
  font-size: calc(0.875rem * 0.68 * 0.82);
  font-weight: 400;
  line-height: 1.375;
  letter-spacing: -0.025em;
  text-align: center;
  white-space: nowrap;
}
.na-kole-datum {
  margin: 0;
  padding: 0.12rem 0 0;
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.2;
  text-align: center;
}
.brana-verejna--den .na-kole-prepinac {
  --na-kole-znacna: #e5ad85;
}
.brana-verejna--noc .na-kole-prepinac {
  --na-kole-znacna: #cf9168;
}
`;

function StranaPrepinaceCasti({
  aktivni,
  href,
  children,
}: {
  aktivni: boolean;
  href: string | null;
  children: ReactNode;
}) {
  const trida = aktivni
    ? "na-kole-prepinac-strana na-kole-prepinac-strana--aktivni"
    : "na-kole-prepinac-strana";
  const cil = odkazStranyPrepinace(aktivni, href);

  return (
    <div className={trida}>
      {cil ? (
        <Link href={cil} className="na-kole-prepinac-stred">
          {children}
        </Link>
      ) : (
        <span className="na-kole-prepinac-stred">{children}</span>
      )}
    </div>
  );
}

export function BranaPrepinacCasti({
  datum,
  aktivni,
  odkazMesta,
  odkazKola,
}: {
  datum: string;
  aktivni: StranaPrepinace;
  odkazMesta: string | null;
  odkazKola: string | null;
}) {
  return (
    <div className="na-kole-prepinac">
      <style>{STYL_PREPINACE}</style>
      <p className="na-kole-aktualizace">
        <BranaTextAktualizace />
      </p>
      <StranaPrepinaceCasti aktivni={aktivni === "mesto"} href={odkazMesta}>
        <BranaAtmosferaVez className="na-kole-radnice" />
        <span className="na-kole-prepinac-popis">
          {aktivni !== "mesto" ? (
            <span className="na-kole-sipka na-kole-sipka--vlevo" aria-hidden>
              ←
            </span>
          ) : null}
          Ve městě
        </span>
      </StranaPrepinaceCasti>
      <p className="na-kole-datum">{datum}</p>
      <StranaPrepinaceCasti aktivni={aktivni === "kolo"} href={odkazKola}>
        <NaKoleIkonaKolo className="na-kole-kolo" />
        <span className="na-kole-prepinac-popis">
          {aktivni !== "kolo" ? (
            <span className="na-kole-sipka na-kole-sipka--vpravo" aria-hidden>
              →
            </span>
          ) : null}
          Na kole
        </span>
      </StranaPrepinaceCasti>
    </div>
  );
}
