"use server";

import { spustitZkouskuZalohyAkce as spustit } from "@/lib/na-kole/zaloha/zkouska-sit";
import type { VysledekZkouskyZalohyNaKole } from "@/lib/na-kole/zaloha/zkouska";

export async function spustitZkouskuZalohyAkce(): Promise<VysledekZkouskyZalohyNaKole> {
  return spustit();
}
