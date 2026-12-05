import { stejnaSpoluprace } from "@/lib/na-kole/spoluprace/prikazy";
import { SPOLUPRACE_MEZE, type SpolupraceDokument, type SpolupraceOdkaz, type SpolupraceZaznam } from "@/lib/na-kole/spoluprace/typy";
import { validovatSpolupraci } from "@/lib/na-kole/spoluprace/validace";

/**
 * Bezpečné sloučení starší zálohy s živým dokumentem spolupráce.
 * Platný odkaz ze zálohy se nikdy nepřidá. Zneplatnění má přednost.
 * Kontakt se přenese jen při stejné generaci existující zastávky
 * a jen když je zápis v záloze prokazatelně novější.
 */

export type PrehledObnovySpoluprace = {
  obnoveneKontakty: number;
  zachovaneKontakty: number;
  jinaGenerace: number;
  nezalozeneZaznamy: number;
  nezapnuteOdkazy: number;
  vety: readonly string[];
};

export type SlouceniObnovySpoluprace = {
  dokument: SpolupraceDokument;
  prehled: PrehledObnovySpoluprace;
  bezeZmeny: boolean;
};

function kopie<T>(hodnota: T): T {
  return JSON.parse(JSON.stringify(hodnota)) as T;
}

function textPoctu(pocet: number): string {
  const tvar = pocet === 1 ? "zastávky" : "zastávek";
  return `${pocet} ${tvar}`;
}

function jeNovejsi(zaloha: string | undefined, zivy: string | undefined): boolean {
  if (!zaloha || !zivy) return false;
  const novejsi = Date.parse(zaloha);
  const stavajici = Date.parse(zivy);
  return !Number.isNaN(novejsi) && !Number.isNaN(stavajici) && novejsi > stavajici;
}

function vetyPrehledu(prehled: Omit<PrehledObnovySpoluprace, "vety">): string[] {
  return [
    prehled.obnoveneKontakty === 0
      ? "Kontakty se ze zálohy neobnoví."
      : `Kontakty se obnoví u ${textPoctu(prehled.obnoveneKontakty)}.`,
    `Kontakty zůstanou u ${textPoctu(prehled.zachovaneKontakty)}. Novější, úmyslně prázdné a neporovnatelné údaje se nepřepíšou.`,
    "Ze zálohy se nezapne žádný odkaz. Zneplatnění má přednost.",
    ...(prehled.jinaGenerace > 0
      ? [`U ${textPoctu(prehled.jinaGenerace)} se kontakty nepřenesou, protože jde o jinou generaci.`]
      : []),
    ...(prehled.nezalozeneZaznamy > 0
      ? [
          `${textPoctu(prehled.nezalozeneZaznamy)} ze zálohy se nezaloží, protože k nim není živá generace.`,
        ]
      : []),
  ];
}

function sloucitOdkazy(
  zive: readonly SpolupraceOdkaz[],
  zeZalohy: readonly SpolupraceOdkaz[],
  obsazene: ReadonlySet<string>,
): { odkazy: SpolupraceOdkaz[]; nezapnute: number } {
  const mapa = new Map<string, SpolupraceOdkaz>();
  for (const odkaz of zive) mapa.set(odkaz.identifikator, { ...odkaz });
  let nezapnute = 0;
  const poradi = zive.map((odkaz) => odkaz.identifikator);
  const doplnene: string[] = [];

  for (const odkaz of zeZalohy) {
    const stavajici = mapa.get(odkaz.identifikator);
    if (!stavajici) {
      if (
        odkaz.stav === "neplatny" &&
        !obsazene.has(odkaz.identifikator) &&
        mapa.size < SPOLUPRACE_MEZE.odkazu
      ) {
        mapa.set(odkaz.identifikator, { ...odkaz });
        doplnene.push(odkaz.identifikator);
      } else {
        nezapnute += 1;
      }
      continue;
    }
    if (odkaz.stav === "neplatny" && stavajici.stav === "platny") {
      mapa.set(odkaz.identifikator, {
        ...stavajici,
        stav: "neplatny",
        zruseno: odkaz.zruseno ?? stavajici.zruseno,
      });
      continue;
    }
    if (stavajici.stav === "neplatny" && stavajici.zruseno === null && odkaz.zruseno) {
      mapa.set(odkaz.identifikator, { ...stavajici, zruseno: odkaz.zruseno });
    }
  }

  return {
    odkazy: [...poradi, ...doplnene].map((identifikator) => mapa.get(identifikator)!),
    nezapnute,
  };
}

