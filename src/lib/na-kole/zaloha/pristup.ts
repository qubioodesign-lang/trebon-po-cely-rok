import { NA_KOLE_ZALOHA_HLASKY } from "./obalka";

export type OdmitnutyPristupZalohy = {
  stav: "neprihlaseno";
  hlaska: typeof NA_KOLE_ZALOHA_HLASKY.neprihlaseno;
};

/**
 * Operace záloh smí pokračovat jen po přihlášení správce.
 * Samotné operace zůstávají nezávislé na konkrétní obrazovce.
 */
export async function vyhradneProSpravce<T>(
  jePrihlasen: () => Promise<boolean> | boolean,
  operace: () => Promise<T>,
): Promise<T | OdmitnutyPristupZalohy> {
  let prihlasen = false;
  try {
    prihlasen = (await jePrihlasen()) === true;
  } catch {
    prihlasen = false;
  }
  if (!prihlasen) {
    return { stav: "neprihlaseno", hlaska: NA_KOLE_ZALOHA_HLASKY.neprihlaseno };
  }
  return operace();
}
