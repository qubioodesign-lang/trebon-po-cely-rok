import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export default async function NaKoleTydenPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="tyden" vzhled={vzhled} />;
}