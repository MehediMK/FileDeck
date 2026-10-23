/**
 * Shared contract for the AI tools. The same limits are enforced in the
 * browser and in `/api/ai`; the server never trusts the client.
 */

export const AI_MAX_INPUT_CHARS = 40_000;
export const AI_MAX_PDF_PAGES = 80;
export const AI_MAX_OUTPUT_TOKENS = 1_600;
export const AI_CONSENT_KEY = 'filepolish-ai-consent';
export const AI_CONSENT_VERSION = 'ai-text-v1';

export const AI_TONES = [
  'neutral',
  'formal',
  'friendly',
  'confident',
  'persuasive',
  'simple',
] as const;
export type AiTone = (typeof AI_TONES)[number];

export const AI_LENGTHS = ['short', 'medium', 'long'] as const;
export type AiLength = (typeof AI_LENGTHS)[number];

export const AI_LANGUAGES = ['en', 'bn'] as const;
export type AiLanguage = (typeof AI_LANGUAGES)[number];

export const AI_TARGET_LANGUAGES = ['en', 'bn', 'hi', 'ar', 'es', 'fr', 'de', 'zh', 'ja'] as const;
export type AiTargetLanguage = (typeof AI_TARGET_LANGUAGES)[number];

export type AiToolKind = 'write' | 'pdf-summarise' | 'pdf-translate';

export type AiToolConfig = {
  slug: string;
  kind: AiToolKind;
  showTone: boolean;
  showLength: boolean;
  showAudience: boolean;
  defaultTone: AiTone;
  defaultLength: AiLength;
  /** Bounded per task, because translation needs a larger output budget. */
  inputLimit: number;
};

const writing = (
  slug: string,
  options: Partial<Omit<AiToolConfig, 'slug' | 'kind'>> = {},
): AiToolConfig => ({
  slug,
  kind: 'write',
  showTone: true,
  showLength: true,
  showAudience: true,
  defaultTone: 'neutral',
  defaultLength: 'medium',
  inputLimit: AI_MAX_INPUT_CHARS,
  ...options,
});

export const AI_TOOL_CONFIGS = [
  writing('paragraph-writer'),
  writing('essay-writer', { defaultLength: 'long' }),
  writing('article-writer', { defaultLength: 'long' }),
  writing('text-completion', { showLength: false, showAudience: false }),
  writing('story-writer', { defaultLength: 'long' }),
  writing('email-writer', { defaultTone: 'formal' }),
  writing('rewrite', { showAudience: false }),
  writing('grammar-fix', {
    showTone: false,
    showLength: false,
    showAudience: false,
  }),
  writing('improve-writing', { showLength: false, showAudience: false }),
  writing('humanise', {
    showTone: false,
    showLength: false,
    showAudience: false,
  }),
  writing('summarise', {
    showTone: false,
    showAudience: false,
    defaultLength: 'short',
  }),
  writing('change-tone', { showAudience: false }),
  writing('outline', { showTone: false, showLength: false }),
  writing('idea-generator', { showTone: false, showLength: false }),
  writing('instagram-caption', { defaultTone: 'friendly', defaultLength: 'short' }),
  writing('linkedin-post', { defaultTone: 'confident' }),
  writing('headline-writer', { showLength: false }),
  writing('faq-generator', { showTone: false }),
  writing('business-name', { showTone: false, showLength: false }),
  writing('video-script', { defaultTone: 'friendly', defaultLength: 'long' }),
  writing('product-description', { defaultTone: 'persuasive' }),
  {
    slug: 'pdf-summarise',
    kind: 'pdf-summarise',
    showTone: false,
    showLength: true,
    showAudience: false,
    defaultTone: 'neutral',
    defaultLength: 'medium',
    inputLimit: AI_MAX_INPUT_CHARS,
  },
  {
    slug: 'pdf-translate',
    kind: 'pdf-translate',
    showTone: false,
    showLength: false,
    showAudience: false,
    defaultTone: 'neutral',
    defaultLength: 'medium',
    inputLimit: 12_000,
  },
] as const satisfies readonly AiToolConfig[];

export type AiToolSlug = (typeof AI_TOOL_CONFIGS)[number]['slug'];

export function isAiToolSlug(value: string): value is AiToolSlug {
  return AI_TOOL_CONFIGS.some((config) => config.slug === value);
}

export function getAiToolConfig(slug: string): AiToolConfig | undefined {
  return AI_TOOL_CONFIGS.find((config) => config.slug === slug);
}

export function isAiTone(value: unknown): value is AiTone {
  return typeof value === 'string' && (AI_TONES as readonly string[]).includes(value);
}

export function isAiLength(value: unknown): value is AiLength {
  return typeof value === 'string' && (AI_LENGTHS as readonly string[]).includes(value);
}

export function isAiLanguage(value: unknown): value is AiLanguage {
  return typeof value === 'string' && (AI_LANGUAGES as readonly string[]).includes(value);
}

export function isAiTargetLanguage(value: unknown): value is AiTargetLanguage {
  return typeof value === 'string' && (AI_TARGET_LANGUAGES as readonly string[]).includes(value);
}

export type AiRequest = {
  slug: AiToolSlug;
  consent: true;
  text: string;
  language: AiLanguage;
  tone: AiTone;
  length: AiLength;
  audience: string;
  targetLanguage: AiTargetLanguage;
};

export type AiErrorCode =
  | 'consent'
  | 'invalidInput'
  | 'tooLong'
  | 'rateLimited'
  | 'quota'
  | 'timeout'
  | 'unavailable'
  | 'forbidden'
  | 'failed';

/** SSE frames emitted by `/api/ai`. */
export type AiStreamEvent =
  { type: 'delta'; text: string } | { type: 'done' } | { type: 'error'; code: AiErrorCode };
