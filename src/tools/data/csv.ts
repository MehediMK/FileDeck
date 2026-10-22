import { ToolError } from '@/tools/tool-error';
import { JsonSyntaxError, parseJson } from './json-parse';

export type CsvDelimiter = ',' | '\t' | ';' | '|';
export type CsvDelimiterChoice = CsvDelimiter | 'auto';

export type CsvToJsonOptions = {
  delimiter: CsvDelimiterChoice;
  headerRow: boolean;
  detectTypes: boolean;
};

export type JsonToCsvOptions = {
  delimiter: CsvDelimiter;
  headerRow: boolean;
};

export const DEFAULT_CSV_TO_JSON: CsvToJsonOptions = {
  delimiter: 'auto',
  headerRow: true,
  detectTypes: true,
};

export const DEFAULT_JSON_TO_CSV: JsonToCsvOptions = {
  delimiter: ',',
  headerRow: true,
};

/** Guesses a delimiter by counting the usual candidates outside quoted fields. */
export function detectDelimiter(text: string): CsvDelimiter {
  const candidates: CsvDelimiter[] = [',', '\t', ';', '|'];
  const counts = new Map<CsvDelimiter, number>(candidates.map((item) => [item, 0]));
  let quoted = false;
  let lines = 0;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (!quoted && (char === '\n' || char === '\r')) {
      lines += 1;
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      if (lines >= 10) break;
      continue;
    }
    if (!quoted && char && counts.has(char as CsvDelimiter)) {
      const key = char as CsvDelimiter;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  let best: CsvDelimiter = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = counts.get(candidate) ?? 0;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/**
 * A small RFC-4180-style parser: quoted cells, escaped quotes, embedded
 * newlines and UTF-8 BOMs. It deliberately refuses an unterminated quote
 * instead of guessing, because silent corruption is worse than an error.
 */
export function parseCsv(text: string, delimiter: CsvDelimiter = ','): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  if (!source) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (closedQuote && char !== delimiter && char !== '\n' && char !== '\r') {
      // Some spreadsheets leave stray characters after a closing quote. Treat
      // them as content rather than dropping data.
      cell += char;
      continue;
    }

    if (char === '"' && cell.length === 0) {
      quoted = true;
      closedQuote = false;
      continue;
    }
    if (char === delimiter) {
      row.push(cell);
      cell = '';
      closedQuote = false;
      continue;
    }
    if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      closedQuote = false;
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      continue;
    }
    cell += char;
  }

  if (quoted) throw new ToolError('invalidCsv', 'Unterminated quoted field');
  row.push(cell);
  rows.push(row);

  // A final line break is a terminator, not an extra empty record.
  if ((source.endsWith('\n') || source.endsWith('\r')) && rows.length > 1) {
    const last = rows[rows.length - 1];
    if (last?.length === 1 && last[0] === '') rows.pop();
  }

  return rows;
}

export function csvToJson(text: string, options: CsvToJsonOptions = DEFAULT_CSV_TO_JSON): string {
  const delimiter = options.delimiter === 'auto' ? detectDelimiter(text) : options.delimiter;
  const rows = parseCsv(text, delimiter);
  if (rows.length === 0) throw new ToolError('empty');

  const width = Math.max(...rows.map((row) => row.length));
  if (width === 0) throw new ToolError('empty');

  const headers = options.headerRow
    ? uniqueHeaders(
        (rows[0] ?? []).map((value, index) => value.trim() || `column_${index + 1}`),
        width,
      )
    : Array.from({ length: width }, (_, index) => `column_${index + 1}`);

  const dataRows = options.headerRow ? rows.slice(1) : rows;
  const result = dataRows.map((row) => {
    const record: Record<string, unknown> = {};
    for (let index = 0; index < headers.length; index += 1) {
      const key = headers[index] ?? `column_${index + 1}`;
      const value = row[index] ?? '';
      record[key] = options.detectTypes ? detectValue(value) : value;
    }
    return record;
  });

  return `${JSON.stringify(result, null, 2)}\n`;
}

function uniqueHeaders(values: string[], width: number): string[] {
  const headers = [...values];
  while (headers.length < width) headers.push(`column_${headers.length + 1}`);

  const seen = new Map<string, number>();
  return headers.map((value, index) => {
    const base = value.trim() || `column_${index + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

function detectValue(value: string): string | number | boolean | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  // Keep leading zeroes (phone numbers, postal codes, IDs) as text.
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(trimmed)) {
    const number = Number(trimmed);
    if (Number.isFinite(number) && Number.isSafeInteger(number)) return number;
    if (Number.isFinite(number) && !Number.isInteger(number)) return number;
  }
  return value;
}

export function jsonToCsv(text: string, options: JsonToCsvOptions = DEFAULT_JSON_TO_CSV): string {
  let parsed: unknown;
  try {
    parsed = parseJson(text);
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      throw new ToolError(
        'invalidJson',
        `Invalid JSON at line ${error.line}, column ${error.column}`,
      );
    }
    throw new ToolError('invalidJson', error instanceof Error ? error.message : undefined);
  }

  if (!Array.isArray(parsed)) {
    throw new ToolError('invalidJson', 'Expected a JSON array');
  }
  if (parsed.length === 0) throw new ToolError('emptyOutput');

  const rows = parsed.map((item): Record<string, unknown> => {
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      return item as Record<string, unknown>;
    }
    return { value: item };
  });

  const headers: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  if (headers.length === 0) {
    headers.push('value');
  }

  const lines: string[] = [];
  if (options.headerRow) {
    lines.push(
      headers.map((header) => escapeCsv(header, options.delimiter)).join(options.delimiter),
    );
  }
  for (const row of rows) {
    lines.push(
      headers
        .map((header) => {
          const value = row[header];
          const textValue =
            value === undefined || value === null
              ? ''
              : typeof value === 'string'
                ? value
                : JSON.stringify(value);
          return escapeCsv(textValue, options.delimiter);
        })
        .join(options.delimiter),
    );
  }

  return `${lines.join('\n')}\n`;
}

function escapeCsv(value: string, delimiter: CsvDelimiter): string {
  if (
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
