"use server";

import { revalidatePath } from "next/cache";
import {
  jeAdminPrihlasen,
  overitHeslo,
  vytvoritSessionToken,
  nastavitSessionCookie,
  smazatSessionCookie,
} from "@/lib/autentizace";
import { BlobNotFoundError } from "@/lib/blob-sit";
import {
  vytvoritPolozku,
  vytvoritProlnuti,
  aktualizovatPopis,
  aktualizovatPolozku,
  prepnoutAktivni,
  smazatPolozku,
  ziskatPolozku,
  ziskatPolozkuCerstve,
  ziskatVsechnyPolozky,
  zmenitPoradi,
  presunoutPolozku,
  nahraditSouborPolozky,
  nahraditSnimekProlnuti,
  spustitRotaciProlnuti,
  ulozitAutorskyTextProlnuti,
} from "@/lib/polozky";
import { ulozitSoubor, smazatSoubor, overitSouborVerejne } from "@/lib/soubory";
import { smazatNepouzivaneSoubory } from "@/lib/bezpecne-mazani-souboru";
import { ziskatSouboryPolozky } from "@/lib/polozka-soubory";
import { jePlatnyPocetSnimkuProlnuti } from "@/lib/prolnuti-snimky";
import { odeslatPushNotifikaceVsem } from "@/lib/push-notifikace";
import {
  ziskatOidcZRequestu,
  zpravaChybejiciBlobAutentizace,
  lzeVytvoritZalohu,
} from "@/lib/admin-data";
import { overitMetadataVerejne, type UlozisteDat } from "@/lib/uloziste-dat";
import {
  maBlobAutentizaci,
  pouzivaBlobUloziste,
  ziskatDiagnozuBlob,
} from "@/lib/env-blob";
import type { DiagnozaBlob } from "@/types";
import type { ProlnutiCasovaniNastaveni } from "@/lib/prolnuti-casovani";
import type { SmerRucnihoPresunu } from "@/lib/rotace-prolnuti";
import { validovatProlnutiCasovani } from "@/lib/prolnuti-casovani";
import {
  overitProlnutiCasovaniVUlozisti,
  ulozitProlnutiCasovani,
} from "@/lib/prolnuti-nastaveni";
import {
  ulozitDesktopPozvankaFotografii,
  ziskatCestuDesktopPozvankaFotografie,
} from "@/lib/desktop-pozvanka-nastaveni";
import {
  vytvoritZalohu as vytvoritZalohuSoubor,
  seznamZaloh,
  obnovitZeZalohy,
  type ZalohaInfo,
} from "@/lib/zaloha";
import {
  logProlnuti,
  logProlnutiChyba,
  logProlnutiVarovani,
  zkratitUrlProLog,
} from "@/lib/prolnuti-log";
import { smazatVzkaz } from "@/lib/vzkaz-treboni";
import { ulozitTrebonFacebookNahled } from "@/lib/trebon-facebook-nahled";

type AkceVysledek =
  | { uspech: true; novaUrlSouboru?: string; diagProlnuti?: DiagProlnutiNahrani }
  | { chyba: string; diagnoza?: DiagnozaBlob; diagProlnuti?: DiagProlnutiNahrani };

/** Diagnostika nahrání prolnutí – zobrazení v adminu po uploadu */
export type DiagProlnutiNahrani = {
  maA: boolean;
  maB: boolean;
  maC: boolean;
  pocetUlozenychSouboru: number;
  pocetSouboruVMeta: number;
};

export type PushAkceVysledek =
  | { uspech: true; pocetOdeslano: number; pocetSelhalo: number }
  | { zadniOdberatele: true }
  | { chyba: string; diagnoza?: DiagnozaBlob };

export type ZalohaAkceVysledek =
  | { uspech: true; zaloha: ZalohaInfo }
  | { chyba: string; diagnoza?: DiagnozaBlob };

export type SeznamZalohVysledek =
  | { uspech: true; zalohy: ZalohaInfo[] }
  | { chyba: string; diagnoza?: DiagnozaBlob };

export type ObnovaZalohyVysledek =
  | {
      uspech: true;
      polozky: number;
      pushOdbery: number;
      soubory: number;
      vytvoreno: string;
    }
  | { chyba: string; diagnoza?: DiagnozaBlob };

async function overitAdmina(): Promise<
  | { chyba: string; diagnoza: DiagnozaBlob }
  | { oidcHeader: string | null; diagnoza: DiagnozaBlob }
