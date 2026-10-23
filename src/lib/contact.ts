export type ContactMessage = {
  name: string;
  email: string;
  subject: string;
  message: string;
};

export type ContactParseError = 'required' | 'invalidEmail' | 'tooLong' | 'spam';

export type ContactParseResult =
  { ok: true; message: ContactMessage } | { ok: false; code: ContactParseError };

export const CONTACT_LIMITS = {
  name: 100,
  email: 254,
  subject: 160,
  message: 5000,
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Validates a contact payload before it reaches Resend. Kept pure so the
 * browser fallback, the API route and unit tests share exactly one contract.
 */
export function parseContactInput(value: unknown): ContactParseResult {
  const record = asRecord(value);
  if (!record) return { ok: false, code: 'required' };

  // A hidden field no human can see. Bots that fill every input are rejected.
  if (asString(record.website).trim()) return { ok: false, code: 'spam' };

  const name = singleLine(asString(record.name));
  const email = singleLine(asString(record.email));
  const subject = singleLine(asString(record.subject));
  const message = asString(record.message).trim();

  if (!name || !email || !message) return { ok: false, code: 'required' };
  if (!EMAIL_PATTERN.test(email)) return { ok: false, code: 'invalidEmail' };

  if (
    name.length > CONTACT_LIMITS.name ||
    email.length > CONTACT_LIMITS.email ||
    subject.length > CONTACT_LIMITS.subject ||
    message.length > CONTACT_LIMITS.message
  ) {
    return { ok: false, code: 'tooLong' };
  }

  return { ok: true, message: { name, email, subject, message } };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBody(message: ContactMessage): string {
  return `${message.message}\n\n— ${message.name} <${message.email}>`;
}

/** Builds the exact email delivery payload for Resend. */
export function buildContactEmail(message: ContactMessage): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = singleLine(
    `[FilePolish] ${message.subject || `Message from ${message.name}`}`,
  ).slice(0, 200);

  const paragraphs = message.message
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px">${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`,
    )
    .join('');

  return {
    subject,
    text: formatBody(message),
    html: `${paragraphs}<p style="margin:16px 0 0;color:#5b676b">— ${escapeHtml(
      message.name,
    )} &lt;${escapeHtml(message.email)}&gt;</p>`,
  };
}

/** Splits a comma or semicolon separated recipient list from the environment. */
export function parseRecipients(value: string | undefined): string[] {
  return (value ?? '')
    .split(/[,;]/)
    .map((recipient) => recipient.trim())
    .filter(Boolean);
}
