import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

import { POST } from '@/app/api/ai/route';

type AiGlobals = typeof globalThis & {
  __filepolishAiBuckets?: Map<string, unknown>;
};

function sseBody(...frames: string[]): Response {
  return new Response(frames.join(''), {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function request(body: unknown, ip = '203.0.113.10', origin = 'http://localhost'): Request {
  return new Request('http://localhost/api/ai', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin,
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  });
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    slug: 'paragraph-writer',
    consent: true,
    text: 'Write a paragraph about rainy mornings.',
    language: 'bn',
    tone: 'friendly',
    length: 'short',
    audience: 'students',
    ...overrides,
  };
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

beforeEach(() => {
  fetchMock.mockReset();
  (globalThis as AiGlobals).__filepolishAiBuckets?.clear();
  vi.stubEnv('AI_API_KEY', 'ai_test_key');
  vi.stubEnv('AI_MODEL', 'test-model');
  vi.stubEnv('AI_BASE_URL', 'https://provider.example/v1');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('AI route', () => {
  it('is unavailable without server-only deployment settings', async () => {
    vi.stubEnv('AI_API_KEY', '');
    const response = await POST(request(payload()));
    expect(response.status).toBe(503);
    await expect(json(response)).resolves.toEqual({ error: 'unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects cross-origin requests before reading the body', async () => {
    const response = await POST(request(payload(), '203.0.113.11', 'http://evil.example'));
    expect(response.status).toBe(403);
    await expect(json(response)).resolves.toEqual({ error: 'forbidden' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires an explicit consent acknowledgement', async () => {
    const response = await POST(request(payload({ consent: false })));
    expect(response.status).toBe(400);
    await expect(json(response)).resolves.toEqual({ error: 'consent' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects unknown tools, empty text and oversized text', async () => {
    for (const body of [
      payload({ slug: 'not-a-registry-slug' }),
      payload({ text: '   ' }),
      payload({ text: 'x'.repeat(40_001) }),
    ]) {
      const response = await POST(request(body));
      expect(response.status).not.toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });

  it('streams the provider result as FilePolish-only SSE events', async () => {
    fetchMock.mockResolvedValue(
      sseBody(
        'data: {"choices":[{"delta":{"content":"বাংলা "}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"paragraph"}}]}\n\n',
        'data: [DONE]\n\n',
      ),
    );

    const response = await POST(request(payload()));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('cache-control')).toContain('no-store');

    const text = await response.text();
    expect(text).toContain('event: delta' + '\n' + 'data: {"text":"বাংলা "}' + '\n\n');
    expect(text).toContain('event: delta' + '\n' + 'data: {"text":"paragraph"}' + '\n\n');
    expect(text).toContain('event: done' + '\n' + 'data: {}' + '\n\n');
    expect(text).not.toContain('choices');

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const providerBody = JSON.parse(String(init.body)) as {
      model: string;
      stream: boolean;
      messages: { role: string; content: string }[];
      max_tokens: number;
    };
    expect(init.method).toBe('POST');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://provider.example/v1/chat/completions',
    );
    expect(providerBody).toMatchObject({ model: 'test-model', stream: true, max_tokens: 900 });
    expect(providerBody.messages[0]?.role).toBe('system');
    expect(providerBody.messages[0]?.content).toContain("FilePolish's writing assistant");
    expect(providerBody.messages[1]?.content).toContain('rainy mornings.');
  });

  it('maps provider quota and authentication failures to stable codes', async () => {
    fetchMock.mockResolvedValueOnce(new Response('busy', { status: 429 }));
    const quota = await POST(request(payload(), '203.0.113.12'));
    expect(quota.status).toBe(429);
    await expect(json(quota)).resolves.toEqual({ error: 'quota' });

    fetchMock.mockResolvedValueOnce(new Response('denied', { status: 403 }));
    const unavailable = await POST(request(payload(), '203.0.113.13'));
    expect(unavailable.status).toBe(503);
    await expect(json(unavailable)).resolves.toEqual({ error: 'unavailable' });
  });

  it('limits repeated requests from one address', async () => {
    fetchMock.mockResolvedValue(
      sseBody('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'),
    );
    const ip = '198.51.100.55';

    for (let index = 0; index < 12; index += 1) {
      const response = await POST(request(payload({ text: `Unique request number ${index}` }), ip));
      expect(response.status).toBe(200);
    }

    const limited = await POST(request(payload(), ip));
    expect(limited.status).toBe(429);
    await expect(json(limited)).resolves.toEqual({ error: 'rateLimited' });
    expect(fetchMock).toHaveBeenCalledTimes(12);

    const other = await POST(request(payload(), ip + '9'));
    expect(other.status).toBe(200);
  });
});
