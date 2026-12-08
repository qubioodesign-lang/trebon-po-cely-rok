/**
 * Údaje spolupráce pro formulář zastávky.
 * Do dokumentu místa, Učení ani veřejného pohledu nepatří.
 */

import { BRANA_SUBDOMENA_HOST } from "@/lib/brana/cesty";
import { isoDatum, zapisData } from "@/lib/na-kole/admin/provoz";
import { SPOLUPRACE_MEZE, type SpolupraceDokument, type SpolupraceZaznam } from "@/lib/na-kole/spoluprace/typy";

const VZOR_IDENTIFIKATORU = /^[0-9a-f]{64}$/;

const PRODUKCNI_HOSTY = new Set([
  "trebonpocelyrok.cz",
  "www.trebonpocelyrok.cz",
  "brana.trebonpocelyrok.cz",
]);

export const SPOLUPRACE_CESTA_PROVOZOVATELE = "/na-kole/pro-provozovatele";

export const SPOLUPRACE_TEXT_VYZVY = `Dobrý den, prosím o aktuální informaci
k otevírací době. Vzkaz mi můžete poslat
prostřednictvím tohoto odkazu:

{odkaz}

Děkuji.`;

export const HLASKA_KONTAKT_NEULOZEN =
  "Místo je uložené. Kontakt se nepodařilo uložit. Rozpracované údaje zůstávají.";

export type KontaktHodnoty = {
  telefon: string | null;
  poznamka: string | null;
  overeniKontaktu: string | null;
};

export const PRAZDNE_KONTAKTY: KontaktHodnoty = {
  telefon: null,
  poznamka: null,
  overeniKontaktu: null,
};

export type KontaktFormulare = {
  telefon: string;
  poznamka: string;
  overeniKontaktu: string;
};

export type SpolupraceVychozi = {
  nacteno: boolean;
  telefon: string;
  poznamka: string;
  overeniKontaktu: string;
  url: string | null;
  maPlatnyOdkaz: boolean;
};

export function prazdnaSpolupraceFormulare(): SpolupraceVychozi {
  return {
    nacteno: true,
    telefon: "",
    poznamka: "",
    overeniKontaktu: "",
    url: null,
    maPlatnyOdkaz: false,
  };
}

export function puvodZHlavicek(
  host: string | null,
  proto: string | null,
  produkcniBeh = false,
): string | null {
  if (!host) return null;
  const jmeno = host.split(",")[0]?.trim().toLowerCase() ?? "";
  const schema = (proto ?? "https").split(",")[0]?.trim().toLowerCase() || "https";
  if (!jmeno || jmeno.includes("/") || jmeno.includes(" ")) return null;
  const puvod = `${schema}://${jmeno}`;
  if (produkcniBeh) return schema === "https" && PRODUKCNI_HOSTY.has(jmeno) ? puvod : null;
  return jeTestovaciPuvod(puvod) ? puvod : null;
}

