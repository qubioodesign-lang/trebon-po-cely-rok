import {
  NA_KOLE_DNY,
  NA_KOLE_MEZE,
  NA_KOLE_VERZE_DOKUMENTU,
  validovatNaKoleDokument,
  type NaKoleDen,
  type NaKoleMisto,
  type NaKoleStavDne,
  type NaKoleTyden,
} from "@/lib/na-kole/model";

/**
 * Rozpracovaná otevírací doba pro administraci.
 * Stejný tvar dne půjde použít u sezon a výjimek.
 * Vyhodnocení na datum zůstává v datovém modelu.
 */

export type StavDneFormulare = "otevreno" | "od" | "zavreno" | "nezjisteno";

export type IntervalFormulare = {
  od: string;
  do: string;
};

export type DenFormulare = {
  stav: StavDneFormulare;
  od: string;
  intervaly: IntervalFormulare[];
};

export type TydenFormulare = Record<NaKoleDen, DenFormulare>;

export const NA_KOLE_DNU_VSEDNI: readonly NaKoleDen[] = [
  "pondeli",
  "utery",
  "streda",
  "ctvrtek",
  "patek",
];

export const NA_KOLE_DNU_VIKEND: readonly NaKoleDen[] = ["sobota", "nedele"];

export const NAZVY_DNU: Record<NaKoleDen, { kratce: string; sesta: string }> = {
  pondeli: { kratce: "Po", sesta: "pondělí" },
  utery: { kratce: "Út", sesta: "úterý" },
  streda: { kratce: "St", sesta: "středy" },
  ctvrtek: { kratce: "Čt", sesta: "čtvrtka" },
  patek: { kratce: "Pá", sesta: "pátku" },
  sobota: { kratce: "So", sesta: "soboty" },
  nedele: { kratce: "Ne", sesta: "neděle" },
};

const VZOR_CASU = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VZOR_CASU_S_SEKUNDAMI = /^([01]\d|2[0-3]):([0-5]\d):[0-5]\d$/;
const VZOR_CASU_S_ODDELOVACEM = /^([01]?\d|2[0-3])[.:]([0-5]\d)$/;

export function prazdnyDen(stav: StavDneFormulare = "nezjisteno"): DenFormulare {
  return {
    stav,
    od: "",
    intervaly: stav === "otevreno" ? [{ od: "", do: "" }] : [],
  };
}

export function tydenFormulareNezjisteno(): TydenFormulare {
  return Object.fromEntries(NA_KOLE_DNY.map((den) => [den, prazdnyDen()])) as TydenFormulare;
}

export function denFormulareZeStavu(stav: NaKoleStavDne): DenFormulare {
  if (stav.stav === "otevreno") {
    return {
      stav: "otevreno",
      od: "",
      intervaly: stav.intervaly.map((interval) => ({ od: interval.od, do: interval.do })),
    };
  }
  if (stav.stav === "od") return { stav: "od", od: stav.od, intervaly: [] };
  return { stav: stav.stav, od: "", intervaly: [] };
}

export function tydenFormulareZTydne(tyden: NaKoleTyden): TydenFormulare {
  return Object.fromEntries(
    NA_KOLE_DNY.map((den) => [den, denFormulareZeStavu(tyden[den])]),
  ) as TydenFormulare;
}

export function kopirovatDen(den: DenFormulare): DenFormulare {
  return {
    stav: den.stav,
    od: den.od,
    intervaly: den.intervaly.map((interval) => ({ ...interval })),
  };
}

export function zmenitDen(
  tyden: TydenFormulare,
  den: NaKoleDen,
  hodnota: DenFormulare,
): TydenFormulare {
  return { ...tyden, [den]: kopirovatDen(hodnota) };
}

export function aplikovatNaDny(
  tyden: TydenFormulare,
  dny: readonly NaKoleDen[],
  vzor: DenFormulare,
): TydenFormulare {
  const dalsi = { ...tyden };
  for (const den of dny) dalsi[den] = kopirovatDen(vzor);
  return dalsi;
}

export function zmenitStav(den: DenFormulare, stav: StavDneFormulare): DenFormulare {
  if (stav === "otevreno" && den.intervaly.length === 0) {
    return { ...den, stav, intervaly: [{ od: "", do: "" }] };
  }
  return { ...den, stav };
}

