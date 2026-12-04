import PhotoWaveHeader from "@/components/photoWaveHeader";
import SolidNavyWaveHeader from "@/components/solidNavyWaveHeader";
import type { HeroImageSlide } from "@/components/heroImageBackground";

export type DirectoryHeroData = {
  title: string;
  subheader?: string | null;
  images?: HeroImageSlide[];
};

/**
 * Hero for directory pages (/programs, /events). Shows the photo hero when there
 * are images to show, otherwise the solid navy hero.
 *
 * Usable from both server and client components so the server-rendered Suspense
 * fallback and the client render stay identical for the default (unfiltered) view.
 */
export default function DirectoryHero({ title, subheader, images }: DirectoryHeroData) {
  if (images && images.length > 0) {
    return (
      <PhotoWaveHeader
        // Remount when the image set changes so the carousel index resets.
        key={images.map((i) => i.url).join("|")}
        title={title}
        subheader={subheader}
        images={images}
      />
    );
  }
  return <SolidNavyWaveHeader title={title} description={subheader} />;
}
