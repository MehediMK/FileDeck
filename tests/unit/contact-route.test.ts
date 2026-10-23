import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.hoisted(() => vi.fn());

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

import { POST } from '@/app/api/contact/route';

type ContactGlobals = typeof globalThis & {
  __filepolishContactBuckets?: Map<string, unknown>;
};

const payload = {
  name: 'Mehedi',
  email: 'mehedi@example.com',
  subject: 'A question',
  message: 'The merge tool worked well.',
  website: '',
};

function request(
  body: unknown = payload,
  options: { origin?: string; ip?: string; raw?: string } = {},
): Request {
  return new Request('http://localhost/api/contact', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(options.origin ? { origin: options.origin } : {}),
      'x-forwarded-for': options.ip ?? '203.0.113.1',
    },
    body: options.raw ?? JSON.stringify(body),
  });
}

async function body(response: Response): Promise<unknown> {
  return response.json();
}

beforeEach(() => {
  sendMock.mockReset();
  sendMock.mockResolvedValue({ error: null });
  (globalThis as ContactGlobals).__filepolishContactBuckets?.clear();
  vi.stubEnv('RESEND_API_KEY', 're_test');
  vi.stubEnv('CONTACT_FROM_EMAIL', 'FilePolish <contact@example.com>');
  vi.stubEnv('CONTACT_TO_EMAIL', 'inbox@example.com');
  vi.stubEnv('NEXT_PUBLIC_CONTACT_EMAIL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('contact API', () => {
  it('returns unavailable when Resend is not configured', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await body(response)).toEqual({ error: 'unavailable' });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects a same-site check failure before delivery', async () => {
    const response = await POST(request(payload, { origin: 'http://evil.example' }));
    expect(response.status).toBe(403);
    expect(await body(response)).toEqual({ error: 'forbidden' });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('accepts a filled honeypot without sending', async () => {
    const response = await POST(request({ ...payload, website: 'spam.example' }));
    expect(response.status).toBe(202);
    expect(await body(response)).toEqual({ error: 'spam' });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON and oversized bodies', async () => {
    const invalid = await POST(request({}, { raw: '{' }));
    expect(invalid.status).toBe(400);
    expect(await body(invalid)).toEqual({ error: 'invalidInput' });

    const oversized = await POST(request({}, { raw: 'x'.repeat(32_001) }));
    expect(oversized.status).toBe(413);
    expect(await body(oversized)).toEqual({ error: 'tooLong' });
  });

  it('delivers through Resend and uses reply-to for the sender', async () => {
    const response = await POST(request(payload, { origin: 'http://localhost' }));
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ ok: true });
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'FilePolish <contact@example.com>',
        to: ['inbox@example.com'],
        replyTo: 'mehedi@example.com',
        subject: '[FilePolish] A question',
      }),
    );
  });

  it('reports a Resend delivery failure', async () => {
    sendMock.mockResolvedValue({ error: { message: 'provider rejected the message' } });
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await body(response)).toEqual({ error: 'failed' });
  });

  it('rate-limits the ninth message from one address in a window', async () => {
    const ip = '198.51.100.42';
    for (let index = 0; index < 8; index += 1) {
      const response = await POST(request(payload, { ip }));
      expect(response.status).toBe(200);
    }

    const limited = await POST(request(payload, { ip }));
    expect(limited.status).toBe(429);
    expect(await body(limited)).toEqual({ error: 'rateLimited' });
    expect(sendMock).toHaveBeenCalledTimes(8);
  });
});
