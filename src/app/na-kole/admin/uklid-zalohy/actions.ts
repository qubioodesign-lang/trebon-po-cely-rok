"use server";

import { spustitUklidZalohyAkce as spustit } from "@/lib/na-kole/zaloha/uklid-sit";
import type { VysledekUkliduZalohy } from "@/lib/na-kole/zaloha/uklid";

export async function spustitUklidZalohyAkce(): Promise<VysledekUkliduZalohy> {
  return spustit();
}