> {
  const oidcHeader = await ziskatOidcZRequestu();
  const diagnoza = ziskatDiagnozuBlob(oidcHeader, {
    lzeZalohovat: lzeVytvoritZalohu(),
  });

  if (!(await jeAdminPrihlasen())) {
    return { chyba: "Neautorizováno – přihlaste se znovu", diagnoza };
  }

  if (pouzivaBlobUloziste() && !maBlobAutentizaci(oidcHeader)) {
    return { chyba: zpravaChybejiciBlobAutentizace(), diagnoza };
  }

  return { oidcHeader, diagnoza };
}

/** Počká na veřejnou viditelnost změny, pak invaliduje cache stránek */
async function potvrditAUvolnitWeb(
  overeni: (data: UlozisteDat) => boolean
): Promise<void> {
  await overitMetadataVerejne(overeni);
  revalidatePath("/admin");
  revalidatePath("/");
}

/** Smaže soubor; chybějící soubor neblokuje dokončení mazání položky */
async function smazatSouborBezpecne(
  cestaSouboru: string,
  oidcHeader: string | null
): Promise<void> {
  try {
    await smazatSoubor(cestaSouboru, oidcHeader);
  } catch (error) {
    if (error instanceof BlobNotFoundError) return;
    throw error;
  }
}

/** Dokončí náhradu, pokud metadata už ukazují na novou URL – bez mazání nového blobu */
async function dokoncitNahrazeniJeLiUlozeno(
  id: string,
  novaUrl: string,
  starySoubor: string,
  oidcHeader: string | null
): Promise<Extract<AkceVysledek, { uspech: true }> | null> {
  try {
    await potvrditAUvolnitWeb(
      (uloziste) =>
        uloziste.polozky.find((p) => p.id === id)?.soubor === novaUrl
    );
  } catch {
    return null;
  }

  if (starySoubor !== novaUrl) {
    await smazatSouborBezpecne(starySoubor, oidcHeader);
  }

  return { uspech: true, novaUrlSouboru: novaUrl };
}

/** Dokončí náhradu snímku prolnutí, pokud metadata už ukazují na novou URL */
async function dokoncitNahrazeniSnimkuProlnutiJeLiUlozeno(
  id: string,
  indexSnimku: number,
  novaUrl: string,
  starySoubor: string | null,
  oidcHeader: string | null
): Promise<Extract<AkceVysledek, { uspech: true }> | null> {
  try {
    await potvrditAUvolnitWeb(
      (uloziste) =>
        uloziste.polozky.find((p) => p.id === id)?.soubory?.[indexSnimku] ===
        novaUrl
    );
  } catch {
    return null;
  }

  if (starySoubor && starySoubor !== novaUrl) {
    await smazatSouborBezpecne(starySoubor, oidcHeader);
  }

  return { uspech: true, novaUrlSouboru: novaUrl };
}

export async function prihlasitAdmin(heslo: string) {
  if (!overitHeslo(heslo)) {
    return { chyba: "Neplatné heslo" as const };
  }

  const token = await vytvoritSessionToken();
  await nastavitSessionCookie(token);
  revalidatePath("/admin");
  return { uspech: true as const };
}

export async function odhlasitAdmin() {
  await smazatSessionCookie();
  revalidatePath("/admin");
}

export async function nahratPolozku(formData: FormData): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  let cestaSouboru: string | null = null;

  try {
    const soubor = formData.get("soubor") as File | null;
    const popis = (formData.get("popis") as string) ?? "";
    const datumPorizeni = (formData.get("datumPorizeni") as string) || null;

    if (!soubor || soubor.size === 0) {
      return {
        chyba: "Soubor je prázdný nebo se nepodařilo přenést z formuláře",
        diagnoza,
      };
    }

    const vysledek = await ulozitSoubor(soubor, oidcHeader);
    cestaSouboru = vysledek.cestaSouboru;
    await overitSouborVerejne(cestaSouboru);

    const novaPolozka = await vytvoritPolozku(
      {
        typ: vysledek.typ,
        soubor: vysledek.cestaSouboru,
        popis,
        datumPorizeni,
      },
      oidcHeader
    );

    await potvrditAUvolnitWeb((uloziste) =>
      uloziste.polozky.some((p) => p.id === novaPolozka.id)
    );

    return { uspech: true };
  } catch (error) {
    if (cestaSouboru) {
      const cesta = cestaSouboru;
      let lzeSmazat = false;
      try {
        const polozky = await ziskatVsechnyPolozky(oidcHeader);
        const odkazuje = polozky.some((polozka) =>
          ziskatSouboryPolozky(polozka).includes(cesta)
        );
        lzeSmazat = !odkazuje;
      } catch {
        lzeSmazat = false;
      }

      if (lzeSmazat) {
        try {
          await smazatSoubor(cesta, oidcHeader);
        } catch {
          // osiřelý soubor je lepší než smazat soubor, na který záznam ukazuje
        }
      }
    }

    const zprava =
      error instanceof Error ? error.message : "Chyba při nahrávání";
    return { chyba: zprava, diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }) };
  }
}

