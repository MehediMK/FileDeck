import { Resend } from 'resend';
import {
  buildContactEmail,
  parseContactInput,
  parseRecipients,
  type ContactParseError,
} from '@/lib/contact';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

type Bucket = { count: number; resetAt: number };

type ContactGlobals = typeof globalThis & {
  __filepolishContactBuckets?: Map<string, Bucket>;
};

const buckets = ((globalThis as ContactGlobals).__filepolishContactBuckets ??= new Map());
const WINDOW_MS = 10 * 60 * 1000;
const MAX_MESSAGES = 8;

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(ip);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }

  bucket.count += 1;
  if (buckets.size > 1000) {
    for (const [key, value] of buckets) {
      if (value.resetAt <= now) buckets.delete(key);
    }
  }
  return bucket.count > MAX_MESSAGES;
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;

  try {
    const originHost = new URL(origin).host;
    const requestHost =
      request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ?? new URL(request.url).host;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

function validationStatus(code: ContactParseError): number {
  return code === 'spam' ? 202 : 400;
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > 32_000) {
    return json({ error: 'tooLong' }, 413);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 32_000) return json({ error: 'tooLong' }, 413);
    raw = JSON.parse(body);
  } catch {
    return json({ error: 'invalidInput' }, 400);
  }

  const parsed = parseContactInput(raw);
  if (!parsed.ok) {
    return json({ error: parsed.code }, validationStatus(parsed.code));
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.CONTACT_FROM_EMAIL?.trim();
  const to = parseRecipients(process.env.CONTACT_TO_EMAIL || process.env.NEXT_PUBLIC_CONTACT_EMAIL);

  if (!apiKey || !from || to.length === 0) {
    return json({ error: 'unavailable' }, 503);
  }

  if (rateLimited(clientIp(request))) {
    return json({ error: 'rateLimited' }, 429);
  }

  const email = buildContactEmail(parsed.message);
  const resend = new Resend(apiKey);

  try {
    const { error } = await resend.emails.send({
      from,
      to,
      replyTo: parsed.message.email,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });

    if (error) return json({ error: 'failed' }, 502);
    return json({ ok: true });
  } catch {
    return json({ error: 'failed' }, 502);
  }
}
