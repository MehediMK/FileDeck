import { describe, expect, it } from 'vitest';
import { buildMailtoUrl } from '@/lib/mailto';

describe('buildMailtoUrl', () => {
  it('encodes the subject and body', () => {
    const url = buildMailtoUrl({
      to: 'hello@example.com',
      subject: 'A question & a bug',
      body: 'Line one\nLine two?',
    });

    expect(url).toBe(
      'mailto:hello%40example.com?subject=A%20question%20%26%20a%20bug&body=Line%20one%0ALine%20two%3F',
    );
  });

  it('trims the recipient', () => {
    expect(buildMailtoUrl({ to: '  a@b.co  ', subject: '', body: '' })).toContain(
      'mailto:a%40b.co',
    );
  });

  it('rejects an empty recipient', () => {
    expect(() => buildMailtoUrl({ to: '   ', subject: 'x', body: 'y' })).toThrow(
      /recipient is required/,
    );
  });

  it('keeps unicode content intact after decoding', () => {
    const url = buildMailtoUrl({ to: 'a@b.co', subject: 'বাংলা', body: 'যুক্তাক্ষর' });
    const query = new URLSearchParams(url.split('?')[1]);

    expect(query.get('subject')).toBe('বাংলা');
    expect(query.get('body')).toBe('যুক্তাক্ষর');
  });
});
