import type { DirectoryHeaderData } from "@/components/programs/directoryHeaderSection";
import type { DirectoryTrainer } from "@/components/programs/directoryHeaderShared";
import type { GroupFitnessDirectoryHeaderData } from "@/components/programs/directory-sections/groupFitnessDirectoryHeader";
import type { ProgramsPageACF } from "@/components/programs/programsDirectoryHeader";
import {
  DROP_IN_CARE_FIELDS_GRAPHQL,
  hasDropInCareContent,
  normalizeDropInCareFields,
  type DropInCareFields,
} from "@/lib/dropInCareFields";
import type { HeroImageSlide } from "@/components/heroImageBackground";
import { asWysiwyg } from "@/lib/acf";
import { mediaFocalPositionCss, WP_MEDIA_IMAGE_FIELDS } from "@/lib/mediaFocalPoint";
import {
  DIRECTORY_HERO_IMAGE_GRAPHQL,
  PAGE_HERO_IMAGES_GRAPHQL,
  resolveDirectoryHeroImage,
  resolveHeroFieldsImages,
} from "@/lib/pageHeroFields";
import { LESSONS_TRAINERS_GQL } from "@/lib/programs/lessonsDirectory";
import { WP_CACHE_TAGS } from "@/lib/revalidate";
import { wpFetch } from "@/lib/wp";

/**
 * Stable WordPress page slugs used for /programs directory headers.
 * Keep these in sync with WP Pages → slug (post_name). Alternate candidates
 * are queried in the same POST via GraphQL aliases.
 */
export const PROGRAMS_DIRECTORY_PAGE_SLUGS = {
  aquatics: "aquatics",
  camps: "camps",
  earlyChildhood: "early-childhood",
  fitness: "fitness",
  groupFitnessPrimary: "group-fitness-classes",
  groupFitnessAlt: "group-fitness", 
  middleSchoolAthletics: "middle-school-athletics",
  personalTraining: "personal-training",
  /** Tennis/pickleball private lessons page (WP field group is privateLessons…). */
  privateLessons: "private-lessons",
  silversneakersPrimary: "silversneakers",
  silversneakersAlt: "silver-sneakers",
  renewActivePrimary: "renew-active-one-pass",
  renewActiveAlt: "renew-active",
  community: "community",
  sportsAndRecreationPrimary: "sports-and-recreation",
  /** Staging WP page permalink uses sports-recreation (no "and"). */
  sportsAndRecreationAlt: "sports-recreation",
} as const;

const DIRECTORY_HEADER_FIELDS = `
  header
  body
  attachments {
    attachment1 { label file { node { sourceUrl mediaItemUrl title } } }
    attachment2 { label file { node { sourceUrl mediaItemUrl title } } }
    attachment3 { label file { node { sourceUrl mediaItemUrl title } } }
    attachment4 { label file { node { sourceUrl mediaItemUrl title } } }
  }
`;

/**
 * Flat directory field groups also carry their own `hero_image`. Don't use this
 * for camps / early childhood: their header lives in a nested group and the hero
 * comes from the page's `heroFields` instead.
 */
const DIRECTORY_HEADER_FIELDS_WITH_HERO = `
  ${DIRECTORY_HEADER_FIELDS}
  ${DIRECTORY_HERO_IMAGE_GRAPHQL}
`;

/**
 * Personal training / private lessons ACF groups use bodyHeader (not header)
 * and the shared trainers relationship — not the generic directory header shape.
 */
const LESSONS_DIRECTORY_HEADER_FIELDS = `
  bodyHeader
  body
  ${LESSONS_TRAINERS_GQL}
`;