type NahratSouborVysledek =
  | { uspech: true; cestaSouboru: string; typ: "fotografie" | "video" }
  | { chyba: string; diagnoza?: DiagnozaBlob };

/** Nahraje jeden soubor do Blob – samostatný krok pro spolehlivé prolnutí */
export async function nahratSouborGalerie(
  formData: FormData
): Promise<NahratSouborVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  const operaceId = (formData.get("operaceId") as string | null)?.trim() || null;
  const snimek = (formData.get("snimek") as string | null)?.trim() || null;
  const jeProlnutiUpload = Boolean(operaceId && snimek);

  if (jeProlnutiUpload && snimek === "A") {
    logProlnuti("upload.zacatek", { operaceId, snimek });
  } else if (jeProlnutiUpload) {
    logProlnuti("upload.pokracovani", { operaceId, snimek });
  }

  try {
    const soubor = formData.get("soubor");
    if (!(soubor instanceof File) || soubor.size === 0) {
      const chyba = "Soubor je prázdný nebo se nepodařilo přenést z formuláře";
      if (jeProlnutiUpload) {
        logProlnutiChyba("upload.snimek.chyba", chyba, {
          operaceId,
          snimek,
          faze: "validace",
        });
      }
      return { chyba, diagnoza };
    }

    if (jeProlnutiUpload) {
      logProlnuti("upload.snimek.nahravani", {
        operaceId,
        snimek,
        velikostB: soubor.size,
        typ: soubor.type,
      });
    }

    const vysledek = await ulozitSoubor(soubor, oidcHeader);
    await overitSouborVerejne(vysledek.cestaSouboru);

    if (jeProlnutiUpload) {
      logProlnuti("upload.snimek.ok", {
        operaceId,
        snimek,
        soubor: zkratitUrlProLog(vysledek.cestaSouboru),
        typ: vysledek.typ,
      });
    }

    return {
      uspech: true,
      cestaSouboru: vysledek.cestaSouboru,
      typ: vysledek.typ,
    };
  } catch (error) {
    if (jeProlnutiUpload) {
      logProlnutiChyba("upload.snimek.chyba", error, {
        operaceId,
        snimek,
        faze: "blob",
      });
    }

    return {
      chyba: error instanceof Error ? error.message : "Chyba při nahrávání souboru",
      diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }),
    };
  }
}

/** Smaže dočasně nahrané snímky prolnutí při neúspěchu */
export async function smazatNahrateSouboryProlnuti(
  cesty: string[],
  volby?: { operaceId?: string; duvod: string }
): Promise<void> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    logProlnutiVarovani("rollback.klient.preskoceno", {
      operaceId: volby?.operaceId,
      duvod: "neautorizovano",
      pocetSouboru: cesty.length,
    });
    return;
  }

  logProlnuti("rollback.klient", {
    operaceId: volby?.operaceId,
    duvod: volby?.duvod ?? "neuvedeno",
    pocetSouboru: cesty.length,
    soubory: cesty.map(zkratitUrlProLog).join(", "),
  });

  const smazane = await smazatNepouzivaneSoubory(cesty, admin.oidcHeader);

  logProlnuti("rollback.klient.hotovo", {
    operaceId: volby?.operaceId,
    pocetSouboru: smazane.length,
    ponechano: cesty.length - smazane.length,
  });
}

