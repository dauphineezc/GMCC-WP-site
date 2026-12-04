// lib/nav/getIconPath.ts
import type { NavItem } from "@/lib/nav/tree";

/** Always-visible utility menu icons in the site header. */
export const UTILITY_NAV_ICON_PATHS = [
  "/languageIcon.png",
  "/accessibilityOptionsIcon.png",
] as const;

/**
 * Converts a nav item label to its corresponding icon path.
 * E.g., "Our Purpose" -> "/primaryNavIcons/OurPurposeIcon.png"
 */
export function getIconPath(label: string): string {
  // Build a stable PascalCase filename so connector words ("and", "a", "an")
  // map to the same casing expected by production's case-sensitive filesystem.
  const sanitized = label
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");

  return `/primaryNavIcons/${sanitized}Icon.png`;
}

/**
 * Collects static icon paths used by desktop primary-nav dropdowns
 * (category headers in mega menus, child items in standard dropdowns).
 */
export function getPrimaryNavIconPaths(items: NavItem[]): string[] {
  const paths = new Set<string>();

  for (const item of items) {
    if (item.children.length === 0) continue;

    const isMegaMenu = item.children.some((child) => child.children.length > 0);
    for (const child of item.children) {
      // Mega menus only show icons on the category (2nd) level.
      if (isMegaMenu && child.children.length === 0) continue;
      paths.add(getIconPath(child.label));
    }
  }

  return [...paths];
}

