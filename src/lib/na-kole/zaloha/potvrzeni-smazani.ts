/**
 * Vyhodnocení návratu get při potvrzení, že záloha už v úložišti není.
 * Instalované get vrací při odpovědi 404 hodnotu null.
 * Objekt s prázdným tělem, třeba při 304, absenci neznamená.
 * Hozená chyba se sem nedostane a absenci také neznamená.
 */

export function vyhodnotitTeloGetPriPotvrzeniSmazani(
  vysledek: { stream: ReadableStream<Uint8Array> | null } | null,
): "chybi" | "nedostupne" | "telo" {
  if (vysledek === null) return "chybi";
  if (!vysledek.stream) return "nedostupne";
  return "telo";
}