/** One GraphQL document: all directory pages via `pages(where: { name })` aliases. */
const PROGRAMS_DIRECTORY_HEADERS_QUERY = /* GraphQL */ `
  query ProgramsDirectoryHeaders {
    aquatics: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.aquatics}" }, first: 1) {
      nodes { aquaticsDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    camps: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.camps}" }, first: 1) {
      nodes {
        ${PAGE_HERO_IMAGES_GRAPHQL}
        campsDirectoryPageFields {
          programDirectoryPageHeader {
            ${DIRECTORY_HEADER_FIELDS}
            campsPageLinkLabel
            campsPageLink
          }
        }
      }
    }
    earlyChildhood: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.earlyChildhood}" }, first: 1) {
      nodes {
        ${PAGE_HERO_IMAGES_GRAPHQL}
        earlyChildhoodPageFields {
          programDirectoryPageHeader {
            ${DIRECTORY_HEADER_FIELDS}
            ecePageLinkLabel
            ecePageLink
          }
          ${DROP_IN_CARE_FIELDS_GRAPHQL}
        }
      }
    }
    groupFitnessPrimary: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.groupFitnessPrimary}" }, first: 1) {
      nodes { groupFitnessDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    groupFitnessAlt: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.groupFitnessAlt}" }, first: 1) {
      nodes { groupFitnessDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    middleSchoolAthletics: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.middleSchoolAthletics}" }, first: 1) {
      nodes {
        middleSchoolAthleticsDirectoryPageFields {
          ${DIRECTORY_HEADER_FIELDS_WITH_HERO}
          sponsors {
            nodes {
              ... on Sponsor {
                name
                sponsorFields {
                  tier
                  link
                  logo { node { ${WP_MEDIA_IMAGE_FIELDS} } }
                }
              }
            }
          }
        }
      }
    }
    personalTraining: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.personalTraining}" }, first: 1) {
      nodes {
        ${PAGE_HERO_IMAGES_GRAPHQL}
        personalTrainingDirectoryPageFields {
          ${LESSONS_DIRECTORY_HEADER_FIELDS}
        }
      }
    }
    privateLessons: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.privateLessons}" }, first: 1) {
      nodes {
        ${PAGE_HERO_IMAGES_GRAPHQL}
        privateLessonsDirectoryPageFields {
          ${LESSONS_DIRECTORY_HEADER_FIELDS}
        }
      }
    }
    silversneakersPrimary: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.silversneakersPrimary}" }, first: 1) {
      nodes {
        silversneakersDirectoryPageFields {
          ${DIRECTORY_HEADER_FIELDS_WITH_HERO}
          redirectLabel
          redirectUrl
        }
      }
    }
    silversneakersAlt: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.silversneakersAlt}" }, first: 1) {
      nodes {
        silversneakersDirectoryPageFields {
          ${DIRECTORY_HEADER_FIELDS_WITH_HERO}
          redirectLabel
          redirectUrl
        }
      }
    }
    renewActivePrimary: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.renewActivePrimary}" }, first: 1) {
      nodes {
        renewActiveDirectoryPageFields {
          ${DIRECTORY_HEADER_FIELDS_WITH_HERO}
          redirectLabel
          redirectUrl
        }
      }
    }
    renewActiveAlt: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.renewActiveAlt}" }, first: 1) {
      nodes {
        renewActiveDirectoryPageFields {
          ${DIRECTORY_HEADER_FIELDS_WITH_HERO}
          redirectLabel
          redirectUrl
        }
      }
    }
    community: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.community}" }, first: 1) {
      nodes { communityDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    fitness: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.fitness}" }, first: 1) {
      nodes { fitnessDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    sportsAndRecreationPrimary: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.sportsAndRecreationPrimary}" }, first: 1) {
      nodes { sportsAndRecreationDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
    sportsAndRecreationAlt: pages(where: { name: "${PROGRAMS_DIRECTORY_PAGE_SLUGS.sportsAndRecreationAlt}" }, first: 1) {
      nodes { sportsAndRecreationDirectoryPageFields { ${DIRECTORY_HEADER_FIELDS_WITH_HERO} } }
    }
  }
`;

type PagesNodes<T> = { nodes?: Array<T> | null } | null | undefined;

function firstNode<T>(connection: PagesNodes<T>): T | null {
  return connection?.nodes?.[0] ?? null;
}

