/** Volba veřejného řazení zbývajících míst. Výběr se jí neřídí. */
export type NaKoleRazeni = "nazev" | "misto";

/** Cookie jen pro cesty /na-kole. Kulturní BRÁNA ji nedostane. */
export const NA_KOLE_COOKIE_RAZENI = "na-kole-razeni";

/** Stejný text pro veřejný řádek místa i pro řazení podle místa. */
export function textVerejnehoMista(hodnota: string | null | undefined): string | null {
  if (typeof hodnota !== "string") return null;
  const text = hodnota.trim();
  return text === "" ? null : text;
}

export function parseNaKoleRazeni(hodnota: string | undefined | null): NaKoleRazeni {
  return hodnota === "misto" ? "misto" : "nazev";
}

/** Hlavička cookie. Cesta je přesně /na-kole, ne celý web. */
export function hlavickaNaKoleRazeni(razeni: NaKoleRazeni, secure: boolean): string {
  const casti = [
    `${NA_KOLE_COOKIE_RAZENI}=${razeni}`,
    "Path=/na-kole",
    "Max-Age=31536000",
    "SameSite=Lax",
  ];
  if (secure) casti.push("Secure");
  return casti.join("; ");
}

/**
 * Posun vnitřního seznamu tak, aby řádek řazení byl u jeho horního okraje.
 * Hlavička nad scrollerem se tím neposouvá.
 */
export function scrollTopKZacatku(scrollTop: number, radekTop: number, scrollerTop: number): number {
  return scrollTop + (radekTop - scrollerTop);
}

/**
 * Toková vzdálenost prvku od horního okraje scrollovací plochy.
 * Viditelná poloha přichyceného řádku se do ní nepočítá.
 */
export function tokovaVzdalenostOdScrolleru(prvek: HTMLElement, scroller: HTMLElement): number {
  let y = 0;
  let node: HTMLElement | null = prvek;
  const videni = new Set<HTMLElement>();
  while (node && node !== scroller) {
    if (videni.has(node)) return y;
    videni.add(node);
    y += node.offsetTop;
    const parent: Element | null = node.offsetParent;
    if (!(parent instanceof HTMLElement)) return y;
    if (parent !== scroller && !scroller.contains(parent)) {
      return y - scroller.offsetTop;
    }
    node = parent;
  }
  return y;
}
