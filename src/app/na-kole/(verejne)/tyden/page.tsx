import type { Metadata } from "next";
import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export const metadata: Metadata = {
  title: { absolute: "Na kole na 7 dní – zastávky v okolí Třeboně | BRÁNA" },
  description:
    "Kde se v následujících dnech můžete zastavit na kole v okolí Třeboně? BRÁNA do Třeboně – trebondnes.cz.",
  alternates: { canonical: "https://brana.trebonpocelyrok.cz/na-kole/tyden" },
};

export default async function NaKoleTydenPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="tyden" vzhled={vzhled} />;
}