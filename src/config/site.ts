/**
 * Single place for product-level constants. Brand strings are not translated.
 * Placeholders that still need a decision live here rather than in components.
 */
export const site = {
  name: 'FilePolish',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.filepolish.mehedimk.site',
  donationUrl: process.env.NEXT_PUBLIC_DONATION_URL ?? '',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '',
  themeStorageKey: 'filepolish-theme',
} as const;
