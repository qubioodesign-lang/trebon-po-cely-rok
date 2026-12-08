import type { Metadata } from "next";
import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export const metadata: Metadata = {
  title: { absolute: "Na kole zítra – zastávky v okolí Třeboně | BRÁNA" },
  description:
    "Kde se zítra můžete zastavit na kole v okolí Třeboně? BRÁNA do Třeboně – trebondnes.cz.",
  alternates: { canonical: "https://brana.trebonpocelyrok.cz/na-kole/zitra" },
};

export default async function NaKoleZitraPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="zitra" vzhled={vzhled} />;
}
