import { describe, expect, it } from 'vitest';
import {
  analyzeText,
  defaultWordCountOptions,
  formatWordCountReport,
  readingMinutes,
  selectedCounts,
  type WordCountLabelSet,
} from '@/tools/word-count/logic';

const labels: WordCountLabelSet = {
  heading: 'Word count',
  file: 'File',
  generated: 'Generated',
  words: 'Words',
  characters: 'Characters',
  charactersNoSpaces: 'Characters without spaces',
  sentences: 'Sentences',
  paragraphs: 'Paragraphs',
  readingTime: 'Estimated reading time',
  minutes: (minutes) => `${minutes} min`,
  note: 'Counted locally.',
};

describe('analyzeText', () => {
  it('returns zeroes for whitespace-only input', () => {
    expect(analyzeText('   \n\t ')).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
    });
  });

  it('counts English words, sentences, characters and paragraphs', () => {
    const text = 'One two three. Four five.';
    const result = analyzeText(text);

    expect(result.words).toBe(5);
    expect(result.sentences).toBe(2);
    expect(result.paragraphs).toBe(1);
    expect(result.characters).toBe([...text].length);
    expect(result.charactersNoSpaces).toBe(text.replace(/\s/g, '').length);
  });

  it('counts Bengali text and the danda as a sentence end', () => {
    const text = 'আমি বাংলায় লিখি। তুমি পড়ো।';
    const result = analyzeText(text);

    expect(result.words).toBe(5);
    expect(result.sentences).toBe(2);
    expect(result.paragraphs).toBe(1);
    expect(result.characters).toBe([...text].length);
  });

  it('counts newline-separated paragraphs', () => {
    expect(analyzeText('First line\nSecond line\n\nThird line').paragraphs).toBe(3);
  });

  it('treats unpunctuated text as one sentence', () => {
    expect(analyzeText('A short note without punctuation').sentences).toBe(1);
  });

  it('counts code points rather than UTF-16 units', () => {
    const text = 'a😀b';
    expect(analyzeText(text).characters).toBe(3);
    expect(analyzeText(text).charactersNoSpaces).toBe(3);
  });
});

describe('reading time', () => {
  it('rounds up at 200 words per minute', () => {
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(1)).toBe(1);
    expect(readingMinutes(200)).toBe(1);
    expect(readingMinutes(201)).toBe(2);
  });
});

describe('report helpers', () => {
  const result = {
    words: 5,
    characters: 24,
    charactersNoSpaces: 20,
    sentences: 2,
    paragraphs: 1,
  };

  it('only includes selected counts', () => {
    const counts = selectedCounts(result, {
      ...defaultWordCountOptions,
      characters: false,
      sentences: false,
    });
    expect(counts.map((entry) => entry.key)).toEqual(['words', 'paragraphs']);
  });

  it('builds a readable report with the note and reading time', () => {
    const report = formatWordCountReport({
      result,
      options: defaultWordCountOptions,
      fileName: 'notes.txt',
      generatedAt: '22 Oct 2026, 10:00',
      labels,
    });

    expect(report).toContain('File: notes.txt');
    expect(report).toContain('Words: 5');
    expect(report).toContain('Estimated reading time: 1 min');
    expect(report).toContain('Counted locally.');
    expect(report).not.toContain('Characters without spaces');
  });
});
