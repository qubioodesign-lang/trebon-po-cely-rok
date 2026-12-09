import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import "../../brana/brana.css";
import { BRANA_IKONA_LAUNCHER_URL } from "@/lib/brana/pwa-ikony-url";
import { jeBranaSubdomenaHost } from "@/lib/brana/cesty";
import { jeVerejneOtevreniNaKole } from "@/lib/na-kole/verejne-otevreni";
import { VerejnaInstalaceNaKole } from "./instalace";

const THEME_COLOR = "#FAF8F5";

const ROBOTS_VEREJNYCH_POHLEDU: Metadata["robots"] = {
  index: true,
  follow: true,
};

export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("host");
  if (!jeBranaSubdomenaHost(host)) return {};

  return {
    manifest: "/brana/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "Třeboň",
    },
    icons: {
      icon: [
        {
          url: BRANA_IKONA_LAUNCHER_URL,
          sizes: "512x512",
          type: "image/png",
        },
      ],
      apple: BRANA_IKONA_LAUNCHER_URL,
    },
    ...(jeVerejneOtevreniNaKole() ? { robots: ROBOTS_VEREJNYCH_POHLEDU } : {}),
  };
}

export async function generateViewport(): Promise<Viewport> {
  const host = (await headers()).get("host");
  if (!jeBranaSubdomenaHost(host)) {
    return {
      width: "device-width",
      initialScale: 1,
      maximumScale: 1,
      userScalable: false,
      themeColor: THEME_COLOR,
    };
  }

  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: THEME_COLOR,
  };
}

export default async function VerejneNaKoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const host = (await headers()).get("host");
  const subdomena = jeBranaSubdomenaHost(host);

  return (
    <>
      {subdomena ? (
        <Script
          id="brana-pwa-instalace-vcasna"
          src="/brana/pwa-instalace-vcasna.js"
          strategy="beforeInteractive"
        />
      ) : null}
      {subdomena ? <VerejnaInstalaceNaKole /> : null}
      {children}
    </>
  );
}
