import { jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

/**
 * Společné veřejné otevření NA KOLE.
 * Řídí směr v hlavičce, indexaci čtyř pohledů a jejich zařazení do sitemap.
 * Dnes je otevřené jen v chráněném náhledu. Produkce zůstává zavřená.
 */
export function jeVerejneOtevreniNaKole(): boolean {
  return jeNaKoleTestovaciBeh();
}
