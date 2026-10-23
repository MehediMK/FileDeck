/** Simple deterministic Latin placeholder text generator. */

export const DEFAULT_LOREM_OPTIONS = {
  paragraphs: 3,
  sentencesPerParagraph: 4,
  startWithLorem: true,
};

export type LoremOptions = typeof DEFAULT_LOREM_OPTIONS;

const WORDS = [
  'lorem',
  'ipsum',
  'dolor',
  'sit',
  'amet',
  'consectetur',
  'adipiscing',
  'elit',
  'sed',
  'do',
  'eiusmod',
  'tempor',
  'incididunt',
  'ut',
  'labore',
  'et',
  'dolore',
  'magna',
  'aliqua',
  'enim',
  'ad',
  'minim',
  'veniam',
  'quis',
  'nostrud',
  'exercitation',
  'ullamco',
  'laboris',
  'nisi',
  'commodo',
  'consequat',
  'duis',
  'aute',
  'irure',
] as const;

const OPENING = ['Lorem ipsum dolor sit amet, consectetur adipiscing elit.'] as const;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function sentence(random: () => number, words: number, capitalise: boolean): string {
  const parts: string[] = [];
  for (let index = 0; index < words; index += 1) {
    const pick = WORDS[Math.floor(random() * WORDS.length)] ?? 'ipsum';
    parts.push(pick);
  }
  const body = parts.join(' ');
  const text = `${body}.`;
  return capitalise ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** Builds the placeholder text. Input counts are clamped to safe bounds. */
export function generateLorem(options: LoremOptions = DEFAULT_LOREM_OPTIONS): string {
  const paragraphs = Math.min(20, Math.max(1, Math.floor(options.paragraphs)));
  const sentenceCount = Math.min(12, Math.max(1, Math.floor(options.sentencesPerParagraph)));
  const random = mulberry32(20260710);

  const blocks: string[] = [];
  for (let index = 0; index < paragraphs; index += 1) {
    if (index === 0 && options.startWithLorem) {
      blocks.push(OPENING[0]);
      continue;
    }
    const sentences: string[] = [];
    for (let position = 0; position < sentenceCount; position += 1) {
      sentences.push(sentence(random, 6 + Math.floor(random() * 8), position === 0));
    }
    blocks.push(sentences.join(' '));
  }
  return blocks.join('\n\n');
}
