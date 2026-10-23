/** Splits CSV text into fixed-size chunks of data rows. */

import { ToolError } from '@/tools/tool-error';
import { parseCsv } from './csv';

export const DEFAULT_CSV_SPLIT_OPTIONS = {
  rowsPerFile: 500,
  headerRow: true,
};

export type CsvSplitOptions = typeof DEFAULT_CSV_SPLIT_OPTIONS;

export const CSV_SPLIT_MAX_CHUNKS = 200;

/** Splits a parsed grid of rows into chunk descriptors. */
export function splitCsv(
  text: string,
  options: CsvSplitOptions,
  baseName = 'csv',
): {
  rowsTotal: number;
  header: string | null;
  chunks: { name: string; text: string; rows: number }[];
} {
  const perFile = Math.floor(options.rowsPerFile);
  if (perFile < 1) throw new ToolError('invalidInput');

  const grid = parseCsv(text, ',');
  if (grid.length === 0) throw new ToolError('emptyOutput');

  let header: string | null = null;
  let body = grid;
  if (options.headerRow && grid.length > 1) {
    header = (grid[0] ?? []).join(',');
    body = grid.slice(1);
  }
  if (body.length === 0) throw new ToolError('emptyOutput');

  const chunks: { name: string; text: string; rows: number }[] = [];
  for (let index = 0, chunkIndex = 1; index < body.length; index += perFile, chunkIndex += 1) {
    const slice = body.slice(index, index + perFile);
    const lines = slice.map((row) =>
      row
        .map((cell) => {
          const value = cell ?? '';
          return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        })
        .join(','),
    );
    const text = header === null ? `${lines.join('\n')}\n` : `${header}\n${lines.join('\n')}\n`;
    chunks.push({ name: `${baseName}-part-${chunkIndex}.csv`, text, rows: slice.length });
    if (chunks.length > CSV_SPLIT_MAX_CHUNKS) throw new ToolError('tooManyOutputs');
  }
  if (chunks.length === 0) throw new ToolError('emptyOutput');
  return { rowsTotal: body.length, header, chunks };
}
