// src/app/events/page.tsx
import { Suspense } from "react";
import DirectoryHero from "@/components/directoryHero";
import {
  fetchPageWithHeroFields,
  resolvePhotoWaveHeaderProps,
} from "@/lib/pageHeroFields";
import { wpFetch } from "@/lib/wp";
import { EVENT_SCHEDULE_GRAPHQL } from "@/lib/events/eventSchedule";
import { fetchEventsDirectoryHeaders } from "@/lib/events/fetchDirectoryHeaders";
import ExploreEventsClient from "./exploreEventsClient";
import { WP_MEDIA_IMAGE_FIELDS } from "@/lib/mediaFocalPoint";
import { REVALIDATE_EVENTS_SECONDS, WP_CACHE_TAGS } from "@/lib/revalidate";
import { getYoastTitle } from "@/lib/wordpress/seo";
import { SITE_TITLE_SUFFIX } from "@/lib/siteTitle";

export const revalidate = 900;

const PAGE_SIZE = 24;

const EVENTS_LIST_QUERY = `
  query EventsList($first: Int!, $after: String) {
    events(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        slug
        title
        featuredImage {
          node { ${WP_MEDIA_IMAGE_FIELDS} }
        }
        eventFields {
          summary
          ${EVENT_SCHEDULE_GRAPHQL}
          center {
            nodes {
              ... on Center {
                slug
                title
              }
            }
          }
          audience {
            nodes {
              name
              slug
              description
            }
          }
          eventType
        }
      }
    }
  }
`;

type EventsListData = {
  events?: {
    pageInfo?: { hasNextPage: boolean; endCursor: string | null };
    nodes?: any[];
  } | null;
};

export default async function ExploreEventsPage() {
  const [heroPage, eventsData, directoryHeaders, yoastTitle] = await Promise.all([
    fetchPageWithHeroFields("events"),
    wpFetch<EventsListData>(
      EVENTS_LIST_QUERY,
      { first: PAGE_SIZE, after: null },
      { revalidate: REVALIDATE_EVENTS_SECONDS, tags: [WP_CACHE_TAGS.events] },
    ),
    fetchEventsDirectoryHeaders(),
    getYoastTitle("/events"),
  ]);

  const events = eventsData?.events?.nodes ?? [];
  const pageInfo = eventsData?.events?.pageInfo ?? { hasNextPage: false, endCursor: null };
  const hero = resolvePhotoWaveHeaderProps(heroPage, "Events");

  // Default hero: used for the plain directory and whenever an event type has no
  // hero image of its own. The client swaps in the type's image once it knows the filter.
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
            <EventsLoadingSkeleton />
          </>
        }
      >
        <ExploreEventsClient
          defaultHero={defaultHero}
          initialEvents={events}
          initialPageInfo={pageInfo}
          pageSize={PAGE_SIZE}
          directoryHeaders={directoryHeaders}
          defaultTitle={yoastTitle ?? `Events${SITE_TITLE_SUFFIX}`}
        />
      </Suspense>
    </main>
  );
}

export async function generateMetadata() {
  const { getYoastMetadata } = await import("@/lib/wordpress/seo");
  return getYoastMetadata("/events");
}

function EventsLoadingSkeleton() {
  return (
    <main>
      <header className="space-y-2">
        <div className="h-10 w-80 bg-neutral-200 rounded animate-pulse" />
        <div className="h-5 w-96 bg-neutral-100 rounded animate-pulse" />
      </header>
      <section className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm h-fit">
          <div className="h-10 bg-neutral-100 rounded animate-pulse" />
          <div className="h-8 bg-neutral-100 rounded animate-pulse" />
          <div className="h-8 bg-neutral-100 rounded animate-pulse" />
          <div className="h-8 bg-neutral-100 rounded animate-pulse" />
        </aside>
        <section className="space-y-4">
          <div className="h-6 w-32 bg-neutral-200 rounded animate-pulse" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-md h-64 animate-pulse">
                <div className="h-36 bg-neutral-200" />
                <div className="p-4 space-y-2">
                  <div className="h-4 bg-neutral-200 rounded w-3/4" />
                  <div className="h-3 bg-neutral-100 rounded" />
                  <div className="h-3 bg-neutral-100 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
