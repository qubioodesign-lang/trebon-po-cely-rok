import type { Metadata } from "next";
import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";
import {
  jeNaKoleFacebookFbk,
  NA_KOLE_FACEBOOK_NAZEV,
  NA_KOLE_FACEBOOK_POPIS,
  najitNaKoleFacebookNahled,
  sestavitNaKoleFacebookOdkaz,
} from "@/lib/na-kole/facebook-nahled";

/** Platný fbk doplní jen náhled pro Facebook. Pohled stránky zůstává Dnes. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ fbk?: string | string[] }>;
}): Promise<Metadata> {
  try {
    const { fbk } = await searchParams;
    if (typeof fbk !== "string" || !jeNaKoleFacebookFbk(fbk)) return {};

    const nahled = await najitNaKoleFacebookNahled(fbk);
    if (!nahled) return {};

    const odkaz = sestavitNaKoleFacebookOdkaz(fbk);
    return {
      openGraph: {
        title: NA_KOLE_FACEBOOK_NAZEV,
        description: NA_KOLE_FACEBOOK_POPIS,
        url: odkaz,
        type: "website",
        locale: "cs_CZ",
        images: [
          {
            url: nahled.url,
            alt: NA_KOLE_FACEBOOK_NAZEV,
            type: nahled.contentType,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: NA_KOLE_FACEBOOK_NAZEV,
        description: NA_KOLE_FACEBOOK_POPIS,
        images: [nahled.url],
      },
    };
  } catch {
    return {};
  }
}

export default async function NaKoleDnesPage({
  searchParams,
}: {
  searchParams: Promise<{ vzhled?: string | string[]; fbk?: string | string[] }>;
}) {
  const { vzhled } = await searchParams;
  return <NaKoleStranka pohled="dnes" vzhled={vzhled} />;
}
