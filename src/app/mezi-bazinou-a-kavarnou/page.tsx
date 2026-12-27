import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DesktopPozvanka } from "@/components/DesktopPozvanka";
import { CteciStrankaMeziBazinou } from "@/components/CteciStrankaMeziBazinou";
import {
  CteniMeziBazinouChciSeVracet,
  CteniMeziBazinouSdileni,
  CteniMeziBazinouZavrit,
  CteniMeziBazinouZpet,
} from "@/components/CteniMeziBazinouAkce";
import { ziskatVerejneCteniMeziBazinou } from "@/lib/cteni-mezi-bazinou";
import { ziskatDesktopPozvankaFotografii } from "@/lib/desktop-pozvanka-nastaveni";

export const dynamic = "force-dynamic";

export default async function StrankaMeziBazinouAKavarnou({
  searchParams,
}: {
  searchParams: Promise<{ polozka?: string }>;
}) {
  const { polozka } = await searchParams;
  const hlavicky = await headers();
  const oidcHeader = hlavicky.get("x-vercel-oidc-token");
  const cteni = await ziskatVerejneCteniMeziBazinou(polozka, oidcHeader);

  if (!cteni) {
    const polozkaId = polozka?.trim() ?? "";
    redirect(polozkaId ? `/?polozka=${encodeURIComponent(polozkaId)}` : "/");
  }

  const desktopFotografieUrl = await ziskatDesktopPozvankaFotografii(oidcHeader);

  return (
    <>
      <div className="mx-auto h-dvh w-full max-w-md md:hidden">
        <CteciStrankaMeziBazinou
          autorskyText={cteni.autorskyText}
          pouzeNahled={false}
          akceSdileni={<CteniMeziBazinouSdileni polozkaId={cteni.id} />}
          akceZavrit={<CteniMeziBazinouZavrit polozkaId={cteni.id} />}
          akceChciSeVracet={
            <CteniMeziBazinouChciSeVracet
              polozkaId={cteni.id}
              aktualniIndex={cteni.aktualniIndex}
            />
          }
          akceZpet={<CteniMeziBazinouZpet polozkaId={cteni.id} />}
        />
      </div>
      <DesktopPozvanka fotografieUrl={desktopFotografieUrl} />
    </>
  );
}
