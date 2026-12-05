import { ZALOHA_SPOLUPRACE_HLASKY } from "./obalka";

export type OdmitnutyPristupZalohySpoluprace = {
  stav: "neprihlaseno";
  hlaska: typeof ZALOHA_SPOLUPRACE_HLASKY.neprihlaseno;
};

/**
 * Operace zálohy spolupráce smí pokračovat jen po přihlášení správce.
 * Samotné operace zůstávají nezávislé na konkrétní obrazovce.
 */
export async function vyhradneProSpravceSpoluprace<T>(
  jePrihlasen: () => Promise<boolean> | boolean,
  operace: () => Promise<T>,
): Promise<T | OdmitnutyPristupZalohySpoluprace> {
  let prihlasen = false;
  try {
    prihlasen = (await jePrihlasen()) === true;
  } catch {
    prihlasen = false;
  }
  if (!prihlasen) {
    return { stav: "neprihlaseno", hlaska: ZALOHA_SPOLUPRACE_HLASKY.neprihlaseno };
  }
  return operace();
}
