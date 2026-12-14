import type { Metadata } from "next";

import { headers } from "next/headers";

import { DesktopPozvanka } from "@/components/DesktopPozvanka";

import { GalerieHlavni } from "@/components/GalerieHlavni";

import { GaleriePocatecniServer } from "@/components/GaleriePocatecniServer";

import { PreloadPocatecniFotografie } from "@/components/PreloadPocatecniFotografie";

import { ziskatPocatecniIndexServer } from "@/lib/pocatecni-polozka-server";

import { ziskatMetadataGalerie } from "@/lib/og-metadata";

import { ziskatAktivniPolozky } from "@/lib/polozky";
import { ziskatProlnutiCasovani } from "@/lib/prolnuti-nastaveni";
import { ziskatDesktopPozvankaFotografii } from "@/lib/desktop-pozvanka-nastaveni";



/** Galerie načítá data za běhu z Blob – ne při buildu */

export const dynamic = "force-dynamic";



export async function generateMetadata({

  searchParams,

}: {

  searchParams: Promise<{
    polozka?: string;
    nahled?: string;
    fbtest?: string;
    fbk?: string;
    s?: string;
    v?: string;
    vlastni?: string;
  }>;

}): Promise<Metadata> {

  const { polozka, nahled, fbtest, fbk, s, v, vlastni } = await searchParams;

  const hlavicky = await headers();

  return ziskatMetadataGalerie(

    polozka,

    hlavicky.get("x-vercel-oidc-token"),

    hlavicky,

    nahled,

    fbtest,

    { fbk, s, v },

    vlastni

  );

}



/**

 * Úvodní obrazovka – data vždy z Blob (ne ze seed souboru).

 * Volitelný parametr ?polozka=<id> otevře konkrétní sdílenou položku.

 */

export default async function HlavniStranka({

  searchParams,

}: {

  searchParams: Promise<{ polozka?: string }>;

}) {

  const { polozka: pocatecniPolozkaId } = await searchParams;

  const hlavicky = await headers();

  const oidcHeader = hlavicky.get("x-vercel-oidc-token");



  const polozky = await ziskatAktivniPolozky(oidcHeader);

  const prolnutiCasovani = await ziskatProlnutiCasovani(oidcHeader);
  const desktopFotografieUrl = await ziskatDesktopPozvankaFotografii(oidcHeader);

  const pocatecniIndex = ziskatPocatecniIndexServer(polozky, pocatecniPolozkaId);

  const pocatecniPolozka = polozky[pocatecniIndex];



  return (

    <>

      <div className="md:hidden">

        {pocatecniPolozka ? (

          <PreloadPocatecniFotografie polozka={pocatecniPolozka} />

        ) : null}

        {pocatecniPolozka ? (

          <GaleriePocatecniServer

            polozka={pocatecniPolozka}

            aktualniIndex={pocatecniIndex}

            pocetPolozek={polozky.length}

          />

        ) : null}

        <GalerieHlavni

          polozky={polozky}

          pocatecniPolozkaId={pocatecniPolozkaId}

          pocatecniIndex={pocatecniIndex}

          prolnutiCasovani={prolnutiCasovani}

        />

      </div>

      <DesktopPozvanka fotografieUrl={desktopFotografieUrl} />

    </>

  );

}