export function jeTestovaciPuvod(puvod: string): boolean {
  let url: URL;
  try {
    url = new URL(puvod);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (PRODUKCNI_HOSTY.has(host)) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && (host === "localhost" || host === "127.0.0.1");
}

/** Ověření smí pokračovat. Hostitel sám úložiště nevybírá. */
export function jePuvodOvereniOdkazu(puvod: string): boolean {
  if (jeTestovaciPuvod(puvod)) return true;
  let url: URL;
  try {
    url = new URL(puvod);
  } catch {
    return false;
  }
  return url.protocol === "https:" && PRODUKCNI_HOSTY.has(url.hostname.toLowerCase());
}

export function adresaProvozovatele(puvod: string, identifikator: string): string | null {
  if (!VZOR_IDENTIFIKATORU.test(identifikator)) return null;
  let url: URL;
  try {
    url = new URL(puvod);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol === "https:" && PRODUKCNI_HOSTY.has(host)) {
    return `https://${BRANA_SUBDOMENA_HOST}${SPOLUPRACE_CESTA_PROVOZOVATELE}/${identifikator}`;
  }
  if (!jeTestovaciPuvod(puvod)) return null;
  url.pathname = `${SPOLUPRACE_CESTA_PROVOZOVATELE}/${identifikator}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function textVyzvy(odkaz: string): string {
  return SPOLUPRACE_TEXT_VYZVY.replace("{odkaz}", odkaz);
}

export type TelefonProSpojeni =
  | { stav: "prazdny" }
  | { stav: "platny"; e164: string; whatsapp: string }
  | { stav: "neplatny" };

export function normalizovatTelefon(vstup: string): TelefonProSpojeni {
  const orezany = vstup.trim();
  if (orezany === "") return { stav: "prazdny" };
  if (!/^[+\d\s()./-]+$/.test(orezany)) return { stav: "neplatny" };
  const bezMezer = orezany.replace(/[\s()./-]/g, "");
  let cislice: string;
  if (bezMezer.startsWith("+")) {
    cislice = bezMezer.slice(1);
  } else if (bezMezer.startsWith("00")) {
    cislice = bezMezer.slice(2);
  } else if (/^\d+$/.test(bezMezer) && bezMezer.length === 9) {
    cislice = `420${bezMezer}`;
  } else if (/^\d+$/.test(bezMezer) && bezMezer.length === 10 && bezMezer.startsWith("0")) {
    cislice = `420${bezMezer.slice(1)}`;
  } else if (/^\d+$/.test(bezMezer) && bezMezer.length === 12 && bezMezer.startsWith("420")) {
    cislice = bezMezer;
  } else {
    return { stav: "neplatny" };
  }
  if (!/^\d{8,15}$/.test(cislice) || cislice.startsWith("0")) return { stav: "neplatny" };
  return { stav: "platny", e164: `+${cislice}`, whatsapp: cislice };
}

export function odkazNaTelefon(e164: string): string {
  return `tel:${e164}`;
}

export function odkazNaSms(e164: string, text: string): string {
  return `sms:${e164}?&body=${encodeURIComponent(text)}`;
}

export function odkazNaWhatsapp(whatsapp: string, text: string): string {
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`;
}

export function pripravitKontakt(
  vstup: KontaktFormulare,
): { ok: true; hodnoty: KontaktHodnoty } | { ok: false; hlaska: string } {
  const telefon = normalizovatTelefon(vstup.telefon);
  if (telefon.stav === "neplatny") {
    return {
      ok: false,
      hlaska: "Zadejte platné telefonní číslo nebo ponechte pole prázdné.",
    };
  }
  const poznamka = vstup.poznamka.trim();
  if (poznamka.length > SPOLUPRACE_MEZE.poznamka) {
    return {
      ok: false,
      hlaska: "Interní poznámka ke spolupráci je příliš dlouhá. Zkraťte ji a uložte znovu.",
    };
  }
  const datum = vstup.overeniKontaktu.trim();
  let overeniKontaktu: string | null = null;
  if (datum !== "") {
    const iso = isoDatum(datum);
    const rok = iso ? Number(iso.slice(0, 4)) : NaN;
    if (!iso || rok < 2000 || rok > 2100) {
      return {
        ok: false,
        hlaska: "U posledního ověření kontaktu zadejte platné datum, nebo pole vymažte.",
      };
    }
    overeniKontaktu = iso;
  }
  return {
    ok: true,
    hodnoty: {
      telefon: telefon.stav === "platny" ? telefon.e164 : null,
      poznamka: poznamka === "" ? null : poznamka,
      overeniKontaktu,
    },
  };
}

export function kontaktySeRovnaji(prvni: KontaktHodnoty, druhy: KontaktHodnoty): boolean {
  return (
    prvni.telefon === druhy.telefon &&
    prvni.poznamka === druhy.poznamka &&
    prvni.overeniKontaktu === druhy.overeniKontaktu
  );
}

export function jePrazdnyKontakt(kontakt: KontaktHodnoty): boolean {
  return kontaktySeRovnaji(kontakt, PRAZDNE_KONTAKTY);
}

export function rozhodnoutZapisKontaktu(vstup: {
  pripraveny: KontaktHodnoty;
  snapshot: KontaktHodnoty | null;
  ulozeny: KontaktHodnoty | null;
  cteni: "podarilo" | "selhalo";
}): "zapsat" | "preskocit" {
  if (vstup.cteni === "podarilo") {
    return kontaktySeRovnaji(vstup.pripraveny, vstup.ulozeny ?? PRAZDNE_KONTAKTY) ? "preskocit" : "zapsat";
  }
  if (vstup.snapshot && kontaktySeRovnaji(vstup.pripraveny, vstup.snapshot)) return "preskocit";
  if (!vstup.snapshot && jePrazdnyKontakt(vstup.pripraveny)) return "preskocit";
  return "zapsat";
}

export function platnyIdentifikatorZaznamu(zaznam: SpolupraceZaznam | null): string | null {
  if (!zaznam) return null;
  const platne = zaznam.odkazy.filter(
    (odkaz) => odkaz.stav === "platny" && odkaz.generace === zaznam.generace && VZOR_IDENTIFIKATORU.test(odkaz.identifikator),
  );
  if (platne.length !== 1) return null;
  return platne[0]?.identifikator ?? null;
}

export function kontaktZeZaznamu(zaznam: SpolupraceZaznam | null): KontaktHodnoty {
  if (!zaznam) return PRAZDNE_KONTAKTY;
  return {
    telefon: zaznam.telefon,
    poznamka: zaznam.poznamka,
    overeniKontaktu: zaznam.overeniKontaktu,
  };
}

export function namapovatSpolupraci(
  cteni: { stav: string; dokument?: SpolupraceDokument },
  mistoId: string,
  puvod: string | null,
): SpolupraceVychozi {
  if (cteni.stav === "nedostupne" || cteni.stav === "neplatny" || cteni.stav === "odmitnuto") {
    return { ...prazdnaSpolupraceFormulare(), nacteno: false };
  }
  const zaznam =
    cteni.stav === "platny"
      ? (cteni.dokument?.zaznamy.find((polozka) => polozka.mistoId === mistoId) ?? null)
      : null;
  const hodnoty = kontaktZeZaznamu(zaznam);
  const identifikator = platnyIdentifikatorZaznamu(zaznam);
  const url = identifikator && puvod ? adresaProvozovatele(puvod, identifikator) : null;
  return {
    nacteno: true,
    telefon: hodnoty.telefon ?? "",
    poznamka: hodnoty.poznamka ?? "",
    overeniKontaktu: hodnoty.overeniKontaktu ? zapisData(hodnoty.overeniKontaktu) : "",
    url,
    maPlatnyOdkaz: identifikator !== null,
  };
}
