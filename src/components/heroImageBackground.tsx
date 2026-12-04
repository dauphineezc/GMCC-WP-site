"use client";

import { useEffect, useState } from "react";
import { useReduceMotionPreference } from "@/lib/useReduceMotionPreference";

export type HeroImageSlide = {
  url: string;
  /** CSS background-position, e.g. "69% 38%". Defaults to "center". */
  position?: string | null;
};

const CAROUSEL_INTERVAL_MS = 6000;
const FADE_DURATION_MS = 1000;

/**
 * Hero background layer — renders a single static image or a crossfading
 * carousel depending on how many slides are provided and the user's motion
 * preference.
 *
 * - 1 slide → static background, no JS timer.
 * - 2+ slides + no reduced motion → crossfade carousel, auto-advancing every 6 s.
 * - 2+ slides + reduced motion → first slide only (static).
 */
export default function HeroImageBackground({ images }: { images: HeroImageSlide[] }) {
  const reducedMotion = useReduceMotionPreference();
  const [activeIndex, setActiveIndex] = useState(0);

  const isCarousel = images.length > 1 && !reducedMotion;

  useEffect(() => {
    if (!isCarousel) {
      setActiveIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveIndex((i) => (i + 1) % images.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isCarousel, images.length]);

  if (images.length === 0) return null;

  if (!isCarousel) {
    // Static — show first slide (reduced motion or single image)
    const img = images[0]!;
    return (
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `url(${img.url})`,
          backgroundSize: "cover",
          backgroundPosition: img.position?.trim() || "center",
        }}
      />
    );
  }

  // Carousel — stack all slides, crossfade the active one
  return (
    <>
      {images.map((img, i) => (
        <div
          key={i}
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${img.url})`,
            backgroundSize: "cover",
            backgroundPosition: img.position?.trim() || "center",
            opacity: i === activeIndex ? 1 : 0,
            transition: `opacity ${FADE_DURATION_MS}ms ease-in-out`,
            willChange: "opacity",
          }}
          aria-hidden
        />
      ))}
    </>
  );
}