/** Atomicky vytvoří prolnutí z již nahraných URL snímků */
export async function vytvoritProlnutiAdmin(data: {
  operaceId?: string;
  soubory: string[];
  popis: string;
  datumPorizeni: string | null;
}): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  const operaceId = data.operaceId?.trim() || null;
  const soubory = data.soubory.filter(
    (cesta) => typeof cesta === "string" && cesta.trim().length > 0
  );

  logProlnuti("metadata.zacatek", {
    operaceId,
    pocetSnimku: soubory.length,
    soubory: soubory.map(zkratitUrlProLog).join(", "),
  });

  if (!jePlatnyPocetSnimkuProlnuti(soubory.length)) {
    const chyba = "Pro prolnutí jsou potřeba 2 nebo 3 nahrané fotografie";
    logProlnutiChyba("metadata.chyba", chyba, {
      operaceId,
      faze: "validace",
      pocetSnimku: soubory.length,
    });
    return {
      chyba,
      diagnoza,
    };
  }

  let novaPolozka: Awaited<
    ReturnType<typeof vytvoritProlnuti>
  >["polozka"] | null = null;
  let faze = "overeni-souboru";

  try {
    for (const [index, cesta] of soubory.entries()) {
      await overitSouborVerejne(cesta);
      logProlnuti("metadata.soubor.overeno", {
        operaceId,
        snimek: index === 0 ? "A" : index === 1 ? "B" : "C",
        soubor: zkratitUrlProLog(cesta),
      });
    }

    faze = "zapis-metadat";
    const vytvoreni = await vytvoritProlnuti(
      {
        id: operaceId,
        soubory,
        popis: data.popis,
        datumPorizeni: data.datumPorizeni,
      },
      oidcHeader
    );
    novaPolozka = vytvoreni.polozka;

    logProlnuti("metadata.vytvoreno", {
      operaceId,
      polozkaId: novaPolozka.id,
      uzExistovalo: vytvoreni.uzExistovalo,
      pocetSouboruVMeta: novaPolozka.soubory?.length ?? 0,
    });

    faze = "overeni-etag";
    revalidatePath("/admin");
    revalidatePath("/");

    logProlnuti("metadata.potvrzeno", {
      operaceId,
      polozkaId: novaPolozka.id,
      pocetSnimku: soubory.length,
    });

    return {
      uspech: true,
      diagProlnuti: {
        maA: soubory.length >= 1,
        maB: soubory.length >= 2,
        maC: soubory.length >= 3,
        pocetUlozenychSouboru: soubory.length,
        pocetSouboruVMeta: novaPolozka.soubory?.length ?? 0,
      },
    };
  } catch (error) {
    const duvod =
      error instanceof Error ? error.message : "Chyba při vytváření prolnutí";

    logProlnutiChyba("metadata.chyba", error, {
      operaceId,
      faze,
      polozkaId: novaPolozka?.id,
    });

    const smazane = await smazatNepouzivaneSoubory(soubory, oidcHeader);
    logProlnuti("rollback.soubory.ok", {
      operaceId,
      pocetSouboru: smazane.length,
      ponechano: soubory.length - smazane.length,
      duvod,
    });

    return {
      chyba: duvod,
      diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }),
      diagProlnuti: {
        maA: soubory.length >= 1,
        maB: soubory.length >= 2,
        maC: soubory.length >= 3,
        pocetUlozenychSouboru: 0,
        pocetSouboruVMeta: 0,
      },
    };
  }
}

