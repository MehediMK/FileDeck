/** Minimal Markdown/text/HTML parsers that share one block model for PDF export. */

import { ToolError } from '@/tools/tool-error';

export const DOC_MAX_INPUT_CHARS = 200_000;
export const DOC_MAX_PAGES = 400;

export type DocBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'number'; text: string }
  | { type: 'code'; text: string }
  | { type: 'quote'; text: string };

export type DocSource = 'markdown' | 'text' | 'html';

function clampInput(text: string): string {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) throw new ToolError('empty');
  if (clean.length > DOC_MAX_INPUT_CHARS) throw new ToolError('tooLarge');
  return clean;
}

/** Strips inline Markdown markers and escapes nothing else (honest subset). */
function cleanInline(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .trim();
}

export function markdownToBlocks(input: string): DocBlock[] {
  const text = clampInput(input);
  const lines = text.split('\n');
  const blocks: DocBlock[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', text: cleanInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };
  const flushCode = () => {
    if (code) {
      if (code.length > 0) blocks.push({ type: 'code', text: code.join('\n') });
      code = null;
    }
  };

  for (const rawLine of lines) {
    if (code !== null) {
      if (/^```/.test(rawLine)) {
        flushCode();
      } else {
        code.push(rawLine);
      }
      continue;
    }
    if (/^```/.test(rawLine)) {
      flushParagraph();
      code = [];
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(rawLine);
    if (heading?.[1] && heading[2] !== undefined) {
      flushParagraph();
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        text: cleanInline(heading[2]),
      });
      continue;
    }
    const bullet = /^[-*+]\s+(.*)$/.exec(rawLine);
    if (bullet?.[1] !== undefined) {
      flushParagraph();
      blocks.push({ type: 'bullet', text: cleanInline(bullet[1]) });
      continue;
    }
    const numbered = /^\d+[.)]\s+(.*)$/.exec(rawLine);
    if (numbered?.[1] !== undefined) {
      flushParagraph();
      blocks.push({ type: 'number', text: cleanInline(numbered[1]) });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(rawLine);
    if (quote?.[1] !== undefined) {
      flushParagraph();
      blocks.push({ type: 'quote', text: cleanInline(quote[1]) });
      continue;
    }
    if (rawLine.trim() === '') {
      flushParagraph();
      continue;
    }
    paragraph.push(rawLine);
  }
  flushParagraph();
  flushCode();
  return blocks;
}

export function textToBlocks(input: string): DocBlock[] {
  const text = clampInput(input);
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => ({ type: 'paragraph', text: paragraph }) satisfies DocBlock);
}

const HTML_BLOCK_TAGS = /^(h[1-6]|p|li|blockquote|pre|div|section|article|br)$/i;

/** Converts a small, structural HTML subset into the shared block model. */
export function htmlToBlocks(input: string): DocBlock[] {
  const text = clampInput(input.replace(/<!--[\s\S]*?-->/g, ' '));
  const blocks: DocBlock[] = [];
  // List handling keeps one block per <li>; everything else paragraph-shaped.
  const tokenPattern = /<\/?\s*([a-z0-9]+)[^>]*>|([^<>]+)/gi;
  // Script/style bodies must not leak into the document text.
  let skipping: string | null = null;
  let paragraph = '';

  const decodeEntities = (value: string) =>
    value
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, ' ')
      .trim();
  const flush = () => {
    const clean = decodeEntities(paragraph);
    if (clean) {
      blocks.push({ type: 'paragraph', text: clean });
      paragraph = '';
    }
  };

  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(text)) !== null) {
    if (skipping) {
      if (
        match[1] !== undefined &&
        match[0].startsWith('</') &&
        match[1].toLowerCase() === skipping
      ) {
        skipping = null;
      }
      continue;
    }
    if (match[1] === undefined) {
      paragraph += match[2] ?? '';
      continue;
    }
    const tag = (match[1] ?? '').toLowerCase();
    const closing =
      text[tokenPattern.lastIndex - match[0].length] === '<' ? match[0].startsWith('</') : false;
    void closing;
    if (/^(script|style)$/i.test(tag) && !match[0].startsWith('</')) {
      skipping = tag;
      paragraph = '';
      continue;
    }
    if (!HTML_BLOCK_TAGS.test(tag)) {
      // Inline tags (b, i, span, a…) disappear; their text stays.
      continue;
    }
    if (tag === 'li') {
      if (/^<\//i.test(match[0])) {
        const clean = decodeEntities(paragraph);
        if (clean) blocks.push({ type: 'bullet', text: clean });
        paragraph = '';
        continue;
      }
      flush();
      continue;
    }
    if (tag === 'br') {
      flush();
      continue;
    }
    // Opening/closing of structural tags: turn current text into block content.
    const isEnd = match[0].startsWith('</');
    if (isEnd) {
      const hLevel = /^h([1-3])$/i.exec(tag);
      const clean = decodeEntities(paragraph);
      if (!clean) {
        continue;
      }
      if (/^pre$/i.test(tag)) {
        blocks.push({ type: 'code', text: clean });
      } else if (hLevel?.[1]) {
        blocks.push({
          type: 'heading',
          level: Number(hLevel[1]) as 1 | 2 | 3,
          text: clean,
        });
      } else if (/^blockquote$/i.test(tag)) {
        blocks.push({ type: 'quote', text: clean });
      } else {
        blocks.push({ type: 'paragraph', text: clean });
      }
      paragraph = '';
    } else {
      flush();
    }
  }
  flush();
  if (blocks.length === 0) throw new ToolError('emptyOutput');
  return blocks;
}

export function blocksToText(blocks: DocBlock[]): string {
  const parts: string[] = [];
  let numberCounter = 0;
  for (const block of blocks) {
    if (block.type !== 'number') numberCounter = 0;
    switch (block.type) {
      case 'heading':
        parts.push(block.text);
        break;
      case 'paragraph':
      case 'quote':
      case 'code':
        parts.push(block.text);
        break;
      case 'bullet':
        parts.push(`• ${block.text}`);
        break;
      case 'number':
        numberCounter += 1;
        parts.push(`${numberCounter}. ${block.text}`);
        break;
    }
  }
  return parts.join('\n\n');
}