function pickFirstContentField<T>(
  candidates: Array<T | null | undefined>,
  hasContent: (v: T) => boolean,
): T | undefined {
  for (const c of candidates) {
    if (c != null && hasContent(c)) return c;
  }
  return undefined;
}

function hasDirectoryHeaderContent(field?: any) {
  if (!field) return false;
  const header = (field?.header ?? field?.bodyHeader ?? "").toString().trim();
  const body = asWysiwyg(field?.body);

  const atts = field?.attachments;
  const hasAttachment = [atts?.attachment1, atts?.attachment2, atts?.attachment3, atts?.attachment4].some(
    (a: any) =>
      (a?.label ?? "").trim() ||
      (a?.file?.node?.sourceUrl ?? a?.file?.sourceUrl ?? a?.file?.mediaItemUrl ?? "").trim(),
  );

  const hasSponsors = (field?.sponsors?.nodes ?? field?.sponsors ?? []).length > 0;
  const hasTrainers =
    (field?.trainers?.nodes ?? field?.tennisInstructors?.nodes ?? field?.trainers ?? []).length > 0;
  const hasRedirect = (
    field?.redirectLabel ??
    field?.redirectUrl ??
    field?.campsPageLinkLabel ??
    field?.campsPageLink ??
    field?.ecePageLinkLabel ??
    field?.ecePageLink ??
    ""
  )
    .toString()
    .trim();

  const hasHeroImage = Boolean(field?.heroImage?.node?.sourceUrl);

  return Boolean(
    header || body || hasAttachment || hasSponsors || hasTrainers || hasRedirect || hasHeroImage,
  );
}

function mapProgramDirectoryPageHeader(
  headerGroup?: any,
  linkKeys?: { label: string; url: string },
): any | undefined {
  if (!headerGroup) return undefined;
  if (!linkKeys) return headerGroup;
  return {
    ...headerGroup,
    redirectLabel: headerGroup.redirectLabel ?? headerGroup[linkKeys.label] ?? null,
    redirectUrl: headerGroup.redirectUrl ?? headerGroup[linkKeys.url] ?? null,
  };
}

function normalizeDirectoryHeaderData(
  field?: any,
  trainerConnectionKey: "trainers" | "tennisInstructors" = "trainers",
  /** Pre-resolved slides (e.g. from the source page's heroFields); wins over `field.heroImage`. */
  heroSlidesOverride?: HeroImageSlide[],
): DirectoryHeaderData | undefined {
  if (!field) return undefined;
  const heroSlides = heroSlidesOverride?.length
    ? heroSlidesOverride
    : resolveDirectoryHeroImage(field.heroImage);
  const normalizeAttachment = (att: any) => {
    if (!att) return undefined;
    return {
      label: att.label ?? null,
      file: att.file?.node ?? att.file ?? null,
    };
  };

  const trainerNodes = field?.[trainerConnectionKey]?.nodes ?? [];
  const trainers =
    trainerNodes
      .map((trainer: any) => {
        const photoNode = trainer?.featuredImage?.node;
        const objectPosition = mediaFocalPositionCss(photoNode);
        return {
          name: trainer?.title ?? null,
          photo: photoNode
            ? {
                sourceUrl: photoNode.sourceUrl ?? null,
                altText: photoNode.altText ?? null,
                ...(objectPosition ? { objectPosition } : {}),
              }
            : null,
          jobTitle: trainer?.staffProfilesFields?.title ?? null,
          bio: trainer?.staffProfilesFields?.bio ?? null,
        };
      })
      .filter(
        (trainer: DirectoryTrainer) =>
          !!trainer.name || !!trainer.jobTitle || !!trainer.photo?.sourceUrl || !!trainer.bio,
      ) ?? [];

  const sponsorNodes = field?.sponsors?.nodes ?? [];
  const sponsors = sponsorNodes.flatMap((node: any) => {
    const logoUrl = node?.sponsorFields?.logo?.node?.sourceUrl?.trim();
    if (!logoUrl) return [];
    return [
      {
        name: node.name ?? null,
        logoUrl,
        logoAlt: node?.sponsorFields?.logo?.node?.altText ?? null,
        link: node?.sponsorFields?.link ?? null,
        tier: node?.sponsorFields?.tier ?? null,
      },
    ];
  });

  // Lessons ACF groups use bodyHeader; generic directory groups use header.
  const header = (field.header ?? field.bodyHeader ?? null) as string | null;
  const body = asWysiwyg(field.body) || null;

  return {
    header,
    body,
    attachments: field.attachments
      ? {
          attachment1: normalizeAttachment(field.attachments.attachment1),
          attachment2: normalizeAttachment(field.attachments.attachment2),
          attachment3: normalizeAttachment(field.attachments.attachment3),
          attachment4: normalizeAttachment(field.attachments.attachment4),
        }
      : null,
    sponsors: sponsors.length ? sponsors : null,
    trainers: trainers.length ? trainers : null,
    redirectLabel: field.redirectLabel ?? null,
    redirectUrl: field.redirectUrl ?? null,
    heroImages: heroSlides.length ? heroSlides : null,
  };
}

