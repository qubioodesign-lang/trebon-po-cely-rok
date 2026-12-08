import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export default async function NaKoleZitraPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="zitra" vzhled={vzhled} />;
}
