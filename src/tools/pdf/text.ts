export type TextContentItem = { str?: string; hasEOL?: boolean };

const SPACE = ' ';

/**
 * Joins PDF.js text items while preserving line breaks. PDF.js gives positioned
 * fragments rather than words, so this keeps the original spacing where it is
 * available and falls back to a single space between fragments.
 */
export function collectPageText(items: readonly TextContentItem[]): string {
  let text = '';

  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const value = item.str;
    if (value) {
      if (text && !text.endsWith('\n') && !text.endsWith(SPACE) && !value.startsWith(SPACE)) {
        text += SPACE;
      }
      text += value;
    }
    if (item.hasEOL) text += '\n';
  }

  return text.replace(/[ \t]+\n/g, '\n').trimEnd();
}

export function joinPageTexts(pages: readonly string[]): string {
  return pages
    .map((page) => page.trimEnd())
    .filter((page) => page.length > 0)
    .join('\n\n');
}
