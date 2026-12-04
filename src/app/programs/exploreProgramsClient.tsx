"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { LAZY_LOAD_PROGRAMS } from "@/lib/programsListQuery";
import { useRouter } from "next/navigation";
import { useAppPathname, useAppSearchParams } from "@/lib/appNavigation";
import CentersBadgesOneLine from "@/components/centersBadgesOneLine";
import DirectoryHero, { type DirectoryHeroData } from "@/components/directoryHero";
import {
  ProgramsDirectoryHeader,
  getDirectoryHeaderHeroImages,
  getProgramsDirectoryHeaderVariant,
  type ProgramsPageACF,
} from "@/components/programs/programsDirectoryHeader";
import { PROGRAMS_DIRECTORY_VARIANT_TITLES } from "@/components/programs/directoryHeaderSection";
import { mediaFocalPositionCss } from "@/lib/mediaFocalPoint";
import { SITE_TITLE_SUFFIX } from "@/lib/siteTitle";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import {
  formatAudienceOptionLabel,
  sortAudiencesByAge,
} from "@/lib/audienceAgeRange";

type ProgramWP = any;

type PageInfo = {
  hasNextPage: boolean;
  endCursor: string | null;
};

export type ProgramsSearchParams = Record<string, string | string[] | undefined>;

export type ProgramBadge = "silversneakers" | "specialty" | null;

export type ProgramCard = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  heroUrl: string | null;
  heroAlt: string;
  objectPosition?: string;
  offeringType: string[];
  skillLevel: string[];
  membershipRequirements: { slug: string; name: string }[];
  audience: { slug: string; name: string; description?: string | null }[];
  centers: { slug: string; title: string }[];
  programAreas: { slug: string; name: string }[];
  badge: ProgramBadge;
  registrationLink: string | null;
  priceFrom: number | null;
  campTypes: { slug: string; name: string }[];
};

function normalizeAcfBoolean(value: unknown): boolean {
  if (value === true || value === 1 || value === "1" || value === "true") return true;
  return false;
}

function isSilverSneakersProgramArea(areas: { slug: string }[]): boolean {
  return areas.some((area) => {
    const slug = area.slug?.toLowerCase() ?? "";
    return slug === "silversneakers" || slug === "silver-sneakers";
  });
}

function isSpecialtyFitnessProgramArea(areas: { slug: string }[]): boolean {
  return areas.some((area) => {
    const slug = area.slug?.toLowerCase() ?? "";
    return slug === "specialty-fitness";
  });
}

function resolveProgramBadge(
  programAreas: { slug: string }[],
): ProgramBadge {
  if (isSilverSneakersProgramArea(programAreas)) return "silversneakers";
  if (isSpecialtyFitnessProgramArea(programAreas)) return "specialty";
  return null;
}

function compareProgramsByTitle(a: ProgramCard, b: ProgramCard): number {
  const byTitle = a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  if (byTitle !== 0) return byTitle;
  return (a.id || a.slug).localeCompare(b.id || b.slug, "en");
}

function searchParamsFromRecord(record: ProgramsSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.join(","));
    } else if (value !== "") {
      params.set(key, value);
    }
  }
  return params;
}

export function mapProgramForExplorer(wp: ProgramWP): ProgramCard {
  const f = wp.programFields ?? {};
  const hero = wp.featuredImage?.node;
  const galleryRows = Array.isArray(f?.gallery)
    ? f.gallery
    : f?.gallery
      ? [f.gallery]
      : [];
  const galleryHero =
    galleryRows.find((row: { photos?: { node?: { sourceUrl?: string } } }) => row?.photos?.node?.sourceUrl)
      ?.photos?.node ?? null;

  const centers =
    f.center?.nodes?.map((c: any) => ({
      slug: c?.slug,
      title: c?.title,
    })).filter((c: any) => c?.slug && c?.title) ?? [];

  const programAreas =
    f.programArea?.nodes?.map((n: any) => ({
      slug: n?.slug,
      name: n?.name,
    })).filter((x: any) => x?.slug && x?.name) ?? [];

  const heroNode = hero ?? galleryHero;
  const objectPosition = mediaFocalPositionCss(heroNode);

  return {
    id: String(wp.id ?? wp.slug ?? ""),
    slug: wp.slug ?? "",
    title: wp.title ?? "",
    summary: f.summary ?? "",
    heroUrl: hero?.sourceUrl ?? galleryHero?.sourceUrl ?? null,
    heroAlt: hero?.altText ?? galleryHero?.altText ?? "",
    ...(objectPosition ? { objectPosition } : {}),
    offeringType: Array.isArray(f.offeringType) ? f.offeringType : [],
    skillLevel: Array.isArray(f.skillLevel) ? f.skillLevel : [],
    membershipRequirements: f.membershipRequirements?.nodes?.map((n: any) => ({
      slug: n?.slug,
      name: n?.name,
    })).filter((x: any) => x?.slug && x?.name) ?? [],
    audience: f.audience?.nodes?.map((n: any) => ({
      slug: n?.slug,
      name: n?.name,
      description: n?.description ?? null,
    })).filter((x: any) => x?.slug && x?.name) ?? [],
    centers,
    programAreas,
    priceFrom: typeof f.priceFrom === "number" ? f.priceFrom : null,

    campTypes: f.campType?.nodes?.map((n: any) => ({
      slug: n?.slug,
      name: n?.name,
    })).filter((x: any) => x?.slug && x?.name) ?? [],

    badge: resolveProgramBadge(programAreas),
    registrationLink: f.registrationInformation?.registrationLink ?? null,
  };
}

