/**
 * Single place for product-level constants. Brand strings are not translated.
 * Placeholders that still need a decision live here rather than in components.
 */
/**
 * Hosting dashboards often store the origin without a scheme. Normalise it so
 * metadataBase never receives `www.example.com` (which `new URL` rejects).
 */
function normaliseOrigin(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const site = {
  name: 'FilePolish',
  url: normaliseOrigin(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.filepolish.coderabd.site',
  ),
  donationUrl: process.env.NEXT_PUBLIC_DONATION_URL ?? '',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '',
  themeStorageKey: 'filepolish-theme',
} as const;
