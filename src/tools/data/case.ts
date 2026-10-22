import { ToolError } from '@/tools/tool-error';

export type CaseMode =
  'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'pascal' | 'snake' | 'kebab' | 'constant';

export type CaseOptions = { mode: CaseMode };

export const DEFAULT_CASE_OPTIONS: CaseOptions = { mode: 'sentence' };

export function changeCase(text: string, options: CaseOptions = DEFAULT_CASE_OPTIONS): string {
  if (!text) throw new ToolError('empty');

  switch (options.mode) {
    case 'upper':
      return text.toLocaleUpperCase();
    case 'lower':
      return text.toLocaleLowerCase();
    case 'sentence':
      return toSentenceCase(text);
    case 'title':
      return toTitleCase(text);
    case 'camel':
      return toCamelCase(text, false);
    case 'pascal':
      return toCamelCase(text, true);
    case 'snake':
      return splitWords(text)
        .map((word) => word.toLocaleLowerCase())
        .join('_');
    case 'kebab':
      return splitWords(text)
        .map((word) => word.toLocaleLowerCase())
        .join('-');
    case 'constant':
      return splitWords(text)
        .map((word) => word.toLocaleUpperCase())
        .join('_');
    default:
      return text;
  }
}

function toSentenceCase(text: string): string {
  const lower = text.toLocaleLowerCase();
  return lower.replace(/(^|[.!?।]\s+)(\p{L})/gu, (_match, prefix: string, letter: string) => {
    return `${prefix}${letter.toLocaleUpperCase()}`;
  });
}

function toTitleCase(text: string): string {
  return text.replace(/\p{L}[\p{L}\p{M}'’]*/gu, (word) => capitalize(word));
}

function toCamelCase(text: string, pascal: boolean): string {
  const words = splitWords(text);
  if (words.length === 0) return '';
  return words
    .map((word, index) => {
      const lower = word.toLocaleLowerCase();
      if (!pascal && index === 0) return lower;
      return capitalize(lower);
    })
    .join('');
}

function capitalize(word: string): string {
  if (!word) return word;
  const first = Array.from(word)[0] ?? '';
  return `${first.toLocaleUpperCase()}${word.slice(first.length).toLocaleLowerCase()}`;
}

function splitWords(text: string): string[] {
  const spaced = text
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2');
  return spaced.match(/[\p{L}\p{N}]+/gu) ?? [];
}
