import type { Metadata } from "next";
import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export const metadata: Metadata = {
  title: { absolute: "Na kole o víkendu – zastávky v okolí Třeboně | BRÁNA" },
  description:
    "Kde se o víkendu můžete zastavit na kole v okolí Třeboně? BRÁNA do Třeboně – trebondnes.cz.",
  alternates: { canonical: "https://brana.trebonpocelyrok.cz/na-kole/vikend" },
};

export default async function NaKoleVikendPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="vikend" vzhled={vzhled} />;
}
