"use client";

import { useEffect, useState } from "react";

const DEN = "/na-kole/na-kole-den.jpg";
const NOC = "/na-kole/na-kole-noc.jpg";

type NaKolePozadiProps = {
  nocRezim: boolean;
};

/** Stejný princip jako master pozadí BRÁNY: obě vrstvy, prolnutí 1,5 s. */
export function NaKolePozadi({ nocRezim }: NaKolePozadiProps) {
  const [pripraveno, setPripraveno] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPripraveno(true);
    });
    return () => {
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      className="na-kole-pozadi"
      data-na-kole-pozadi-pripraveno={pripraveno ? "true" : undefined}
      aria-hidden
    >
      <div
        className={
          nocRezim
            ? "na-kole-pozadi-vrstva"
            : "na-kole-pozadi-vrstva na-kole-pozadi-vrstva--viditelna"
        }
        style={{ ["--na-kole-pozadi-url" as string]: `url("${DEN}")` }}
      >
        <div className="na-kole-pozadi-obraz" />
        <div className="na-kole-pozadi-zavoj" />
      </div>
      <div
        className={
          nocRezim
            ? "na-kole-pozadi-vrstva na-kole-pozadi-vrstva--viditelna"
            : "na-kole-pozadi-vrstva"
        }
        style={{ ["--na-kole-pozadi-url" as string]: `url("${NOC}")` }}
      >
        <div className="na-kole-pozadi-obraz" />
        <div className="na-kole-pozadi-zavoj na-kole-pozadi-zavoj--noc" />
      </div>
    </div>
  );
}
