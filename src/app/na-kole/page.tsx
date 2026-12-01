import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export default async function NaKoleDnesPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="dnes" vzhled={vzhled} />;
}
