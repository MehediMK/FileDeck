export type WordCountResult = {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
};

export type WordCountOptions = {
  words: boolean;
  characters: boolean;
  charactersNoSpaces: boolean;
  sentences: boolean;
  paragraphs: boolean;
};

export const defaultWordCountOptions: WordCountOptions = {
  words: true,
  characters: true,
  charactersNoSpaces: false,
  sentences: true,
  paragraphs: true,
};

/**
 * Single pass, code-point aware. Counting code points avoids splitting emoji
 * and Bengali signs that use surrogate pairs in UTF-16.
 *
 * Sentences end at `.`, `!`, `?` or the Bengali danda (`।`). Text without any
 * sentence punctuation counts as one sentence. Paragraphs are separated by
 * one or more line breaks.
 */
export function analyzeText(text: string): WordCountResult {
  const trimmed = text.trim();

  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
    };
  }

  let characters = 0;
  let charactersNoSpaces = 0;
  for (const character of text) {
    characters += 1;
    if (!/\s/u.test(character)) charactersNoSpaces += 1;
  }

  const words = trimmed.split(/\s+/u).length;
  const sentenceMatches = trimmed.match(/[.!?।]+(?=\s|$)/gu);
  const sentences = sentenceMatches?.length ?? 1;
  const paragraphs = trimmed.split(/\n+/u).filter((block) => block.trim()).length;

  return { words, characters, charactersNoSpaces, sentences, paragraphs };
}

/** 200 words per minute; at least one minute for any non-empty text. */
export function readingMinutes(words: number): number {
  return words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
}

export type WordCountLabelSet = {
  heading: string;
  file: string;
  generated: string;
  words: string;
  characters: string;
  charactersNoSpaces: string;
  sentences: string;
  paragraphs: string;
  readingTime: string;
  minutes: (minutes: number) => string;
  note: string;
};

export function formatWordCountReport({
  result,
  options,
  fileName,
  generatedAt,
  labels,
}: {
  result: WordCountResult;
  options: WordCountOptions;
  fileName: string;
  generatedAt: string;
  labels: WordCountLabelSet;
}): string {
  const lines = [
    labels.heading,
    '',
    `${labels.file}: ${fileName}`,
    `${labels.generated}: ${generatedAt}`,
    '',
  ];

  if (options.words) lines.push(`${labels.words}: ${result.words}`);
  if (options.characters) lines.push(`${labels.characters}: ${result.characters}`);
  if (options.charactersNoSpaces)
    lines.push(`${labels.charactersNoSpaces}: ${result.charactersNoSpaces}`);
  if (options.sentences) lines.push(`${labels.sentences}: ${result.sentences}`);
  if (options.paragraphs) lines.push(`${labels.paragraphs}: ${result.paragraphs}`);
  if (options.words) {
    lines.push(`${labels.readingTime}: ${labels.minutes(readingMinutes(result.words))}`);
  }

  lines.push('', labels.note);
  return lines.join('\n');
}

export function selectedCounts(
  result: WordCountResult,
  options: WordCountOptions,
): Array<{ key: keyof WordCountResult; value: number }> {
  const entries: Array<{ key: keyof WordCountResult; value: number }> = [];
  if (options.words) entries.push({ key: 'words', value: result.words });
  if (options.characters) entries.push({ key: 'characters', value: result.characters });
  if (options.charactersNoSpaces)
    entries.push({ key: 'charactersNoSpaces', value: result.charactersNoSpaces });
  if (options.sentences) entries.push({ key: 'sentences', value: result.sentences });
  if (options.paragraphs) entries.push({ key: 'paragraphs', value: result.paragraphs });
  return entries;
}
