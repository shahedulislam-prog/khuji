import registry from "../../config/verticals.json";

export type VerticalSlug = keyof typeof registry.verticals;
export type VerticalProofType =
  | "qr_bill"
  | "receipt_photo"
  | "bkash_trx"
  | "nagad_trx";

export interface VerticalConfig {
  slug: VerticalSlug;
  categories: string[];
  subRatings: Array<{
    key: string;
    labelEn: string;
    labelBn: string;
  }>;
  allowedProofTypes: VerticalProofType[];
  defaultLaunchAreas: string[];
}

const verticals = registry.verticals as Record<
  VerticalSlug,
  Omit<VerticalConfig, "slug" | "defaultLaunchAreas">
>;

const defaultLaunchAreas: string[] = registry.defaultLaunchAreas;

export function getActiveVerticalConfig(): VerticalConfig {
  const slug = process.env.NEXT_PUBLIC_LAUNCH_VERTICAL ?? "dining";
  const config = verticals[slug as VerticalSlug];
  if (!config) {
    throw new Error(`Unsupported NEXT_PUBLIC_LAUNCH_VERTICAL: ${slug}`);
  }

  return { slug: slug as VerticalSlug, ...config, defaultLaunchAreas };
}

function getVerticalConfigForCategory(categorySlug: string): VerticalConfig {
  const normalizedCategory = categorySlug.trim().toLowerCase();
  const match = Object.entries(verticals).find(([, config]) =>
    config.categories.includes(normalizedCategory)
  );

  if (!match) {
    return getActiveVerticalConfig();
  }

  const [slug, config] = match;
  return {
    slug: slug as VerticalSlug,
    ...config,
    defaultLaunchAreas,
  };
}

export function validateSubRatingsForVertical(
  categorySlug: string,
  subRatings: Record<string, number>
): string[] {
  const allowedKeys = new Set(
    getVerticalConfigForCategory(categorySlug).subRatings.map(({ key }) => key)
  );
  return Object.keys(subRatings).filter((key) => !allowedKeys.has(key));
}

export function isProofTypeAllowedForVertical(
  categorySlug: string,
  proofType: VerticalProofType
): boolean {
  return getVerticalConfigForCategory(categorySlug).allowedProofTypes.includes(proofType);
}
