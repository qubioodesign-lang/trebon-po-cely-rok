export const NA_KOLE_ADMIN_ODMITNUTI =
  "Přihlášení správce je nutné. Nic nebylo uloženo.";

export type OdmitnutyPristupAdmin = {
  stav: "odmitnuto";
  hlaska: typeof NA_KOLE_ADMIN_ODMITNUTI;
};

/** Operace míst smí pokračovat jen po přihlášení správce. */
export async function jenProSpravce<T>(
  jePrihlasen: () => Promise<boolean> | boolean,
  operace: () => Promise<T>,
): Promise<T | OdmitnutyPristupAdmin> {
  let prihlasen = false;
  try {
    prihlasen = (await jePrihlasen()) === true;
  } catch {
    prihlasen = false;
  }
  if (!prihlasen) {
    return { stav: "odmitnuto", hlaska: NA_KOLE_ADMIN_ODMITNUTI };
  }
  return operace();
}