export function zmenitOd(den: DenFormulare, od: string): DenFormulare {
  return { ...den, od };
}

export function zmenitInterval(
  den: DenFormulare,
  index: number,
  pole: "od" | "do",
  hodnota: string,
): DenFormulare {
  return {
    ...den,
    intervaly: den.intervaly.map((interval, poradi) =>
      poradi === index ? { ...interval, [pole]: hodnota } : interval,
    ),
  };
}

export function pridatInterval(den: DenFormulare): DenFormulare | { hlaska: string } {
  if (den.intervaly.length >= NA_KOLE_MEZE.intervalu) {
    return {
      hlaska: `Intervalů je moc. Odeberte některý. Den jich může mít nejvýš ${NA_KOLE_MEZE.intervalu}.`,
    };
  }
  return { ...den, stav: "otevreno", intervaly: [...den.intervaly, { od: "", do: "" }] };
}

export function odebratInterval(den: DenFormulare, index: number): DenFormulare {
  if (den.intervaly.length <= 1) return den;
  return { ...den, intervaly: den.intervaly.filter((_, poradi) => poradi !== index) };
}

/**
 * Po opuštění pole ukáže HH:MM. Neplatný rozepsaný text nechá být.
 * Stejný převod používá uložení a půjde použít u sezon a výjimek.
 */
export function zapisCasu(hodnota: string): string {
  return kanonickyCas(hodnota) ?? hodnota;
}

/**
 * Společný převod data pro sezony, výjimky, platnost běžného týdne i kontroly.
 * Dvojciferný rok znamená 2000–2099. Chybějící rok se nedoplňuje.
 * Neexistující den zůstane beze změny. Model dál dostane jen RRRR-MM-DD.
 */
export function zapisData(hodnota: string): string {
  return kanonickeDatum(hodnota)?.text ?? hodnota;
}

export function isoDatum(hodnota: string): string | null {
  return kanonickeDatum(hodnota)?.iso ?? null;
}

/** Jen nápověda pro redaktora. Platnost času rozhoduje datový model. */
export function pokracujeDoDalsihoDne(od: string, konec: string): boolean {
  const casOd = kanonickyCas(od);
  const casDo = kanonickyCas(konec);
  if (!casOd || !casDo) return false;
  return casDo < casOd;
}

export function pripravitDen(
  den: DenFormulare,
  umisteni: NaKoleDen | "zadani",
  uvodVlastni?: string,
): { ok: true; stav: NaKoleStavDne } | { ok: false; hlaska: string } {
  const uvod =
    uvodVlastni ?? (umisteni === "zadani" ? "V zadání nahoře" : `U ${NAZVY_DNU[umisteni].sesta}`);
  if (den.stav === "zavreno") return { ok: true, stav: { stav: "zavreno" } };
  if (den.stav === "nezjisteno") return { ok: true, stav: { stav: "nezjisteno" } };
  if (den.stav === "od") {
    if (den.od.trim() === "") {
      return {
        ok: false,
        hlaska: `${uvod} doplňte čas, od kdy je otevřeno. Konec zatím neznáte, proto stačí začátek. Například 11:00.`,
      };
    }
    const cas = kanonickyCas(den.od);
    if (!cas) return { ok: false, hlaska: `${uvod} zadejte čas ve tvaru 14:00.` };
    return overitModelem({ stav: "od", od: cas }, umisteni, uvod);
  }

  if (den.intervaly.length === 0) {
    return {
      ok: false,
      hlaska: `${uvod} doplňte začátek a konec, například 14:00 a 20:00.`,
    };
  }
  if (den.intervaly.length > NA_KOLE_MEZE.intervalu) {
    return {
      ok: false,
      hlaska: `${uvod} je intervalů moc. Odeberte některý, nejvýš jich může být ${NA_KOLE_MEZE.intervalu}.`,
    };
  }

  const intervaly: { od: string; do: string }[] = [];
  for (const interval of den.intervaly) {
    if (interval.od.trim() === "" || interval.do.trim() === "") {
      return {
        ok: false,
        hlaska: `${uvod} doplňte začátek a konec, například 14:00 a 20:00.`,
      };
    }
    const od = kanonickyCas(interval.od);
    const konec = kanonickyCas(interval.do);
    if (!od || !konec) return { ok: false, hlaska: `${uvod} zadejte čas ve tvaru 14:00.` };
    if (od === konec) {
      return {
        ok: false,
        hlaska: `${uvod} zadejte různý začátek a konec. Stejný čas neznamená otevřeno celý den.`,
      };
    }
    intervaly.push({ od, do: konec });
  }
  return overitModelem({ stav: "otevreno", intervaly }, umisteni, uvod);
}

