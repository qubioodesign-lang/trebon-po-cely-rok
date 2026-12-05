import "server-only";

import { headers } from "next/headers";
import {
  namapovatSpolupraci,
  puvodZHlavicek,
  type SpolupraceVychozi,
} from "@/lib/na-kole/admin/spoluprace-formular";
import { nacistSpolupraciProSpravu } from "@/lib/na-kole/spoluprace/sit";

export async function testovaciPuvodPozadavku(): Promise<string | null> {
  const h = await headers();
  return puvodZHlavicek(h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
}

export async function nacistSpolupraciDoFormulare(mistoId: string): Promise<SpolupraceVychozi> {
  const [puvod, cteni] = await Promise.all([testovaciPuvodPozadavku(), nacistSpolupraciProSpravu()]);
  return namapovatSpolupraci(cteni, mistoId, puvod);
}