export async function prepnoutAktivniPolozky(
  id: string,
  aktivni: boolean
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    await prepnoutAktivni(id, aktivni, admin.oidcHeader);
    await potvrditAUvolnitWeb(
      (uloziste) =>
        uloziste.polozky.find((p) => p.id === id)?.aktivni === aktivni
    );
    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při změně viditelnosti",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function smazatPolozkuAdmin(id: string): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    const polozka = await ziskatPolozku(id, admin.oidcHeader);
    if (!polozka) {
      return { chyba: "Položka nebyla nalezena", diagnoza: admin.diagnoza };
    }

    await smazatPolozku(id, admin.oidcHeader);
    await smazatNepouzivaneSoubory(
      ziskatSouboryPolozky(polozka),
      admin.oidcHeader
    );

    await potvrditAUvolnitWeb(
      (uloziste) => !uloziste.polozky.some((p) => p.id === id)
    );

    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při mazání",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function nahraditFotografiiPolozky(
  id: string,
  formData: FormData
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  let novaCestaSouboru: string | null = null;
  let starySoubor: string | null = null;

  try {
    const polozka = await ziskatPolozku(id, oidcHeader);
    if (!polozka) {
      return { chyba: "Položka nebyla nalezena", diagnoza };
    }

    if (polozka.typ !== "fotografie") {
      return {
        chyba: "Nahradit lze pouze fotografii",
        diagnoza,
      };
    }

    if (!polozka.soubor) {
      return {
        chyba: "Položka nemá soubor k nahrazení",
        diagnoza,
      };
    }

    const soubor = formData.get("soubor") as File | null;
    if (!soubor || soubor.size === 0) {
      return {
        chyba: "Soubor je prázdný nebo se nepodařilo přenést z formuláře",
        diagnoza,
      };
    }

    starySoubor = polozka.soubor;
    const vysledek = await ulozitSoubor(soubor, oidcHeader);
    novaCestaSouboru = vysledek.cestaSouboru;

    if (vysledek.typ !== "fotografie") {
      await smazatSouborBezpecne(novaCestaSouboru, oidcHeader);
      return {
        chyba: "Nahradit lze pouze fotografii (JPEG, PNG, WebP, AVIF)",
        diagnoza,
      };
    }

    await nahraditSouborPolozky(
      id,
      vysledek.cestaSouboru,
      vysledek.typ,
      oidcHeader
    );

    const novaUrl = vysledek.cestaSouboru;
    const uspech = await dokoncitNahrazeniJeLiUlozeno(
      id,
      novaUrl,
      starySoubor,
      oidcHeader
    );
    if (uspech) {
      return uspech;
    }

    const overena = await ziskatPolozkuCerstve(id, oidcHeader, {
      bypassCache: true,
    });
    const skutecnaUrl = overena?.soubor ?? null;

    if (skutecnaUrl === starySoubor) {
      return {
        chyba:
          "Metadata se nepodařilo uložit. Nový soubor nebyl smazán – zkuste znovu.",
        diagnoza,
      };
    }

    return {
      chyba: skutecnaUrl
        ? `Metadata obsahují jinou URL (${skutecnaUrl}). Nový soubor nebyl smazán – ověřte stav v administraci.`
        : "Položka v metadatech chybí. Nový soubor nebyl smazán – ověřte stav v administraci.",
      diagnoza,
    };
  } catch (error) {
    if (novaCestaSouboru && starySoubor) {
      const uspechPoChybe = await dokoncitNahrazeniJeLiUlozeno(
        id,
        novaCestaSouboru,
        starySoubor,
        oidcHeader
      );
      if (uspechPoChybe) {
        return uspechPoChybe;
      }
    }

    const zprava =
      error instanceof Error ? error.message : "Chyba při nahrazování fotografie";
    return { chyba: zprava, diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }) };
  }
}

export async function zmenitPopisPolozky(
  id: string,
  popis: string
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    await aktualizovatPopis(id, popis, admin.oidcHeader);
    await potvrditAUvolnitWeb(
      (uloziste) =>
        uloziste.polozky.find((p) => p.id === id)?.popis === popis
    );
    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při ukládání popisu",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function ulozitAutorskyTextProlnutiAdmin(
  id: string,
  data: {
    autorskyText?: string;
    cistDalAktivni?: boolean;
  }
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    await ulozitAutorskyTextProlnuti(id, data, admin.oidcHeader);
    await potvrditAUvolnitWeb((uloziste) => {
      const polozka = uloziste.polozky.find((p) => p.id === id);
      if (!polozka || polozka.typ !== "prolnuti") return false;
      if (
        data.autorskyText !== undefined &&
        polozka.autorskyText !== data.autorskyText
      ) {
        return false;
      }
      if (
        data.cistDalAktivni !== undefined &&
        polozka.cistDalAktivni !== (data.cistDalAktivni === true)
      ) {
        return false;
      }
      return true;
    });
    return { uspech: true };
  } catch (error) {
    return {
      chyba:
        error instanceof Error
          ? error.message
          : "Chyba při ukládání autorského textu",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function ulozitUpravyPolozky(
  id: string,
  data: {
    popis: string;
    datumPorizeni: string | null;
    aktivni: boolean;
    autorskyText?: string;
    cistDalAktivni?: boolean;
  }
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    const polozka = await ziskatPolozku(id, admin.oidcHeader);
    if (!polozka) {
      return { chyba: "Položka nebyla nalezena", diagnoza: admin.diagnoza };
    }

    const ukladatAutorskyText =
      polozka.typ === "prolnuti" &&
      (data.autorskyText !== undefined || data.cistDalAktivni !== undefined);
    if (
      polozka.typ !== "prolnuti" &&
      (data.autorskyText !== undefined || data.cistDalAktivni !== undefined)
    ) {
      return {
        chyba: "Autorský text lze uložit jen u prolnutí",
        diagnoza: admin.diagnoza,
      };
    }

    await aktualizovatPolozku(
      id,
      {
        popis: data.popis,
        datumPorizeni: data.datumPorizeni,
        aktivni: data.aktivni,
        ...(ukladatAutorskyText
          ? {
              ...(data.autorskyText !== undefined
                ? { autorskyText: data.autorskyText }
                : {}),
              ...(data.cistDalAktivni !== undefined
                ? { cistDalAktivni: data.cistDalAktivni === true }
                : {}),
            }
          : {}),
      },
      admin.oidcHeader
    );

    await potvrditAUvolnitWeb((uloziste) => {
      const ulozena = uloziste.polozky.find((p) => p.id === id);
      if (!ulozena) return false;
      if (
        ulozena.popis !== data.popis ||
        ulozena.datumPorizeni !== data.datumPorizeni ||
        ulozena.aktivni !== data.aktivni
      ) {
        return false;
      }
      if (
        data.autorskyText !== undefined &&
        ulozena.autorskyText !== data.autorskyText
      ) {
        return false;
      }
      if (
        data.cistDalAktivni !== undefined &&
        ulozena.cistDalAktivni !== (data.cistDalAktivni === true)
      ) {
        return false;
      }
      return true;
    });

    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při ukládání úprav",
      diagnoza: admin.diagnoza,
    };
  }
}

