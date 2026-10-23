import { buildAiMessages } from '@/lib/ai-prompts';
import { parseAiRequest, type AiParseError } from '@/tools/ai/request';
import { createSseParser, readOpenAiChunk, type SseFrame } from '@/tools/ai/stream';
import type { AiErrorCode } from '@/tools/ai/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 12;
const BODY_LIMIT = 180_000;
const TIMEOUT_MS = 45_000;

type Bucket = { count: number; resetAt: number };
type AiGlobals = typeof globalThis & {
  __filepolishAiBuckets?: Map<string, Bucket>;
};

const buckets = ((globalThis as AiGlobals).__filepolishAiBuckets ??= new Map());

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
  if (buckets.size > 2_000) {
    for (const [key, value] of buckets) {
      if (value.resetAt <= now) buckets.delete(key);
    }
  }
  return bucket.count > MAX_REQUESTS;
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

function validationStatus(code: AiParseError): number {
  if (code === 'tooLong') return 413;
  if (code === 'unsupported') return 422;
  return 400;
}

function providerEndpoint(): string {
  const base = (process.env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

function eventFrame(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function providerErrorStatus(status: number): { code: AiErrorCode; status: number } {
  if (status === 429) return { code: 'quota', status: 429 };
  if (status === 401 || status === 403) return { code: 'unavailable', status: 503 };
  if (status === 408 || status === 504) return { code: 'timeout', status: 504 };
  return { code: 'failed', status: 502 };
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > BODY_LIMIT) {
    return json({ error: 'tooLong' }, 413);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > BODY_LIMIT) {
      return json({ error: 'tooLong' }, 413);
    }
    raw = JSON.parse(body);
  } catch {
    return json({ error: 'invalidInput' }, 400);
  }

  const parsed = parseAiRequest(raw);
  if (!parsed.ok) return json({ error: parsed.code }, validationStatus(parsed.code));

  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();
  if (!apiKey || !model) return json({ error: 'unavailable' }, 503);

  if (rateLimited(clientIp(request))) return json({ error: 'rateLimited' }, 429);

  const prompt = buildAiMessages(parsed.request);
  const upstreamController = new AbortController();
  let timedOut = false;
  let clientGone = false;

  const timer = setTimeout(() => {
    timedOut = true;
    upstreamController.abort();
  }, TIMEOUT_MS);
  const onClientAbort = () => {
    clientGone = true;
    upstreamController.abort();
  };
  request.signal.addEventListener('abort', onClientAbort, { once: true });

  const cleanup = () => {
    clearTimeout(timer);
    request.signal.removeEventListener('abort', onClientAbort);
  };

  let upstream: Response;
  try {
    upstream = await fetch(providerEndpoint(), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model,
        messages: prompt.messages,
        temperature: prompt.temperature,
        max_tokens: prompt.maxOutputTokens,
        stream: true,
      }),
      signal: upstreamController.signal,
      cache: 'no-store',
    });
  } catch {
    cleanup();
    if (timedOut) return json({ error: 'timeout' }, 504);
    if (clientGone) return json({ error: 'failed' }, 499);
    return json({ error: 'failed' }, 502);
  }

  if (!upstream.ok) {
    cleanup();
    await upstream.body?.cancel().catch(() => undefined);
    const mapped = providerErrorStatus(upstream.status);
    return json({ error: mapped.code }, mapped.status);
  }

  if (!upstream.body) {
    cleanup();
    return json({ error: 'failed' }, 502);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let finished = false;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(eventFrame(event, data));
        } catch {
          closed = true;
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // The client may have disconnected first.
        }
      };

      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      const parse = createSseParser();

      const handleFrames = (frames: SseFrame[]) => {
        for (const frame of frames) {
          if (finished) return;
          const chunk = readOpenAiChunk(frame.data);
          if (!chunk) continue;
          if (chunk.kind === 'done') {
            finished = true;
            send('done', {});
            return;
          }
          if (chunk.kind === 'error') {
            finished = true;
            send('error', { code: 'failed' });
            return;
          }
          send('delta', { text: chunk.text });
        }
      };

      try {
        while (!finished) {
          const { done, value } = await reader.read();
          if (done) break;
          handleFrames(parse(decoder.decode(value, { stream: true })));
        }
        const tail = parse(decoder.decode());
        if (tail.length > 0) handleFrames(tail);
        if (!finished) send('done', {});
      } catch {
        if (!clientGone) send('error', { code: timedOut ? 'timeout' : 'failed' });
      } finally {
        cleanup();
        await reader.cancel().catch(() => undefined);
        close();
      }
    },
    cancel() {
      clientGone = true;
      upstreamController.abort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'X-Accel-Buffering': 'no',
    },
  });
}
