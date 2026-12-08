import type { Metadata } from "next";
import { NaKoleStranka } from "@/components/na-kole/NaKoleStranka";
import {
  jeNaKoleFacebookFbk,
  NA_KOLE_FACEBOOK_NAZEV,
  NA_KOLE_FACEBOOK_POPIS,
  najitNaKoleFacebookNahled,
  sestavitNaKoleFacebookOdkaz,
} from "@/lib/na-kole/facebook-nahled";

const METADATA_DNES: Metadata = {
  title: { absolute: "Na kole dnes – zastávky v okolí Třeboně | BRÁNA" },
  description:
    "Kde se dnes můžete zastavit na kole v okolí Třeboně? BRÁNA do Třeboně – trebondnes.cz.",
  alternates: { canonical: "https://brana.trebonpocelyrok.cz/na-kole" },
};

/** Platný fbk doplní jen náhled pro Facebook. Pohled stránky zůstává Dnes. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ fbk?: string | string[] }>;
}): Promise<Metadata> {
  try {
    const { fbk } = await searchParams;
    if (typeof fbk !== "string" || !jeNaKoleFacebookFbk(fbk)) return METADATA_DNES;

    const nahled = await najitNaKoleFacebookNahled(fbk);
    if (!nahled) return METADATA_DNES;

    const odkaz = sestavitNaKoleFacebookOdkaz(fbk);
    return {
      ...METADATA_DNES,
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
    return METADATA_DNES;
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