type SnimekProlnuti = "A" | "B" | "C";

function indexSnimkuProlnuti(snimek: SnimekProlnuti): number {
  switch (snimek) {
    case "A":
      return 0;
    case "B":
      return 1;
    case "C":
      return 2;
  }
}

export async function nahraditSnimekProlnutiPolozky(
  id: string,
  snimek: SnimekProlnuti,
  formData: FormData
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  const indexSnimku = indexSnimkuProlnuti(snimek);
  let novaCestaSouboru: string | null = null;
  let starySoubor: string | null = null;

  try {
    const polozka = await ziskatPolozku(id, oidcHeader);
    if (!polozka) {
      return { chyba: "Položka nebyla nalezena", diagnoza };
    }

    if (polozka.typ !== "prolnuti" || !polozka.soubory) {
      return { chyba: "Nahradit lze pouze snímek prolnutí", diagnoza };
    }

    if (indexSnimku >= polozka.soubory.length) {
      if (
        snimek !== "C" ||
        polozka.soubory.length !== 2 ||
        indexSnimku !== 2
      ) {
        return {
          chyba: `Snímek ${snimek} v této položce neexistuje`,
          diagnoza,
        };
      }
    } else {
      starySoubor = polozka.soubory[indexSnimku];
    }

    const soubor = formData.get("soubor") as File | null;
    if (!soubor || soubor.size === 0) {
      return {
        chyba: "Soubor je prázdný nebo se nepodařilo přenést z formuláře",
        diagnoza,
      };
    }

    const vysledek = await ulozitSoubor(soubor, oidcHeader);
    novaCestaSouboru = vysledek.cestaSouboru;

    if (vysledek.typ !== "fotografie") {
      await smazatSouborBezpecne(novaCestaSouboru, oidcHeader);
      return {
        chyba: "Prolnutí podporuje pouze fotografie (JPEG, PNG, WebP, AVIF)",
        diagnoza,
      };
    }

    await nahraditSnimekProlnuti(
      id,
      indexSnimku,
      vysledek.cestaSouboru,
      oidcHeader
    );

    const uspech = await dokoncitNahrazeniSnimkuProlnutiJeLiUlozeno(
      id,
      indexSnimku,
      vysledek.cestaSouboru,
      starySoubor,
      oidcHeader
    );
    if (uspech) {
      return uspech;
    }

    const overena = await ziskatPolozkuCerstve(id, oidcHeader, {
      bypassCache: true,
    });
    const skutecnaUrl = overena?.soubory?.[indexSnimku] ?? null;

    if (skutecnaUrl === starySoubor) {
      return {
        chyba:
          "Metadata se nepodařilo uložit. Nový soubor nebyl smazán – zkuste znovu.",
        diagnoza,
      };
    }

    return {
      chyba: skutecnaUrl
        ? `Metadata obsahují jinou URL (${skutecnaUrl}). Nový soubor nebyl smazán – ověřte stav v administraci.`
        : "Položka v metadatech chybí. Nový soubor nebyl smazán – ověřte stav v administraci.",
      diagnoza,
    };
  } catch (error) {
    if (novaCestaSouboru && starySoubor) {
      const uspechPoChybe = await dokoncitNahrazeniSnimkuProlnutiJeLiUlozeno(
        id,
        indexSnimku,
        novaCestaSouboru,
        starySoubor,
        oidcHeader
      );
      if (uspechPoChybe) {
        return uspechPoChybe;
      }
    }

    const zprava =
      error instanceof Error
        ? error.message
        : "Chyba při nahrazování snímku prolnutí";
    return { chyba: zprava, diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }) };
  }
}