export function aplikovatPripravenyDen(
  tyden: TydenFormulare,
  dny: readonly NaKoleDen[],
  vzor: DenFormulare,
): { ok: true; tyden: TydenFormulare } | { ok: false; hlaska: string } {
  const pripraveno = pripravitDen(vzor, "zadani");
  if (!pripraveno.ok) return pripraveno;
  return { ok: true, tyden: aplikovatNaDny(tyden, dny, denFormulareZeStavu(pripraveno.stav)) };
}

export function sestavitTyden(
  tyden: TydenFormulare,
  uvodDne?: (den: NaKoleDen) => string,
): { ok: true; tyden: NaKoleTyden } | { ok: false; hlaska: string } {
  const hotovo = {} as NaKoleTyden;
  for (const den of NA_KOLE_DNY) {
    const pripraveno = pripravitDen(tyden[den], den, uvodDne?.(den));
    if (!pripraveno.ok) return pripraveno;
    hotovo[den] = pripraveno.stav;
  }
  return { ok: true, tyden: hotovo };
}

export function textData(hodnota: string): string {
  const iso = isoDatum(hodnota);
  if (!iso) return "bez data";
  const nalez = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!nalez) return "bez data";
  return `${Number(nalez[3])}. ${Number(nalez[2])}. ${nalez[1]}`;
}

/** Prázdný konec znamená jeden den, stejný jako začátek. */
export function textRozsahu(od: string, konec: string): string {
  if (od.trim() === "" && konec.trim() === "") return "bez data";
  if (konec.trim() === "" || od.trim() === konec.trim()) return textData(od);
  return `${textData(od)} – ${textData(konec)}`;
}

export function textDneProPrehled(den: DenFormulare): string {
  if (den.stav === "zavreno") return "zavřeno";
  if (den.stav === "nezjisteno") return "nezjištěno";
  if (den.stav === "od") return den.od.trim() === "" ? "od" : `od ${den.od.trim()}`;
  if (den.intervaly.length !== 1) return den.intervaly.length > 1 ? "více intervalů" : "od–do";
  const prvni = den.intervaly[0];
  if (!prvni || prvni.od.trim() === "" || prvni.do.trim() === "") return "od–do";
  return `${prvni.od.trim()}–${prvni.do.trim()}`;
}

export function textTydneProPrehled(tyden: TydenFormulare): string {
  const dny = NA_KOLE_DNY.map((den) => textDneProPrehled(tyden[den]));
  const prvni = dny[0] ?? "nezjištěno";
  if (dny.every((text) => text === prvni)) return `Po–Ne ${prvni}`;
  const vsedni = dny.slice(0, 5);
  const vikend = dny.slice(5);
  const prvniVsedni = vsedni[0] ?? "nezjištěno";
  const prvniVikend = vikend[0] ?? "nezjištěno";
  if (vsedni.every((text) => text === prvniVsedni) && vikend.every((text) => text === prvniVikend)) {
    return `Po–Pá ${prvniVsedni}, So–Ne ${prvniVikend}`;
  }
  return "různá doba";
}

type ObdobiHlaseni = {
  sezony: readonly { od: string; do: string }[];
  vyjimky: readonly { od: string; do: string }[];
};

