// src/app/programs/page.tsx
import { Suspense } from "react";
import DirectoryHero from "@/components/directoryHero";
import {
  fetchPageWithHeroFields,
  resolvePhotoWaveHeaderProps,
} from "@/lib/pageHeroFields";
import { wpFetch } from "@/lib/wp";
import {
  PROGRAMS_LIST_QUERY,
  PROGRAMS_PAGE_SIZE,
  PROGRAMS_ALL_AT_ONCE,
  LAZY_LOAD_PROGRAMS,
} from "@/lib/programsListQuery";
import { WP_CACHE_TAGS } from "@/lib/revalidate";
import { getYoastTitle } from "@/lib/wordpress/seo";
import { SITE_TITLE_SUFFIX } from "@/lib/siteTitle";
import ExploreProgramsClient from "./exploreProgramsClient";
import type { ProgramsPageACF } from "@/components/programs/programsDirectoryHeader";

/** Shared ISR shell — filters/headerVariant are client-only (useSearchParams). */
export const revalidate = 900;

/** Stable empty prop so soft navigations don't remount-wipe client-fetched headers. */
const EMPTY_DIRECTORY_HEADER_DATA: ProgramsPageACF = {};

export default async function ExploreProgramsPage() {
  // Intentionally ignore URL searchParams on the server so this route can be
  // statically cached. Specialty directory headers load on demand via
  // /api/programs/directory-headers when the client detects a variant.
  const [heroPage, programsData, yoastTitle] = await Promise.all([
    fetchPageWithHeroFields("programs"),
    wpFetch<{
      programs?: {
        pageInfo?: { hasNextPage: boolean; endCursor: string | null };
        nodes?: any[];
      } | null;
    }>(
      PROGRAMS_LIST_QUERY,
      {
        first: LAZY_LOAD_PROGRAMS ? PROGRAMS_PAGE_SIZE : PROGRAMS_ALL_AT_ONCE,
        after: null,
      },
      { tags: [WP_CACHE_TAGS.programs] },
    ),
    getYoastTitle("/programs"),
  ]);

  const hero = resolvePhotoWaveHeaderProps(heroPage, "Explore our programs");

  const programs = programsData?.programs?.nodes ?? [];
  const pageInfo = programsData?.programs?.pageInfo ?? { hasNextPage: false, endCursor: null };

  // Default hero: shown for the plain directory and as the fallback whenever a
  // directory variant has no hero image of its own. The client swaps in the
  // variant's image (it alone knows the variant — it comes from useSearchParams).
  const defaultHero = {
    title: hero.title,
    subheader: hero.subheader ?? null,
    images: hero.images,
  };

  return (
    <main>
      <Suspense
        fallback={
          <>
            <DirectoryHero {...defaultHero} />
            <ProgramsLoadingSkeleton />
          </>
        }
      >
        <ExploreProgramsClient
          defaultHero={defaultHero}
          initialPrograms={programs}
          initialPageInfo={pageInfo}
          pageSize={PROGRAMS_PAGE_SIZE}
          directoryHeaderData={EMPTY_DIRECTORY_HEADER_DATA}
          defaultTitle={yoastTitle ?? `Programs${SITE_TITLE_SUFFIX}`}
        />
      </Suspense>
    </main>
  );
}

export async function generateMetadata() {
  const { getYoastMetadata } = await import("@/lib/wordpress/seo");
  return getYoastMetadata("/programs");
}

function ProgramsLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <div className="h-10 w-64 animate-pulse rounded bg-neutral-200" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-48 animate-pulse rounded-lg bg-neutral-200" />
        ))}
      </div>
    </div>
  );
}