/** Jednorázově spustí rotaci viditelných prolnutí. Pořadí galerie nemění. */
export async function spustitRotaciProlnutiAdmin(): Promise<
  | { uspech: true; stav: "spusteno" | "uz-bezi" }
  | { chyba: string; diagnoza?: DiagnozaBlob }
> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    const stav = await spustitRotaciProlnuti(admin.oidcHeader);
    if (stav === "spusteno") {
      await potvrditAUvolnitWeb((uloziste) =>
        Boolean(uloziste.rotaceProlnutiOd)
      );
    }
    return { uspech: true, stav };
  } catch (error) {
    return {
      chyba:
        error instanceof Error
          ? error.message
          : "Chyba při spuštění rotace prolnutí",
      diagnoza: admin.diagnoza,
    };
  }
}

/** Šipka nebo připnutí jedné položky v aktuálním pořadí. */
export async function presunoutPolozkuAdmin(
  id: string,
  smer: SmerRucnihoPresunu
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    const ocekavaneIds = await presunoutPolozku(id, smer, admin.oidcHeader);
    await potvrditAUvolnitWeb((uloziste) =>
      ocekavaneIds.every(
        (polozkaId, index) =>
          uloziste.polozky.find((polozka) => polozka.id === polozkaId)?.poradi ===
          index
      )
    );
    return { uspech: true };
  } catch (error) {
    return {
      chyba:
        error instanceof Error ? error.message : "Chyba při změně pořadí",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function zmenitPoradiPolozek(
  poradiIds: string[]
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    await zmenitPoradi(poradiIds, admin.oidcHeader);
    await potvrditAUvolnitWeb((uloziste) =>
      poradiIds.every(
        (id, index) =>
          uloziste.polozky.find((p) => p.id === id)?.poradi === index
      )
    );
    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při změně pořadí",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function odeslatPushUpozorneni(
  polozkaId: string
): Promise<PushAkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  try {
    const polozky = await ziskatVsechnyPolozky(admin.oidcHeader);
    const nejnovejsiAktivni = polozky.find((p) => p.aktivni);

    if (!nejnovejsiAktivni) {
      return {
        chyba: "V galerii není žádná aktivní fotografie",
        diagnoza: admin.diagnoza,
      };
    }

    if (nejnovejsiAktivni.id !== polozkaId) {
      return {
        chyba: "Upozornění lze odeslat pouze u nejnovější aktivní fotografie",
        diagnoza: admin.diagnoza,
      };
    }

    const vysledek = await odeslatPushNotifikaceVsem(admin.oidcHeader);

    if ("chyba" in vysledek) {
      return { chyba: vysledek.chyba, diagnoza: admin.diagnoza };
    }

    return vysledek;
  } catch (error) {
    return {
      chyba:
        error instanceof Error ? error.message : "Chyba při odesílání upozornění",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function vytvoritZalohu(): Promise<ZalohaAkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  if (!pouzivaBlobUloziste()) {
    return {
      chyba: "Zálohování vyžaduje aktivní Blob úložiště nebo lokální soubory.",
      diagnoza: admin.diagnoza,
    };
  }

  try {
    const zaloha = await vytvoritZalohuSoubor(admin.oidcHeader);
    return { uspech: true, zaloha };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při vytváření zálohy",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function nacistSeznamZaloh(): Promise<SeznamZalohVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  if (!pouzivaBlobUloziste()) {
    return { uspech: true, zalohy: [] };
  }

  try {
    const zalohy = await seznamZaloh(admin.oidcHeader);
    return { uspech: true, zalohy };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při načtení seznamu záloh",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function obnovitZalohuAdmin(
  pathname: string
): Promise<ObnovaZalohyVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  if (!maBlobAutentizaci(admin.oidcHeader)) {
    return {
      chyba: zpravaChybejiciBlobAutentizace(),
      diagnoza: admin.diagnoza,
    };
  }

  try {
    const vysledek = await obnovitZeZalohy(pathname, admin.oidcHeader);
    revalidatePath("/admin");
    revalidatePath("/");
    return { uspech: true, ...vysledek };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při obnově ze zálohy",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function ulozitNastaveniProlnutiAdmin(
  nastaveni: ProlnutiCasovaniNastaveni
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) return { chyba: admin.chyba, diagnoza: admin.diagnoza };

  const validace = validovatProlnutiCasovani(nastaveni);
  if ("chyba" in validace) {
    return { chyba: validace.chyba, diagnoza: admin.diagnoza };
  }

  try {
    await ulozitProlnutiCasovani(validace.data, admin.oidcHeader);
    await potvrditAUvolnitWeb((uloziste) =>
      overitProlnutiCasovaniVUlozisti(uloziste, validace.data)
    );
    return { uspech: true };
  } catch (error) {
    return {
      chyba:
        error instanceof Error
          ? error.message
          : "Chyba při ukládání nastavení prolnutí",
      diagnoza: admin.diagnoza,
    };
  }
}

export async function nahratDesktopPozvankaFotografii(
  formData: FormData
): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  const { oidcHeader, diagnoza } = admin;
  let cestaSouboru: string | null = null;

  try {
    const soubor = formData.get("soubor");
    if (!(soubor instanceof File) || soubor.size === 0) {
      return {
        chyba: "Soubor je prázdný nebo se nepodařilo přenést z formuláře",
        diagnoza,
      };
    }

    const vysledek = await ulozitSoubor(soubor, oidcHeader);
    if (vysledek.typ !== "fotografie") {
      await smazatSoubor(vysledek.cestaSouboru, oidcHeader);
      return {
        chyba: "Desktopová pozvánka podporuje pouze fotografie (JPEG, PNG, WebP, AVIF)",
        diagnoza,
      };
    }

    cestaSouboru = vysledek.cestaSouboru;
    const staraCesta = await ziskatCestuDesktopPozvankaFotografie(oidcHeader);

    await ulozitDesktopPozvankaFotografii(cestaSouboru, oidcHeader);

    if (staraCesta && staraCesta !== cestaSouboru) {
      try {
        await smazatSoubor(staraCesta, oidcHeader);
      } catch {
        // metadata jsou uložena – starý soubor může zůstat jako orphan
      }
    }

    revalidatePath("/admin");
    revalidatePath("/");
    return { uspech: true };
  } catch (error) {
    if (cestaSouboru) {
      try {
        await smazatSoubor(cestaSouboru, oidcHeader);
      } catch {
        // metadata zůstala beze změny
      }
    }

    const zprava =
      error instanceof Error
        ? error.message
        : "Chyba při nahrávání desktopové fotografie";
    return { chyba: zprava, diagnoza: ziskatDiagnozuBlob(oidcHeader, { lzeZalohovat: lzeVytvoritZalohu() }) };
  }
}

export async function smazatVzkazAdmin(id: string): Promise<AkceVysledek> {
  const admin = await overitAdmina();
  if ("chyba" in admin) {
    return { chyba: admin.chyba, diagnoza: admin.diagnoza };
  }

  try {
    await smazatVzkaz(id, admin.oidcHeader);
    revalidatePath("/admin");
    return { uspech: true };
  } catch (error) {
    return {
      chyba: error instanceof Error ? error.message : "Chyba při mazání vzkazu",
      diagnoza: admin.diagnoza,
    };
  }
}

export type TrebonFacebookNahledAkceVysledek =
  | { uspech: true; odkaz: string; nahledUrl: string }
  | { uspech: false; chyba: string };

/** Uloží vlastní kartu Třeboně. Galerii, rotaci ani výběr 1, 2, 3 nemění. */
export async function nahratTrebonFacebookNahledAkce(
  soubor: File,
): Promise<TrebonFacebookNahledAkceVysledek> {
  if (!(await jeAdminPrihlasen())) {
    return { uspech: false, chyba: "Nejste přihlášeni." };
  }

  if (!(soubor instanceof File)) {
    return { uspech: false, chyba: "Chybí obrázek. Odkaz nebyl vytvořen." };
  }

  try {
    const ulozeno = await ulozitTrebonFacebookNahled(soubor);
    return {
      uspech: true,
      odkaz: ulozeno.odkaz,
      nahledUrl: ulozeno.nahledUrl,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message.trim() : "";
    return {
      uspech: false,
      chyba: detail.endsWith("Odkaz nebyl vytvořen.")
        ? detail
        : "Obrázek se nepodařilo nahrát. Odkaz nebyl vytvořen.",
    };
  }
}
