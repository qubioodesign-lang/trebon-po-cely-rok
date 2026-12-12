import { jeNaKoleProdukcniBeh, jeNaKoleTestovaciBeh } from "@/lib/na-kole/pojistka-blob";

/**
 * Společné veřejné otevření NA KOLE.
 * Řídí směr v hlavičce, indexaci čtyř pohledů a jejich zařazení do sitemap.
 * Otevřené v produkci a v chráněném náhledu.
 */
export function jeVerejneOtevreniNaKole(): boolean {
  return jeNaKoleTestovaciBeh() || jeNaKoleProdukcniBeh();
}
