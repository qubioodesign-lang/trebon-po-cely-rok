import { zaznamenatAkciNaKole } from "./akce";
import { rozhodnoutZapisPlochyNaKole, type PlochaNaKole } from "./plocha";

/** Jednou za načtení stránky. Nové načtení modul vynuluje. */
let zobrazeniUzOdeslano = false;

/** Další událost čeká, až předchozí skončí práci s frontou. Volající se nezdržuje. */
let radaZapisu: Promise<void> = Promise.resolve();

/**
 * Jedno rozhodnutí nabídky Přidat na plochu.
 * Na síť se nečeká a výjimka nesmí přerušit instalaci.
 * Vyloučené zařízení odmítne zaznamenatAkciNaKole ještě před dokladem.
 */
export function zaznamenatPlochuNaKole(
  typ: PlochaNaKole,
  typCesty: string,
  facebookNaAndroidu: boolean,
): void {
  try {
    const rozhodnuti = rozhodnoutZapisPlochyNaKole({
      typ,
      typCesty,
      facebookNaAndroidu,
      zobrazeniUzOdeslano,
    });
    zobrazeniUzOdeslano = rozhodnuti.zobrazeniUzOdeslano;
    if (!rozhodnuti.zapsat) return;
    radaZapisu = radaZapisu.then(() => zaznamenatAkciNaKole(typ)).catch(() => undefined);
  } catch {
    // Měření nesmí přerušit instalaci.
  }
}
