import {
  getAiToolConfig,
  isAiLanguage,
  isAiLength,
  isAiTargetLanguage,
  isAiTone,
  isAiToolSlug,
  type AiRequest,
} from './types';

export type AiParseError = 'consent' | 'invalidInput' | 'tooLong' | 'unsupported';

export type AiParseResult = { ok: true; request: AiRequest } | { ok: false; code: AiParseError };

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function singleLine(value: string, limit: number): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, limit);
}

/**
 * Validates an AI request. Unknown slugs and options are rejected rather than
 * silently downgraded, so the provider only ever receives a configured task.
 */
export function parseAiRequest(value: unknown): AiParseResult {
  const record = asRecord(value);
  if (!record) return { ok: false, code: 'invalidInput' };
  if (record.consent !== true) return { ok: false, code: 'consent' };

  const slug = asString(record.slug);
  if (!isAiToolSlug(slug)) return { ok: false, code: 'unsupported' };

  const config = getAiToolConfig(slug);
  if (!config) return { ok: false, code: 'unsupported' };

  const text = asString(record.text).trim();
  if (!text) return { ok: false, code: 'invalidInput' };
  if (text.length > config.inputLimit) return { ok: false, code: 'tooLong' };

  const language = record.language ?? 'en';
  if (!isAiLanguage(language)) return { ok: false, code: 'invalidInput' };

  const tone = record.tone ?? config.defaultTone;
  if (!isAiTone(tone)) return { ok: false, code: 'invalidInput' };

  const length = record.length ?? config.defaultLength;
  if (!isAiLength(length)) return { ok: false, code: 'invalidInput' };

  const targetLanguage = record.targetLanguage ?? 'bn';
  if (!isAiTargetLanguage(targetLanguage)) return { ok: false, code: 'invalidInput' };

  const audience = singleLine(asString(record.audience), 200);

  return {
    ok: true,
    request: {
      slug,
      consent: true,
      text,
      language,
      tone,
      length,
      audience,
      targetLanguage,
    },
  };
}
