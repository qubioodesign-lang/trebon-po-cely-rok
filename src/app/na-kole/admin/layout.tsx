import type { Metadata, Viewport } from "next";
import { NaKoleAdminPrihlaseni } from "@/components/na-kole/admin/NaKoleAdminPrihlaseni";
import { jeAdminPrihlasen } from "@/lib/autentizace";
import "../../brana/brana.css";
import "./na-kole-admin.css";

export const dynamic = "force-dynamic";

/**
 * Systémový kalendář data se na úzkém telefonu vejde jen při povoleném přiblížení.
 * Zámek zůstává na veřejném webu. Týká se jen této administrace.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: "#FAF8F5",
};

export const metadata: Metadata = {
  title: "Administrace Na kole",
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Chráněný vstup administrace Na kole.
 * Stejná admin session jako městská BRÁNA. Bez vlastního úložiště.
 */
export default async function NaKoleAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const prihlasen = await jeAdminPrihlasen();

  return (
    <div className="brana-admin-root flex min-h-dvh min-w-0 flex-1 flex-col overflow-x-hidden">
      {prihlasen ? children : <NaKoleAdminPrihlaseni />}
    </div>
  );
}
