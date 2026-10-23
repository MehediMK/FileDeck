import { describe, expect, it } from 'vitest';
import {
  buildContactEmail,
  escapeHtml,
  parseContactInput,
  parseRecipients,
  type ContactMessage,
} from '@/lib/contact';

const valid = {
  name: 'Mehedi',
  email: 'mehedi@example.com',
  subject: 'Bug report',
  message: 'The export button stopped working.\n\nChrome on Android.',
};

describe('contact validation', () => {
  it('accepts a complete message and trims the fields', () => {
    const result = parseContactInput({ ...valid, name: '  Mehedi  ' });
    expect(result).toEqual({
      ok: true,
      message: { ...valid, name: 'Mehedi' },
    });
  });

  it('requires a name, email and message', () => {
    expect(parseContactInput({ ...valid, name: ' ' })).toEqual({
      ok: false,
      code: 'required',
    });
    expect(parseContactInput({ ...valid, email: '' })).toEqual({
      ok: false,
      code: 'required',
    });
    expect(parseContactInput({ ...valid, message: '\n  ' })).toEqual({
      ok: false,
      code: 'required',
    });
  });

  it('rejects malformed email addresses', () => {
    for (const email of ['mehedi', 'mehedi@', '@example.com', 'a b@example.com']) {
      expect(parseContactInput({ ...valid, email })).toEqual({
        ok: false,
        code: 'invalidEmail',
      });
    }
  });

  it('rejects oversized fields', () => {
    expect(parseContactInput({ ...valid, name: 'x'.repeat(101) })).toEqual({
      ok: false,
      code: 'tooLong',
    });
    expect(parseContactInput({ ...valid, message: 'x'.repeat(5001) })).toEqual({
      ok: false,
      code: 'tooLong',
    });
  });

  it('folds line breaks out of headers and rejects a filled honeypot', () => {
    const result = parseContactInput({
      ...valid,
      name: 'Mehedi\nBcc: victim@example.com',
      website: 'https://spam.example',
    });
    expect(result).toEqual({ ok: false, code: 'spam' });

    const clean = parseContactInput({
      ...valid,
      subject: 'Hello\r\nBcc: victim@example.com',
    });
    expect(clean.ok).toBe(true);
    if (clean.ok) {
      expect(clean.message.subject).toBe('Hello Bcc: victim@example.com');
    }
  });

  it('handles non-object input without throwing', () => {
    expect(parseContactInput(null)).toEqual({ ok: false, code: 'required' });
    expect(parseContactInput('hello')).toEqual({ ok: false, code: 'required' });
  });
});

describe('contact email payload', () => {
  const message: ContactMessage = {
    name: 'M <script>',
    email: 'person@example.com',
    subject: 'A question',
    message: 'First line\nSecond line\n\n<b>Not bold</b>',
  };

  it('prefixes the subject and keeps the plain-text body', () => {
    const email = buildContactEmail(message);
    expect(email.subject).toBe('[FilePolish] A question');
    expect(email.text).toBe(
      'First line\nSecond line\n\n<b>Not bold</b>\n\n— M <script> <person@example.com>',
    );
  });

  it('escapes every user-controlled HTML value', () => {
    const email = buildContactEmail(message);
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<b>Not bold</b>');
    expect(email.html).toContain('&lt;b&gt;Not bold&lt;/b&gt;');
    expect(email.html).toContain('M &lt;script&gt;');
  });

  it('escapes quotes and ampersands', () => {
    expect(escapeHtml(`Tom & "Jerry" <x>`)).toBe('Tom &amp; &quot;Jerry&quot; &lt;x&gt;');
  });

  it('falls back to the sender name in the subject', () => {
    expect(buildContactEmail({ ...message, subject: '' }).subject).toBe(
      '[FilePolish] Message from M <script>',
    );
  });
});

describe('recipient parsing', () => {
  it('accepts commas, semicolons and whitespace', () => {
    expect(parseRecipients(' one@example.com, two@example.com;three@example.com ')).toEqual([
      'one@example.com',
      'two@example.com',
      'three@example.com',
    ]);
  });

  it('returns an empty list for missing configuration', () => {
    expect(parseRecipients(undefined)).toEqual([]);
  });
});
