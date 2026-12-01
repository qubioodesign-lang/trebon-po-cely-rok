import type { Metadata } from "next";
import "./na-kole.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Na kole",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function NaKoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