export function prelozitHlaseniProvozu(
  cesta: string,
  zprava: string,
  obdobi?: ObdobiHlaseni,
): string {
  if (jePrekryvObdobi(cesta, zprava, "sezony")) {
    return "Sezony se překrývají. Upravte data tak, aby se nekryly. Oba krajní dny se počítají.";
  }
  if (jePrekryvObdobi(cesta, zprava, "vyjimky")) {
    return "Výjimky se překrývají. Upravte data tak, aby se nekryly. Oba krajní dny se počítají.";
  }
  if (zprava.includes("Konec rozsahu") && (cesta.includes(".sezony") || cesta.includes(".vyjimky"))) {
    return cesta.includes(".vyjimky")
      ? "Konec výjimky musí být stejný den jako začátek, nebo později."
      : "Konec sezony musí být stejný den jako začátek, nebo později.";
  }
  if (zprava.includes("Datum není platné") || zprava.includes("RRRR-MM-DD")) {
    if (cesta.includes(".vyjimky")) return "U výjimky zadejte platné datum.";
    if (cesta.includes(".sezony")) return "U sezony zadejte platné datum.";
  }
  if (cesta.includes(".sezony") && !cesta.includes(".tyden") && zprava.includes("nejvýš")) {
    return `Sezon je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.sezon}.`;
  }
  if (cesta.includes(".vyjimky") && !cesta.includes(".udaj") && zprava.includes("nejvýš")) {
    return `Výjimek je moc. Odeberte některou. Místo jich může mít nejvýš ${NA_KOLE_MEZE.vyjimek}.`;
  }
  return textHlaseni(zprava, uvodZCesty(cesta, obdobi));
}

function denZCesty(cesta: string): NaKoleDen | null {
  for (const den of NA_KOLE_DNY) {
    if (cesta.includes(`.${den}`)) return den;
  }
  return null;
}

function jePrekryvObdobi(cesta: string, zprava: string, klic: "sezony" | "vyjimky"): boolean {
  if (!zprava.includes("překrývají")) return false;
  if (!cesta.includes(`.${klic}`)) return false;
  if (klic === "sezony" && cesta.includes(".tyden")) return false;
  return !(klic === "vyjimky" && cesta.includes(".udaj"));
}

function uvodZCesty(cesta: string, obdobi?: ObdobiHlaseni): string {
  const den = denZCesty(cesta);
  const sezonIndex = /sezony\[(\d+)\]/.exec(cesta);
  if (sezonIndex) {
    const sezona = obdobi?.sezony[Number(sezonIndex[1])];
    const rozsah = sezona ? textRozsahu(sezona.od, sezona.do) : "";
    const kde = rozsah && rozsah !== "bez data" ? `V sezoně ${rozsah}` : "V sezoně";
    return den ? `${kde} u ${NAZVY_DNU[den].sesta}` : kde;
  }
  const vyjimkaIndex = /vyjimky\[(\d+)\]/.exec(cesta);
  if (vyjimkaIndex) {
    const vyjimka = obdobi?.vyjimky[Number(vyjimkaIndex[1])];
    const rozsah = vyjimka ? textRozsahu(vyjimka.od, vyjimka.do) : "";
    return rozsah && rozsah !== "bez data" ? `U výjimky ${rozsah}` : "U výjimky";
  }
  return den ? `U ${NAZVY_DNU[den].sesta}` : "V provozu";
}

function textHlaseni(zprava: string, uvod: string): string {
  if (zprava.includes("přes půlnoc")) {
    return `${uvod} pokračuje provoz po půlnoci a kryje se s dalším dnem. Posuňte začátek dalšího dne, nebo u něj zvolte Zavřeno či Nezjištěno.`;
  }
  if (zprava.includes("překrývají")) {
    return `${uvod} se intervaly překrývají. Upravte je tak, aby se nekryly.`;
  }
  if (zprava.includes("stejný čas")) {
    return `${uvod} zadejte různý začátek a konec. Stejný čas neznamená otevřeno celý den.`;
  }
  if (zprava.includes("HH:MM")) {
    return `${uvod} zadejte čas ve tvaru 14:00.`;
  }
  if (zprava.includes("aspoň jeden")) {
    return `${uvod} doplňte začátek a konec, například 14:00 a 20:00.`;
  }
  if (zprava.includes("nejvýš")) {
    return `${uvod} je intervalů moc. Odeberte některý, nejvýš jich může být ${NA_KOLE_MEZE.intervalu}.`;
  }
  if (zprava.toLowerCase().includes("null")) {
    return `${uvod} zkontrolujte časy a uložte znovu.`;
  }
  return zprava;
}