function normalizeGroupFitnessDirectoryData(
  directory?: DirectoryHeaderData | null,
  dropInCareRaw?: Record<string, unknown> | null,
): GroupFitnessDirectoryHeaderData | undefined {
  const base = normalizeDirectoryHeaderData(directory);
  const dropIn: DropInCareFields = normalizeDropInCareFields(dropInCareRaw ?? undefined);
  const hasDropIn =
    Boolean(dropIn.dropInCareHeader || dropIn.dropInCareDescription) ||
    hasDropInCareContent(dropInCareRaw ?? undefined);

  if (!base && !hasDropIn) return undefined;
  return { ...(base ?? {}), ...dropIn };
}

/**
 * Load all /programs specialty directory headers in a single WPGraphQL POST.
 */
export async function fetchProgramsDirectoryHeaders(
  options: { revalidate?: number } = {},
): Promise<ProgramsPageACF> {
  const data = await wpFetch<{
    aquatics?: PagesNodes<{ aquaticsDirectoryPageFields?: any }>;
    camps?: PagesNodes<{ heroFields?: any; campsDirectoryPageFields?: any }>;
    earlyChildhood?: PagesNodes<{ heroFields?: any; earlyChildhoodPageFields?: any }>;
    groupFitnessPrimary?: PagesNodes<{ groupFitnessDirectoryPageFields?: any }>;
    groupFitnessAlt?: PagesNodes<{ groupFitnessDirectoryPageFields?: any }>;
    middleSchoolAthletics?: PagesNodes<{ middleSchoolAthleticsDirectoryPageFields?: any }>;
    personalTraining?: PagesNodes<{ heroFields?: any; personalTrainingDirectoryPageFields?: any }>;
    privateLessons?: PagesNodes<{ heroFields?: any; privateLessonsDirectoryPageFields?: any }>;
    silversneakersPrimary?: PagesNodes<{ silversneakersDirectoryPageFields?: any }>;
    silversneakersAlt?: PagesNodes<{ silversneakersDirectoryPageFields?: any }>;
    renewActivePrimary?: PagesNodes<{ renewActiveDirectoryPageFields?: any }>;
    renewActiveAlt?: PagesNodes<{ renewActiveDirectoryPageFields?: any }>;
    community?: PagesNodes<{ communityDirectoryPageFields?: any }>;
    fitness?: PagesNodes<{ fitnessDirectoryPageFields?: any }>;
    sportsAndRecreationPrimary?: PagesNodes<{ sportsAndRecreationDirectoryPageFields?: any }>;
    sportsAndRecreationAlt?: PagesNodes<{ sportsAndRecreationDirectoryPageFields?: any }>;
  }>(PROGRAMS_DIRECTORY_HEADERS_QUERY, undefined, {
    tags: [WP_CACHE_TAGS.programs, WP_CACHE_TAGS.pages],
    revalidate: options.revalidate,
  });

  const aquaticsRaw = firstNode(data?.aquatics)?.aquaticsDirectoryPageFields;
  const campsMapped = mapProgramDirectoryPageHeader(
    firstNode(data?.camps)?.campsDirectoryPageFields?.programDirectoryPageHeader,
    { label: "campsPageLinkLabel", url: "campsPageLink" },
  );
  const campsHeroSlides = resolveHeroFieldsImages(firstNode(data?.camps)?.heroFields);
  const eceNode = firstNode(data?.earlyChildhood)?.earlyChildhoodPageFields;
  const eceHeroSlides = resolveHeroFieldsImages(firstNode(data?.earlyChildhood)?.heroFields);
  const childcareMapped = mapProgramDirectoryPageHeader(eceNode?.programDirectoryPageHeader, {
    label: "ecePageLinkLabel",
    url: "ecePageLink",
  });

  const groupFitnessRaw = pickFirstContentField(
    [
      firstNode(data?.groupFitnessPrimary)?.groupFitnessDirectoryPageFields,
      firstNode(data?.groupFitnessAlt)?.groupFitnessDirectoryPageFields,
    ],
    hasDirectoryHeaderContent,
  );

  const silversneakersRaw = pickFirstContentField(
    [
      firstNode(data?.silversneakersPrimary)?.silversneakersDirectoryPageFields,
      firstNode(data?.silversneakersAlt)?.silversneakersDirectoryPageFields,
    ],
    hasDirectoryHeaderContent,
  );

  const renewActiveRaw = pickFirstContentField(
    [
      firstNode(data?.renewActivePrimary)?.renewActiveDirectoryPageFields,
      firstNode(data?.renewActiveAlt)?.renewActiveDirectoryPageFields,
    ],
    hasDirectoryHeaderContent,
  );

  const sportsAndRecreationRaw = pickFirstContentField(
    [
      firstNode(data?.sportsAndRecreationPrimary)?.sportsAndRecreationDirectoryPageFields,
      firstNode(data?.sportsAndRecreationAlt)?.sportsAndRecreationDirectoryPageFields,
    ],
    hasDirectoryHeaderContent,
  );

  return {
    aquaticsDirectoryPageFields: normalizeDirectoryHeaderData(aquaticsRaw),
    campsDirectoryPageFields: normalizeDirectoryHeaderData(campsMapped, "trainers", campsHeroSlides),
    childcareDirectoryPageFields: normalizeDirectoryHeaderData(
      childcareMapped,
      "trainers",
      eceHeroSlides,
    ),
    groupFitnessDirectoryPageFields: normalizeGroupFitnessDirectoryData(
      groupFitnessRaw,
      eceNode ?? null,
    ),
    middleSchoolAthleticsDirectoryPageFields: normalizeDirectoryHeaderData(
      firstNode(data?.middleSchoolAthletics)?.middleSchoolAthleticsDirectoryPageFields,
    ),
    personalTrainingDirectoryPageFields: normalizeDirectoryHeaderData(
      firstNode(data?.personalTraining)?.personalTrainingDirectoryPageFields,
      "trainers",
      // These pages already have their own Hero Fields; reuse that image.
      resolveHeroFieldsImages(firstNode(data?.personalTraining)?.heroFields),
    ),
    tennisLessonsDirectoryPageFields: normalizeDirectoryHeaderData(
      firstNode(data?.privateLessons)?.privateLessonsDirectoryPageFields,
      "trainers",
      resolveHeroFieldsImages(firstNode(data?.privateLessons)?.heroFields),
    ),
    silversneakersDirectoryPageFields: normalizeDirectoryHeaderData(silversneakersRaw),
    renewActiveDirectoryPageFields: normalizeDirectoryHeaderData(renewActiveRaw),
    sportsAndRecreationDirectoryPageFields: normalizeDirectoryHeaderData(sportsAndRecreationRaw),
    fitnessDirectoryPageFields: normalizeDirectoryHeaderData(
      firstNode(data?.fitness)?.fitnessDirectoryPageFields,
    ),
    communityDirectoryPageFields: normalizeDirectoryHeaderData(
      firstNode(data?.community)?.communityDirectoryPageFields,
    ),
  };
}
