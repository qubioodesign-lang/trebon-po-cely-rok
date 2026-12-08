import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";

export default async function NaKoleVikendPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="vikend" vzhled={vzhled} />;
}
