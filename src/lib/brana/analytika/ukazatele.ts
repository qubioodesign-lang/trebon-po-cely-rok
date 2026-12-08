import {
  BRANA_ANALYTIKA_OBLASTI,
  BRANA_ANALYTIKA_POHLEDY,
  BRANA_ANALYTIKA_ZDROJE,
  BRANA_ANALYTIKA_ZARIZENI,
} from "./model";

/**
 * Definice polí kulturního dokumentu.
 * Nepočítají společné návštěvy a nečtou úložiště NA KOLE.
 */

export type UkazatelKulturni = {
  klic: string;
  nazev: string;
  vyznam: string;
  jednotka: "počet" | "milisekunda";
};

function ukazatel(
  klic: string,
  nazev: string,
  vyznam: string,
  jednotka: UkazatelKulturni["jednotka"] = "počet",
): UkazatelKulturni {
  return { klic, nazev, vyznam, jednotka };
}

export const UKAZATELE_KULTURNI: readonly UkazatelKulturni[] = [
  ukazatel("navstevy", "Kulturní návštěva", "Samostatně měřená návštěva města. Není to společná návštěva části města."),
  ukazatel("novi", "Noví návštěvníci", "Značka nového návštěvníka v kulturní historii."),
  ukazatel("vracejici", "Vracející se návštěvníci", "Značka vracejícího se návštěvníka v kulturní historii."),
  ukazatel("spusteni.ikona", "Spuštění z ikony", "Kulturní návštěva spuštěná z ikony."),
  ukazatel("spusteni.prohlizec", "Spuštění z prohlížeče", "Kulturní návštěva spuštěná z prohlížeče."),
  ...BRANA_ANALYTIKA_ZARIZENI.map((klic) =>
    ukazatel(`zarizeni.${klic}`, `Zařízení ${klic}`, "Zařízení kulturní návštěvy."),
  ),
  ...BRANA_ANALYTIKA_OBLASTI.map((klic) =>
    ukazatel(`oblast.${klic}`, `Oblast ${klic}`, "Odhad oblasti kulturní návštěvy. Není to GPS."),
  ),
  ...BRANA_ANALYTIKA_ZDROJE.map((klic) =>
    ukazatel(
      `zdroje.${klic}`,
      `Zdroj ${klic}`,
      klic === "whatsapp"
        ? "Příchod z WhatsApp. Ve společném dni zdrojem není a zůstává jen v kulturní historii."
        : klic === "sdileni"
          ? "Příchod ze sdíleného odkazu. Není to stisk tlačítka Sdílet."
          : "Jeden zdroj kulturní návštěvy.",
    ),
  ),
  ukazatel("qrDesktop", "Desktopový QR", "Desktopový QR je součástí zdroje qr, ne další návštěva."),
  ukazatel("trebondnes", "trebondnes.cz", "Příchod přes trebondnes.cz. Není to QR ani sdílení."),
  ukazatel("sdileniKlik", "Stisk sdílení", "Stisk tlačítka Sdílet. Není to příchod ze sdíleného odkazu."),
  ukazatel("proklikTrebon", "Proklik na Třeboň po celý rok", "Kliknutí v zápatí. Není to Nakouknout."),
  ...BRANA_ANALYTIKA_POHLEDY.map((pohled) =>
    ukazatel(`pohledy.${pohled}`, `Pohled ${pohled}`, "Otevření kulturního pohledu. Vzorec se na hranici integrace nemění."),
  ),
  ...BRANA_ANALYTIKA_POHLEDY.map((pohled) =>
    ukazatel(`prochazeni.${pohled}`, `Procházení ${pohled}`, "Delší seznam a dosažený konec kulturního pohledu."),
  ),
  ukazatel("plochaZobrazeni", "Zobrazení plochy", "Zobrazení nabídky Přidat na plochu. Není to instalace."),
  ukazatel("plochaKlik", "Klepnutí na plochu", "Klepnutí na nabídku. Není to potvrzená instalace."),
  ukazatel("plochaZavreni", "Zavření plochy", "Zavření nabídky."),
  ukazatel(
    "dobaZobrazeniSoucetMs",
    "Starší doba zobrazení",
    "Starší kulturní součet doby zobrazení. Není to doba setrvání města a zpětně se jí doba setrvání nedoplňuje.",
    "milisekunda",
  ),
  ukazatel("dobaZobrazeniPocet", "Počet starší doby zobrazení", "Počet, kterým se dělila starší doba zobrazení."),
  ukazatel("hodiny", "Hodiny dne", "Počty kulturních návštěv v hodinách pražského dne."),
];
