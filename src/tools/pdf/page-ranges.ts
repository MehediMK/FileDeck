import { ToolError } from '@/tools/tool-error';

const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

function normalizeDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
}

function tokenize(input: string): string[] {
  return normalizeDigits(input)
    .replace(/[–—]/g, '-')
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Turns "1-3, 5" into [1, 2, 3, 5]. Order follows the input. */
export function parsePageSelection(input: string, pageCount: number): number[] {
  if (pageCount < 1) throw new ToolError('noPages');
  const tokens = tokenize(input);
  if (tokens.length === 0) throw new ToolError('invalidRange');

  const pages: number[] = [];
  const seen = new Set<number>();

  for (const token of tokens) {
    const match = /^(\d+)(?:\s*-\s*(\d*))?$/.exec(token);
    if (!match) throw new ToolError('invalidRange');

    const start = Number(match[1]);
    const end = match[2] === undefined || match[2] === '' ? start : Number(match[2]);
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 1 ||
      end < start ||
      end > pageCount
    ) {
      throw new ToolError('invalidRange');
    }

    for (let page = start; page <= end; page += 1) {
      if (!seen.has(page)) {
        seen.add(page);
        pages.push(page);
      }
    }
  }

  if (pages.length === 0) throw new ToolError('invalidRange');
  return pages;
}

/** Each comma-separated group becomes one output document. */
export function parseRangeGroups(input: string, pageCount: number): number[][] {
  const groups = tokenize(input).map((token) => parsePageSelection(token, pageCount));
  if (groups.length === 0) throw new ToolError('invalidRange');
  return groups;
}

/** A page order may omit pages (that deletes them) but not repeat or invent one. */
export function parsePageOrder(input: string, pageCount: number): number[] {
  if (pageCount < 1) throw new ToolError('noPages');
  const tokens = normalizeDigits(input)
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) throw new ToolError('invalidOrder');

  const seen = new Set<number>();
  const order: number[] = [];

  for (const token of tokens) {
    if (!/^\d+$/.test(token)) throw new ToolError('invalidOrder');
    const page = Number(token);
    if (!Number.isSafeInteger(page) || page < 1 || page > pageCount || seen.has(page)) {
      throw new ToolError('invalidOrder');
    }
    seen.add(page);
    order.push(page);
  }

  return order;
}

export function allPages(pageCount: number): number[] {
  return Array.from({ length: Math.max(0, pageCount) }, (_, index) => index + 1);
}

export function formatPageList(pages: readonly number[]): string {
  return pages.join(', ');
}

/** Compact display such as "1–3, 5". */
export function formatPageRanges(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  if (sorted.length === 0) return '';

  const parts: string[] = [];
  const first = sorted[0];
  if (first === undefined) return '';
  let start = first;
  let previous = first;

  for (let index = 1; index <= sorted.length; index += 1) {
    const page = sorted[index];
    if (page !== undefined && page === previous + 1) {
      previous = page;
      continue;
    }
    parts.push(start === previous ? String(start) : `${start}–${previous}`);
    if (page !== undefined) {
      start = page;
      previous = page;
    }
  }

  return parts.join(', ');
}

export function pageSelectionError(input: string, pageCount: number): boolean {
  try {
    parsePageSelection(input, pageCount);
    return false;
  } catch {
    return true;
  }
}