export default function ExploreProgramsClient({
  initialPrograms,
  initialPageInfo,
  initialSearchParams = {},
  pageSize,
  directoryHeaderData,
  defaultTitle,
  defaultHero,
}: {
  initialPrograms: ProgramWP[];
  initialPageInfo: PageInfo;
  initialSearchParams?: ProgramsSearchParams;
  pageSize: number;
  directoryHeaderData: ProgramsPageACF;
  /** Yoast title for unfiltered /programs; filtered views swap in the variant name. */
  defaultTitle?: string;
  /** /programs page hero (WP "programs" page). Used as-is unless the active directory variant has its own hero image. */
  defaultHero: DirectoryHeroData;
}) {
  // Infinite scroll state
  const [loadedPrograms, setLoadedPrograms] = useState<ProgramWP[]>(initialPrograms);
  const [pageInfo, setPageInfo] = useState<PageInfo>(initialPageInfo);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isApplyingUrlStateRef = useRef(false);
  const shouldSyncUrlFromUserActionRef = useRef(false);
  // Sidebar filter tweaks rewrite the URL; don't wipe the search box on that
  // round-trip. External nav (navbar / deep links) leaves this false so search clears.
  const preserveSearchOnUrlSyncRef = useRef(false);

  const loadMore = useCallback(async () => {
    if (isLoadingMore) return;
    if (!pageInfo.hasNextPage) return;

    setIsLoadingMore(true);
    setLoadError(null);

    try {
      const params = new URLSearchParams();
      params.set("first", String(pageSize));
      if (pageInfo.endCursor) params.set("after", pageInfo.endCursor);

      const res = await fetch(`/api/programs?${params.toString()}`);
      if (!res.ok) throw new Error(`Failed to load more programs (${res.status})`);

      const json: { programs: ProgramWP[]; pageInfo: PageInfo } = await res.json();

      // de-dupe by slug/id just in case
      setLoadedPrograms(prev => {
        const seen = new Set(prev.map(p => p?.id ?? p?.slug));
        const next = [...prev];
        for (const p of json.programs ?? []) {
          const key = p?.id ?? p?.slug;
          if (!seen.has(key)) {
            seen.add(key);
            next.push(p);
          }
        }
        return next;
      });

      setPageInfo(json.pageInfo);
    } catch (e: any) {
      setLoadError(e?.message ?? "Failed to load more programs");
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, pageInfo.hasNextPage, pageInfo.endCursor, pageSize]);

  // IntersectionObserver triggers loadMore near bottom (only when lazy loading is enabled)
  useEffect(() => {
    if (!LAZY_LOAD_PROGRAMS) return;

    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first?.isIntersecting) {
          loadMore();
        }
      },
      {
        root: null,
        rootMargin: "800px 0px", // start loading before you hit bottom
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  
  const all = useMemo(() => loadedPrograms.map(mapProgramForExplorer), [loadedPrograms]);

  // --- build option lists ---
  const offeringTypeOptions = useMemo(() => {
    const s = new Set<string>();
    all.forEach(p => p.offeringType.forEach(x => s.add(x)));
    return Array.from(s).sort();
  }, [all]);

  const skillLevelOptions = useMemo(() => {
    const s = new Set<string>();
    all.forEach(p => p.skillLevel.forEach(x => s.add(x)));
    return Array.from(s).sort();
  }, [all]);

  const membershipOptions = useMemo(() => {
    const map = new Map<string, string>();
    all.forEach(p => p.membershipRequirements.forEach((m: any) => map.set(m.slug, m.name)));
    return Array.from(map.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [all]);

  const centerOptions = useMemo(() => {
    const map = new Map<string, string>();
    all.forEach(p => p.centers.forEach(c => map.set(c.slug, c.title)));
    return Array.from(map.entries())
      .map(([slug, title]) => ({ slug, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [all]);

  const programAreaOptions = useMemo(() => {
    const map = new Map<string, string>();
    all.forEach(p => p.programAreas.forEach(a => map.set(a.slug, a.name)));
    return Array.from(map.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [all]);

  const audienceOptions = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; description?: string | null }>();
    all.forEach(p =>
      p.audience.forEach((a) => {
        if (!map.has(a.slug)) map.set(a.slug, a);
      }),
    );
    return sortAudiencesByAge(Array.from(map.values()));
  }, [all]);

  // --- Read URL search params ---
  const router = useRouter();
  const pathname = useAppPathname();
  const clientSearchParams = useAppSearchParams();
  const [hasHydrated, setHasHydrated] = useState(false);
  useEffect(() => {
    setHasHydrated(true);
  }, []);

  // Capture headerVariant from the URL (nav links set it) and immediately strip
  // it from the address bar so it never stays visible. Lock the variant to the
  // filter query at capture time; clear it when filters change or the user
  // returns to plain /programs (otherwise the specialty header sticks).
  const [forcedVariant, setForcedVariant] = useState<string | null>(() => {
    const hv = initialSearchParams["headerVariant"];
    return typeof hv === "string" ? hv : Array.isArray(hv) ? hv[0] ?? null : null;
  });
  const forcedVariantFiltersRef = useRef<string | null>((() => {
    const hv = initialSearchParams["headerVariant"];
    if (hv == null || hv === "") return null;
    const next = searchParamsFromRecord(initialSearchParams);
    next.delete("headerVariant");
    return next.toString();
  })());

  useEffect(() => {
    if (!hasHydrated) return;
    const hv = clientSearchParams.get("headerVariant");
    if (hv) {
      const next = new URLSearchParams(clientSearchParams.toString());
      next.delete("headerVariant");
      forcedVariantFiltersRef.current = next.toString();
      setForcedVariant(hv);
      router.replace(next.toString() ? `${pathname}?${next}` : pathname, { scroll: false });
      return;
    }

    const currentFilters = clientSearchParams.toString();
    if (
      forcedVariantFiltersRef.current != null &&
      currentFilters !== forcedVariantFiltersRef.current
    ) {
      forcedVariantFiltersRef.current = null;
      setForcedVariant(null);
    }
  }, [hasHydrated, clientSearchParams, pathname, router]);

  const serverSearchParams = useMemo(
    () => searchParamsFromRecord(initialSearchParams),
    [initialSearchParams],
  );
  // Prefer client URL immediately when the server didn't pass searchParams
  // (static /programs shell) so filter deep-links apply on first client paint.
  const filterSearchParams =
    hasHydrated || Object.keys(initialSearchParams).length === 0
      ? clientSearchParams
      : serverSearchParams;

  const searchParamsObj = useMemo(
    () => Object.fromEntries(filterSearchParams.entries()),
    [filterSearchParams]
  );

  // Merge the stored forcedVariant back in so the header detector sees it even
  // after we've stripped it from the URL.
  const headerSearchParams = useMemo(
    () => forcedVariant ? { ...searchParamsObj, headerVariant: forcedVariant } : searchParamsObj,
    [searchParamsObj, forcedVariant]
  );

  const directoryHeaderVariant = useMemo(
    () => getProgramsDirectoryHeaderVariant(headerSearchParams),
    [headerSearchParams]
  );
  const hasSpecializedHeader = directoryHeaderVariant !== null;

  useDocumentTitle(
    directoryHeaderVariant
      ? `${PROGRAMS_DIRECTORY_VARIANT_TITLES[directoryHeaderVariant]}${SITE_TITLE_SUFFIX}`
      : defaultTitle,
  );

  const [directoryAcf, setDirectoryAcf] = useState<ProgramsPageACF>(directoryHeaderData);
  const directoryHeadersLoadedRef = useRef(
    Object.values(directoryHeaderData ?? {}).some((v) => v != null),
  );

  // Server often passes a fresh `{}` on soft navigations (inline prop). Never
  // clobber client-fetched headers with that empty shell — that left the
  // hardcoded title visible while body/attachments stayed missing.
  useEffect(() => {
    const hasServerData = Object.values(directoryHeaderData ?? {}).some((v) => v != null);
    if (!hasServerData) return;
    setDirectoryAcf(directoryHeaderData);
    directoryHeadersLoadedRef.current = true;
  }, [directoryHeaderData]);

  useEffect(() => {
    if (!directoryHeaderVariant || directoryHeadersLoadedRef.current) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/programs/directory-headers");
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as ProgramsPageACF;
        if (cancelled) return;
        directoryHeadersLoadedRef.current = true;
        setDirectoryAcf((prev) => ({ ...prev, ...data }));
      } catch {
        // Specialty header stays empty; directory list still works.
      }
    })();

    return () => {
      cancelled = true;
    };
    // Depend on the resolved variant string, not headerSearchParams identity —
    // stripping headerVariant from the URL used to cancel in-flight fetches.
  }, [directoryHeaderVariant]);

  // Variant-specific hero image; undefined → fall back to the programs page hero.
  const variantHeroImages = useMemo(
    () => getDirectoryHeaderHeroImages(directoryHeaderVariant, directoryAcf),
    [directoryHeaderVariant, directoryAcf],
  );

  // Helper to find slug by name (case-insensitive)
  const findSlugByName = (options: { slug: string; name: string }[], name: string) => {
    const lower = name.toLowerCase();
    const match = options.find(o => o.name.toLowerCase() === lower || o.slug.toLowerCase() === lower);
    return match?.slug;
  };

  // Parse initial values from URL
  const initialFilters = useMemo(() => {
    const programAreaParam = filterSearchParams.get("programArea");
    const audienceParam = filterSearchParams.get("audience");
    const offeringTypeParam = filterSearchParams.get("offeringType");
    const centerParam = filterSearchParams.get("center");
    const skillLevelParam = filterSearchParams.get("skillLevel");
    const campTypeParam = filterSearchParams.get("campType");

    // programArea can be slugs or names from nav links.
    const programAreaSlugs: string[] = [];
    if (programAreaParam) {
      programAreaParam.split(",").forEach(raw => {
        const trimmed = raw.trim();
        if (!trimmed) return;
        const directSlug = programAreaOptions.find(a => a.slug.toLowerCase() === trimmed.toLowerCase());
        if (directSlug) {
          programAreaSlugs.push(directSlug.slug);
          return;
        }
        const slug = findSlugByName(programAreaOptions, trimmed);
        if (slug) {
          programAreaSlugs.push(slug);
          return;
        }
        // Preserve unknown slugs to avoid URL thrash during navigation.
        programAreaSlugs.push(trimmed.toLowerCase());
      });
    }

    const campTypeSlugs: string[] = [];
    if (campTypeParam) {
      campTypeParam.split(",").forEach(name => {
        campTypeSlugs.push(name.trim());
      });
    }

    // audience param can be comma-separated slugs or names
    const audienceSlugs: string[] = [];
    if (audienceParam) {
      audienceParam.split(",").forEach(val => {
        const trimmed = val.trim();
        // Check if it's already a slug
        const existingSlug = audienceOptions.find(a => a.slug === trimmed);
        if (existingSlug) {
          audienceSlugs.push(trimmed);
        } else {
          // Try to find by name
          const slug = findSlugByName(audienceOptions, trimmed);
          if (slug) audienceSlugs.push(slug);
        }
      });
    }

    // offeringType uses exact values (they're ACF select values, not taxonomy)
    const offeringTypeValues: string[] = [];
    if (offeringTypeParam) {
      offeringTypeParam.split(",").forEach(val => {
        const trimmed = val.trim();
        // Case-insensitive match against available options
        const match = offeringTypeOptions.find(o => o.toLowerCase() === trimmed.toLowerCase());
        if (match) offeringTypeValues.push(match);
      });
    }

    // center param - can be slug
    const centerSlugs: string[] = [];
    if (centerParam) {
      centerParam.split(",").forEach(val => {
        const trimmed = val.trim();
        const match = centerOptions.find(c => c.slug === trimmed || c.title.toLowerCase() === trimmed.toLowerCase());
        if (match) centerSlugs.push(match.slug);
      });
    }

    // skillLevel - exact match
    const skillLevelValues: string[] = [];
    if (skillLevelParam) {
      skillLevelParam.split(",").forEach(val => {
        const trimmed = val.trim();
        const match = skillLevelOptions.find(s => s.toLowerCase() === trimmed.toLowerCase());
        if (match) skillLevelValues.push(match);
      });
    }

    return {
      programAreas: programAreaSlugs,
      audience: audienceSlugs,
      offeringTypes: offeringTypeValues,
      centers: centerSlugs,
      skillLevels: skillLevelValues,
      campTypes: campTypeSlugs,
    };
  }, [filterSearchParams, programAreaOptions, audienceOptions, offeringTypeOptions, centerOptions, skillLevelOptions]);

  // --- filter state ---
  const [search, setSearch] = useState("");
  const [offeringTypes, setOfferingTypes] = useState<string[]>(initialFilters.offeringTypes);
  const [centers, setCenters] = useState<string[]>(initialFilters.centers);
  const [programAreas, setProgramAreas] = useState<string[]>(initialFilters.programAreas);
  const [skillLevels, setSkillLevels] = useState<string[]>(initialFilters.skillLevels);
  const [memberships, setMemberships] = useState<string[]>([]); 
  const [audience, setAudience] = useState<string[]>(initialFilters.audience);
  const [campTypes, setCampTypes] = useState<string[]>(initialFilters.campTypes);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Keep URL in sync with the sidebar filters. Every filter that the effect
  // below reads back out of the URL must also be written here, otherwise
  // changing one filter wipes the others when the URL round-trips.
  useEffect(() => {
    if (isApplyingUrlStateRef.current) return;
    if (!shouldSyncUrlFromUserActionRef.current) return;

    const nextParams = new URLSearchParams(clientSearchParams.toString());

    const setOrDelete = (key: string, values: string[]) => {
      if (values.length) {
        nextParams.set(key, values.join(","));
      } else {
        nextParams.delete(key);
      }
    };

    setOrDelete("offeringType", offeringTypes);
    setOrDelete("programArea", programAreas);
    setOrDelete("audience", audience);
    setOrDelete("center", centers);
    setOrDelete("skillLevel", skillLevels);
    setOrDelete("campType", campTypes);

    const current = clientSearchParams.toString();
    const next = nextParams.toString();
    if (next !== current) {
      preserveSearchOnUrlSyncRef.current = true;
      const href = next ? `${pathname}?${next}` : pathname;
      router.replace(href, { scroll: false });
    }
    shouldSyncUrlFromUserActionRef.current = false;
  }, [
    offeringTypes,
    programAreas,
    audience,
    centers,
    skillLevels,
    campTypes,
    pathname,
    router,
    clientSearchParams,
  ]);

  // Sync state when URL params change (e.g., navigating from navbar)
  useEffect(() => {
    isApplyingUrlStateRef.current = true;
    setOfferingTypes(initialFilters.offeringTypes);
    setCenters(initialFilters.centers);
    setProgramAreas(initialFilters.programAreas);
    setSkillLevels(initialFilters.skillLevels);
    setAudience(initialFilters.audience);
    setCampTypes(initialFilters.campTypes);

    if (!preserveSearchOnUrlSyncRef.current) {
      setSearch("");
    }
    preserveSearchOnUrlSyncRef.current = false;
    
    // Auto-open dropdowns that have active filters
    const toOpen = new Set<string>();
    if (initialFilters.offeringTypes.length) toOpen.add("offeringType");
    if (initialFilters.centers.length) toOpen.add("centers");
    if (initialFilters.programAreas.length) toOpen.add("programAreas");
    if (initialFilters.skillLevels.length) toOpen.add("skillLevels");
    if (initialFilters.audience.length) toOpen.add("audience");
    if (initialFilters.campTypes.length) toOpen.add("campTypes");
    if (toOpen.size > 0) setOpenDropdowns(toOpen);

    const release = window.setTimeout(() => {
      isApplyingUrlStateRef.current = false;
    }, 0);
    return () => window.clearTimeout(release);
  }, [initialFilters]);
  
  // --- dropdown state ---
  const [openDropdowns, setOpenDropdowns] = useState<Set<string>>(() => {
    // Initialize with dropdowns that have active filters from URL
    const toOpen = new Set<string>();
    if (initialFilters.offeringTypes.length) toOpen.add("offeringType");
    if (initialFilters.centers.length) toOpen.add("centers");
    if (initialFilters.programAreas.length) toOpen.add("programAreas");
    if (initialFilters.skillLevels.length) toOpen.add("skillLevels");
    if (initialFilters.audience.length) toOpen.add("audience");
    return toOpen;
  });
  
  const toggleDropdown = (key: string) => {
    setOpenDropdowns(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  function toggle(arr: string[], val: string) {
    return arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];
  }

  function setOfferingTypesFromUser(next: string[]) {
    shouldSyncUrlFromUserActionRef.current = true;
    setForcedVariant(null);
    setOfferingTypes(next);
  }

  function setProgramAreasFromUser(next: string[]) {
    shouldSyncUrlFromUserActionRef.current = true;
    setForcedVariant(null);
    setProgramAreas(next);
  }

  function setAudienceFromUser(next: string[]) {
    shouldSyncUrlFromUserActionRef.current = true;
    setAudience(next);
  }

  function setCentersFromUser(next: string[]) {
    shouldSyncUrlFromUserActionRef.current = true;
    setCenters(next);
  }

  function setSkillLevelsFromUser(next: string[]) {
    shouldSyncUrlFromUserActionRef.current = true;
    setSkillLevels(next);
  }


  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    // Text runs against the full program set so directory-page filters
    // (e.g. Sports & Recreation) don't hide matches from other areas.
    const results = all.filter(p => {
      if (q) {
        const hay = `${p.title} ${p.summary}`.toLowerCase();
        return hay.includes(q);
      }

      // offering type
      if (offeringTypes.length) {
        if (!p.offeringType.some(x => offeringTypes.includes(x))) return false;
      }

      // centers (relationship)
      if (centers.length) {
        if (!p.centers.some(c => centers.includes(c.slug))) return false;
      }

      // program area taxonomy
      if (programAreas.length) {
        if (!p.programAreas.some(a => programAreas.includes(a.slug))) return false;
      }

      // skill level
      if (skillLevels.length) {
        if (!p.skillLevel.some(x => skillLevels.includes(x))) return false;
      }

      // audience
      if (audience.length) {
        if (!p.audience.some((a: any) => audience.includes(a.slug))) return false;
      }

      // camp type
      if (campTypes.length) {
        if (!p.campTypes.some(ct => campTypes.includes(ct.slug))) return false;
      }

      return true;
    });

    return [...results].sort(compareProgramsByTitle);
  }, [
    all,
    search,
    offeringTypes,
    centers,
    programAreas,
    skillLevels,
    memberships,
    audience,
    campTypes,
  ]);

  return (
    <>
      <DirectoryHero
        title={defaultHero.title}
        subheader={defaultHero.subheader}
        images={variantHeroImages ?? defaultHero.images}
      />
      {/* Page content - constrained width */}
      <div className="mx-auto max-w-6xl px-4 py-8 section-y stack-8">
        <header className="stack-2">
          {hasSpecializedHeader ? (
            <ProgramsDirectoryHeader
              searchParams={headerSearchParams}
              acf={directoryAcf}
            />
          ) : (
            <>
              <h1 className="h1">Program directory</h1>
              <p className="body">Browse all programs and filter by location, type, age, and more.</p>
            </>
          )}
        </header>

      <section className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* FILTER SIDEBAR */}
        <aside className="card h-fit lg:top-18">
          {/* Mobile toggle button */}
          <button
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="lg:hidden w-full flex items-center justify-between p-4 body font-medium"
          >
            <span className="flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              Filters
              {(offeringTypes.length + centers.length + programAreas.length + skillLevels.length + memberships.length + audience.length) > 0 && (
                <span className="badge badge-teal ml-1">
                  {offeringTypes.length + centers.length + programAreas.length + skillLevels.length + memberships.length + audience.length}
                </span>
              )}
            </span>
            <svg
              className={`w-4 h-4 transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Filter content - hidden on mobile by default, always visible on desktop */}
          <div className={`stack-4 p-4 pt-0 lg:pt-4 ${filtersOpen ? 'block' : 'hidden lg:block'}`}>

          {/* Search */}
          <div className="stack-2 border-b border-neutral-200 pb-4 mt-2">
            <label className="body text-gmcc-navy">Search</label>
            <input
              className="w-full rounded-lg border border-neutral-500 px-3 py-2 body mt-2"
              placeholder="Search programs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Offering Type */}
          <div className="border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => toggleDropdown("offeringType")}
              className="w-full flex items-center justify-between text-sm font-medium py-2 hover:text-neutral-900"
            >
              <span><label className="text-base text-gmcc-navy">Offering type</label>{offeringTypes.length > 0 && <span className="ml-2 text-xs text-neutral-500">({offeringTypes.length})</span>}</span>
              <svg
                className={`w-4 h-4 transition-transform ${openDropdowns.has("offeringType") ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {openDropdowns.has("offeringType") && (
              <div className="space-y-1 pt-2 pb-2">
                {offeringTypeOptions.map((ot) => (
                  <label key={ot} className="flex items-center gap-2 text-sm cursor-pointer text-gmcc-grey-dark hover:text-neutral-900">
                    <input
                      type="checkbox"
                      checked={offeringTypes.includes(ot)}
                      onChange={() => setOfferingTypesFromUser(toggle(offeringTypes, ot))}
                      className="cursor-pointer"
                    />
                    <span>{ot}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Centers */}
          <div className="border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => toggleDropdown("centers")}
              className="w-full flex items-center justify-between text-sm font-medium py-2 hover:text-neutral-900"
            >
              <span><label className="text-base text-gmcc-navy">Center</label>{centers.length > 0 && <span className="ml-2 text-xs text-neutral-500">({centers.length})</span>}</span>
              <svg
                className={`w-4 h-4 transition-transform ${openDropdowns.has("centers") ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {openDropdowns.has("centers") && (
              <div className="space-y-1 pt-2 pb-2">
                {centerOptions.map((c) => (
                  <label key={c.slug} className="flex items-center gap-2 text-sm cursor-pointer text-gmcc-grey-dark hover:text-neutral-900">
                    <input
                      type="checkbox"
                      checked={centers.includes(c.slug)}
                      onChange={() => setCentersFromUser(toggle(centers, c.slug))}
                      className="cursor-pointer"
                    />
                    <span>{c.title}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Program Areas */}
          <div className="border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => toggleDropdown("programAreas")}
              className="w-full flex items-center justify-between text-sm font-medium py-2 hover:text-neutral-900"
            >
              <span><label className="text-base text-gmcc-navy">Program area</label>{programAreas.length > 0 && <span className="ml-2 text-xs text-neutral-500">({programAreas.length})</span>}</span>
              <svg
                className={`w-4 h-4 transition-transform ${openDropdowns.has("programAreas") ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {openDropdowns.has("programAreas") && (
              <div className="space-y-1 pt-2 pb-2">
                {programAreaOptions.map((a) => (
                  <label key={a.slug} className="flex items-center gap-2 text-sm cursor-pointer text-gmcc-grey-dark hover:text-neutral-900">
                    <input
                      type="checkbox"
                      checked={programAreas.includes(a.slug)}
                      onChange={() => setProgramAreasFromUser(toggle(programAreas, a.slug))}
                      className="cursor-pointer"
                    />
                    <span>{a.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Skill Level */}
          <div className="border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => toggleDropdown("skillLevels")}
              className="w-full flex items-center justify-between text-sm font-medium py-2 hover:text-neutral-900"
            >
              <span><label className="text-base text-gmcc-navy">Skill level/Intensity</label>{skillLevels.length > 0 && <span className="ml-2 text-xs text-neutral-500">({skillLevels.length})</span>}</span>
              <svg
                className={`w-4 h-4 transition-transform ${openDropdowns.has("skillLevels") ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {openDropdowns.has("skillLevels") && (
              <div className="space-y-1 pt-2 pb-2">
                {skillLevelOptions.map((sl) => (
                  <label key={sl} className="flex items-center gap-2 text-sm cursor-pointer text-gmcc-grey-dark hover:text-neutral-900">
                    <input
                      type="checkbox"
                      checked={skillLevels.includes(sl)}
                      onChange={() => setSkillLevelsFromUser(toggle(skillLevels, sl))}
                      className="cursor-pointer"
                    />
                    <span>{sl}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Audience */}
          <div className="border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => toggleDropdown("audience")}
              className="w-full flex items-center justify-between text-sm font-medium py-2 hover:text-neutral-900"
            >
              <span><label className="text-base text-gmcc-navy">Age group</label>{audience.length > 0 && <span className="ml-2 text-xs text-neutral-500">({audience.length})</span>}</span>
              <svg
                className={`w-4 h-4 transition-transform ${openDropdowns.has("audience") ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {openDropdowns.has("audience") && (
              <div className="space-y-1 pt-2 pb-2">
                {audienceOptions.map((a) => (
                  <label key={a.slug} className="flex items-center gap-2 text-sm cursor-pointer text-gmcc-grey-dark hover:text-neutral-900">
                    <input
                      type="checkbox"
                      checked={audience.includes(a.slug)}
                      onChange={() => setAudienceFromUser(toggle(audience, a.slug))}
                      className="cursor-pointer"
                    />
                    <span>{formatAudienceOptionLabel(a)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Clear */}
          <button
            className="btn btn-secondary w-full"
            onClick={() => {
              shouldSyncUrlFromUserActionRef.current = true;
              setSearch("");
              setOfferingTypes([]);
              setCenters([]);
              setProgramAreas([]);
              setSkillLevels([]);
              setMemberships([]);
              setAudience([]);
              setCampTypes([]);
              setOpenDropdowns(new Set());
              setForcedVariant(null);
            }}
          >
            Clear filters
          </button>
          </div>
        </aside>

        {/* RESULTS */}
        <section className="stack-4">
          <div className="flex items-center justify-between">
            <h2 className="h2">Results</h2>
            <div className="body">{filtered.length === 1 ? `${filtered.length} program` : `${filtered.length} programs`}</div>
          </div>
          
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (

          <div
            key={p.id || p.slug}
            className="group card card-hover relative overflow-hidden flex flex-col"
          >
            {/* Full-bleed image */}
            <div className="card-bleed relative aspect-[16/9] bg-neutral-100">
              {p.heroUrl && (
                <img
                  src={p.heroUrl}
                  alt={p.heroAlt}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  style={
                    p.objectPosition ? { objectPosition: p.objectPosition } : undefined
                  }
                  loading="lazy"
                  decoding="async"
                />
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent" />
              {p.badge === "silversneakers" ? (
                <span className="absolute top-2 right-2 rounded-full bg-[#6DB626] px-2.5 py-0.75 text-xs font-semibold text-white shadow">
                  SilverSneakers® Exclusive
                </span>
              ) : p.badge === "specialty" ? (
                <span className="absolute top-2 right-2 rounded-full bg-[#FF004D] px-2.5 py-0.75 text-xs font-semibold text-white shadow">
                  Specialty Program
                </span>
              ) : null}
            </div>

            <div className="flex flex-1 flex-col min-h-0 mt-5">
              <h3 className="font-heading text-lg font-medium leading-normal text-neutral-900 group-hover:text-gmcc-teal line-clamp-1">
                {p.title}
              </h3>

              <CentersBadgesOneLine centers={p.centers} />

              {p.summary && (
                <p className="mt-3 text-xs leading-6 text-neutral-600 line-clamp-3 mb-3">
                  {p.summary}
                </p>
              )}

              <div className="mt-auto flex items-center justify-between border-t border-neutral-100 pt-4">
                {(() => {
                  const isGroupFitness = p.programAreas.some(a => a.slug === "group-fitness");
                  const isSpecialty = p.badge === "specialty";
                  const showQuickRegister = isGroupFitness && !isSpecialty && p.registrationLink;
                  return showQuickRegister ? (
                    <a
                      href={p.registrationLink!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative z-10 btn btn-primary text-xs px-3 py-1.5"
                    >
                      Quick Register
                    </a>
                  ) : (
                    p.priceFrom != null ? (
                      <div className="text-sm">
                        <span className="text-neutral-500">From </span>
                        <span className="font-semibold text-neutral-900">
                          ${p.priceFrom.toFixed(2)}
                        </span>
                      </div>
                    ) : (
                      <div />
                    )
                  );
                })()}

                <span className="text-sm font-semibold text-gmcc-navy underline-offset-4 group-hover:underline">
                  View →
                </span>
              </div>
            </div>

            {/* Stretched link covers the full card; Quick Register sits above it via z-10 */}
            <a
              href={`/programs/${p.slug}`}
              aria-label={p.title}
              title={p.title}
              className="card-stretched-link"
            />
          </div>
            ))}
          </div>

          {!filtered.length && (
            <div className="rounded-xl border border-dashed p-8 text-center body">
              {search.trim()
                ? "No programs match this search."
                : "No programs match these filters."}
            </div>
          )}

          {/* Infinite scroll footer */}
          <div className="pt-4">
            {loadError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {loadError}
                <button
                  type="button"
                  onClick={loadMore}
                  className="ml-3 underline"
                >
                  Try again
                </button>
              </div>
            )}

            {pageInfo.hasNextPage && (
              <div className="flex items-center justify-center py-6 text-sm text-neutral-600">
                {isLoadingMore ? "Loading more programs…" : ""}
              </div>
            )}

            {/* The sentinel element observed by IntersectionObserver */}
            <div ref={sentinelRef} className="h-1" />
          </div>

        </section>
      </section>
      </div>
    </>
  );
}