function kanonickeDatum(hodnota: string): { iso: string; text: string } | null {
  const text = hodnota.trim();
  const ulozeny = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (ulozeny) return skutecneDatum(Number(ulozeny[3]), Number(ulozeny[2]), Number(ulozeny[1]));

  const sTeckami = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(text);
  if (sTeckami) {
    const rok = sTeckami[3].length === 2 ? 2000 + Number(sTeckami[3]) : Number(sTeckami[3]);
    return skutecneDatum(Number(sTeckami[1]), Number(sTeckami[2]), rok);
  }

  if (/^\d{8}$/.test(text)) {
    return skutecneDatum(Number(text.slice(0, 2)), Number(text.slice(2, 4)), Number(text.slice(4)));
  }
  if (/^\d{6}$/.test(text)) {
    return skutecneDatum(Number(text.slice(0, 2)), Number(text.slice(2, 4)), 2000 + Number(text.slice(4)));
  }
  return null;
}

function skutecneDatum(
  den: number,
  mesic: number,
  rok: number,
): { iso: string; text: string } | null {
  if (rok < 2000 || rok > 2100 || mesic < 1 || mesic > 12 || den < 1 || den > 31) return null;
  const kontrola = new Date(Date.UTC(rok, mesic - 1, den));
  if (
    kontrola.getUTCFullYear() !== rok ||
    kontrola.getUTCMonth() !== mesic - 1 ||
    kontrola.getUTCDate() !== den
  ) {
    return null;
  }
  const denText = String(den).padStart(2, "0");
  const mesicText = String(mesic).padStart(2, "0");
  return {
    iso: `${rok}-${mesicText}-${denText}`,
    text: `${denText}.${mesicText}.${rok}`,
  };
}

function kanonickyCas(hodnota: string): string | null {
  const text = hodnota.trim();
  const sSekundami = VZOR_CASU_S_SEKUNDAMI.exec(text);
  if (sSekundami) return `${sSekundami[1]}:${sSekundami[2]}`;
  if (VZOR_CASU.test(text)) return text;

  const sOddelovacem = VZOR_CASU_S_ODDELOVACEM.exec(text);
  if (sOddelovacem) return `${sOddelovacem[1].padStart(2, "0")}:${sOddelovacem[2]}`;

  if (/^\d{3,4}$/.test(text)) {
    const cislice = text.padStart(4, "0");
    const hodiny = Number(cislice.slice(0, 2));
    const minuty = Number(cislice.slice(2));
    if (hodiny <= 23 && minuty <= 59) return `${cislice.slice(0, 2)}:${cislice.slice(2)}`;
  }
  return null;
}

function overitModelem(
  stav: NaKoleStavDne,
  umisteni: NaKoleDen | "zadani",
  uvod: string,
): { ok: true; stav: NaKoleStavDne } | { ok: false; hlaska: string } {
  const den = umisteni === "zadani" ? "pondeli" : umisteni;
  const tyden = Object.fromEntries(
    NA_KOLE_DNY.map((klic) => [klic, { stav: "nezjisteno" }]),
  ) as NaKoleTyden;
  tyden[den] = stav;
  const vysledek = validovatNaKoleDokument({
    verze: NA_KOLE_VERZE_DOKUMENTU,
    mista: [mistoProOvereni(tyden)],
  });
  if (vysledek.ok) {
    const ulozeny = vysledek.dokument.mista[0]?.bezny.tyden[den];
    return ulozeny ? { ok: true, stav: ulozeny } : { ok: false, hlaska: `${uvod} zkontrolujte časy a uložte znovu.` };
  }
  const zprava = vysledek.chyby[0]?.zprava ?? "Údaje nejsou platné.";
  return { ok: false, hlaska: textHlaseni(zprava, uvod) };
}

function mistoProOvereni(tyden: NaKoleTyden): NaKoleMisto {
  return {
    id: "overeni-dne",
    nazev: "Ověření dne",
    interniLokalita: null,
    mistopis: null,
    odkazMapy: null,
    verejne: true,
    vyber: { zarazeno: false },
    kategorieNarocnosti: 2,
    zdroje: [],
    poznamka: null,
    kontrola: {
      posledniOvereni: null,
      nejblizsiKontrola: null,
      pravidelnost: "individualni",
    },
    bezny: { platnost: { typ: "neomezena" }, tyden },
    sezony: [],
    vyjimky: [],
  };
}
