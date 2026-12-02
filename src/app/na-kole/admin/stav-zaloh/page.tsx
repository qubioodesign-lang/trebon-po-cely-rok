import { jeAdminPrihlasen } from "@/lib/autentizace";
import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";
import { nacistPrehledZalohNaKole } from "@/lib/na-kole/zaloha/sit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Dočasné čtení stavu záloh po praktické zkoušce.
 * Nic nezapisuje a nic nemaže.
 */

const EXISTENCE = {
  existuje: "Soubor se načetl.",
  neexistuje: "Soubor neexistuje.",
  neovereno: "Čtení se nepodařilo potvrdit.",
} as const;

export default async function StrankaStavuZaloh() {
  if (!(await jeAdminPrihlasen())) return null;
  if (!jeNaKoleTestovaciBeh()) {
    return (
      <p className="px-6 py-10 text-sm text-text">
        Tohle čtení běží jen na testovacím náhledu větve na-kole-etapa-1.
      </p>
    );
  }

  const vysledek = await nacistPrehledZalohNaKole();
  if (vysledek.stav !== "nacteno") {
    return (
      <p className="px-6 py-10 text-sm text-text">
        {vysledek.hlaska} Nic se nezapsalo a nic se nesmazalo.
      </p>
    );
  }

  const vSeznamu = vysledek.prehled.radky.filter((radek) => radek.vSeznamu).length;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-6 py-10 text-sm leading-6 text-text">
      <h1 className="text-lg font-light">Stav záloh</h1>
      <p>Jen čtení. Nic se nezapsalo a nic se nesmazalo.</p>
      <p>{vysledek.dokument}</p>
      <p>
        {vysledek.seznamKompletni
          ? `Seznam záloh je načtený. Záloh v seznamu: ${vSeznamu}.`
          : "Seznam záloh není úplný. Podle chybějící části nic neusuzuji."}
      </p>
      <p>
        Zálohy z praktické zkoušky se poznají podle obsahu. Čas vytvoření je u každé
        zálohy jen zobrazený.
      </p>
      <ul className="space-y-4">
        {vysledek.prehled.radky.map((radek) => (
          <li key={radek.id} className="space-y-1">
            <p className="break-all">{radek.id}</p>
            <p>{radek.vSeznamu ? "Je v seznamu." : "V seznamu není."}</p>
            <p>{EXISTENCE[radek.existence]}</p>
            <p>Čas v záloze: {radek.casVytvoreni ?? "není k dispozici"}</p>
            <p>Čas souboru: {radek.casSouboru ?? "není k dispozici"}</p>
            <p>{radek.zarazeni}</p>
          </li>
        ))}
      </ul>
      <p>{vysledek.prehled.puvodni}</p>
      <p>{vysledek.prehled.bezpecnostni}</p>
      <p>Zkoušku zálohování znovu nespouštějte.</p>
    </div>
  );
}