function kontaktZeZiveho(zaznam: SpolupraceZaznam): Pick<
  SpolupraceZaznam,
  "telefon" | "poznamka" | "overeniKontaktu" | "kontaktyUlozeny"
> {
  return {
    telefon: zaznam.telefon,
    poznamka: zaznam.poznamka,
    overeniKontaktu: zaznam.overeniKontaktu,
    ...(zaznam.kontaktyUlozeny ? { kontaktyUlozeny: zaznam.kontaktyUlozeny } : {}),
  };
}

/**
 * Živý dokument je základ. Záznam, který v něm není, se nezakládá.
 * Výsledek je znovu ověřený dokument. Při neplatném sloučení se vrací živý stav beze změny.
 */
export function sloucitSpolupraciProObnovu(
  zivy: SpolupraceDokument,
  zaloha: SpolupraceDokument,
  mistoExistuje: (mistoId: string) => boolean,
): SlouceniObnovySpoluprace {
  const zalohaPodleMista = new Map(zaloha.zaznamy.map((zaznam) => [zaznam.mistoId, zaznam]));
  const ziveMista = new Set(zivy.zaznamy.map((zaznam) => zaznam.mistoId));
  let obnoveneKontakty = 0;
  let zachovaneKontakty = 0;
  let jinaGenerace = 0;
  let nezapnuteOdkazy = 0;
  const obsazene = new Set(zivy.zaznamy.flatMap((zaznam) => zaznam.odkazy.map((odkaz) => odkaz.identifikator)));

  const zaznamy = zivy.zaznamy.map((zaznam) => {
    const starsi = zalohaPodleMista.get(zaznam.mistoId);
    const odkazy = sloucitOdkazy(zaznam.odkazy, starsi?.odkazy ?? [], obsazene);
    for (const odkaz of odkazy.odkazy) obsazene.add(odkaz.identifikator);
    nezapnuteOdkazy += odkazy.nezapnute;
    if (!starsi) {
      zachovaneKontakty += 1;
      return { ...zaznam, odkazy: odkazy.odkazy };
    }
    const stejnaGenerace = zaznam.generace === starsi.generace;
    if (!stejnaGenerace) jinaGenerace += 1;
    const lzeKontakt =
      stejnaGenerace &&
      mistoExistuje(zaznam.mistoId) &&
      jeNovejsi(starsi.kontaktyUlozeny, zaznam.kontaktyUlozeny);
    if (!lzeKontakt) {
      zachovaneKontakty += 1;
      return { ...zaznam, ...kontaktZeZiveho(zaznam), odkazy: odkazy.odkazy };
    }
    obnoveneKontakty += 1;
    return {
      ...zaznam,
      telefon: starsi.telefon,
      poznamka: starsi.poznamka,
      overeniKontaktu: starsi.overeniKontaktu,
      ...(starsi.kontaktyUlozeny ? { kontaktyUlozeny: starsi.kontaktyUlozeny } : {}),
      odkazy: odkazy.odkazy,
    };
  });

  let nezalozeneZaznamy = 0;
  for (const zaznam of zaloha.zaznamy) {
    if (ziveMista.has(zaznam.mistoId)) continue;
    nezalozeneZaznamy += 1;
    nezapnuteOdkazy += zaznam.odkazy.filter((odkaz) => odkaz.stav === "platny").length;
  }

  const prehledBezVet = {
    obnoveneKontakty,
    zachovaneKontakty,
    jinaGenerace,
    nezalozeneZaznamy,
    nezapnuteOdkazy,
  };
  const navrzeny = validovatSpolupraci({ verze: zivy.verze, zaznamy });
  if (!navrzeny.ok) {
    const prazdny = {
      obnoveneKontakty: 0,
      zachovaneKontakty: zivy.zaznamy.length,
      jinaGenerace: 0,
      nezalozeneZaznamy: 0,
      nezapnuteOdkazy: 0,
    };
    return {
      dokument: kopie(zivy),
      prehled: { ...prazdny, vety: vetyPrehledu(prazdny) },
      bezeZmeny: true,
    };
  }
  const prehled = { ...prehledBezVet, vety: vetyPrehledu(prehledBezVet) };
  return { dokument: navrzeny.dokument, prehled, bezeZmeny: stejnaSpoluprace(navrzeny.dokument, zivy) };
}
