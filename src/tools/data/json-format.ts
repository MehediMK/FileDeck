import { ToolError } from '@/tools/tool-error';
import { JsonSyntaxError, parseJson } from './json-parse';

export type JsonFormatMode = 'pretty' | 'minify';
export type JsonIndent = 2 | 4;

export type JsonFormatOptions = {
  mode: JsonFormatMode;
  indent: JsonIndent;
  sortKeys: boolean;
};

export const DEFAULT_JSON_FORMAT_OPTIONS: JsonFormatOptions = {
  mode: 'pretty',
  indent: 2,
  sortKeys: false,
};

export function formatJson(
  text: string,
  options: JsonFormatOptions = DEFAULT_JSON_FORMAT_OPTIONS,
): string {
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

  const value = options.sortKeys ? sortValue(parsed) : parsed;
  if (options.mode === 'minify') return JSON.stringify(value);
  return `${JSON.stringify(value, null, options.indent)}\n`;
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const target: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(source).sort()) target[key] = sortValue(source[key]);
    return target;
  }
  return value;
}
