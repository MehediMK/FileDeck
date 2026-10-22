/**
 * Builds a mailto: URL. Kept pure so the contact form can be tested without a
 * browser and so no backend is needed for the contact page.
 */
export function buildMailtoUrl({
  to,
  subject,
  body,
}: {
  to: string;
  subject: string;
  body: string;
}): string {
  if (!to.trim()) {
    throw new Error('A recipient is required');
  }

  return `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
