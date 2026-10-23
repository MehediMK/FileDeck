/** Excel workbook conversion (CSV ↔ XLSX), executed inside the data worker. */

import { ToolError } from '@/tools/tool-error';
import { parseCsv } from './csv';

export type ExcelCell = string | number | boolean | null;

/** Cheap availability probe used by validation before the big module loads. */
export const EXCEL_MAX_ROWS = 200_000;
export const EXCEL_MAX_COLUMNS = 512;
export const EXCEL_MAX_BYTES = 50 * 1024 * 1024;

function csvEscape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function cellToText(value: ExcelCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') {
    // Avoid 1e+21 style formatting for values spreadsheets wrote normally.
    const text = Number.isFinite(value) ? value.toString() : '';
    return text.replace(/e\+?/i, (match) => match);
  }
  return value;
}

function isDateTime(value: unknown): value is { result: number | string } {
  return typeof value === 'object' && value !== null && 'result' in (value as object);
}

type ExcelRow = ExcelCell[];

/** Converts CSV text into an XLSX workbook saved as bytes. */
export async function csvToExcel(
  text: string,
  delimiter: ',' | '\t' | ';' | '|',
  name: string,
): Promise<Uint8Array> {
  const grid = parseCsv(text, delimiter);
  if (grid.length === 0) throw new ToolError('emptyOutput');
  if (grid.length > EXCEL_MAX_ROWS) throw new ToolError('tooManyOutputs');
  if (grid.some((row) => row.length > EXCEL_MAX_COLUMNS)) throw new ToolError('tooManyOutputs');

  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet('Data');
  for (const row of grid) {
    const cells: ExcelRow = row.map((cell) => {
      const value = cell ?? '';
      if (/^-?\d+(\.\d+)?$/.test(value) && value.length <= 15 && !/^0\d/.test(value)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric;
      }
      return value;
    });
    sheet.addRow(cells);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  void name;
  return new Uint8Array(buffer);
}

/** Loads an XLSX workbook and returns the first worksheet as CSV text. */
export async function excelToCsv(
  bytes: Uint8Array,
  options: { sheetIndex: number; delimiter: ',' | '\t' | ';' | '|'; includeHeader: boolean },
): Promise<{ text: string; sheets: string[]; usedSheet: string }> {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError('invalidInput');
  }

  const sheets = workbook.worksheets.map((sheet) => sheet.name);
  if (sheets.length === 0) throw new ToolError('emptyOutput');
  const sheet = workbook.worksheets[options.sheetIndex] ?? workbook.worksheets[0];
  if (!sheet) throw new ToolError('emptyOutput');
  const lines: string[] = [];

  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values: ExcelCell[] = [];
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const raw = cell.value;
      if (isDateTime(raw) && raw.result !== undefined && raw.result !== null) {
        const text =
          typeof raw.result === 'number' ? new Date(raw.result).toISOString() : String(raw.result);
        for (let index = values.length + 1; index < colNumber; index += 1) values.push('');
        values.push(text);
        return;
      }
      if (raw !== null && typeof raw === 'object' && !(raw instanceof Date)) {
        const value = raw as { text?: unknown; result?: unknown; richText?: { text: string }[] };
        const text =
          typeof value.text === 'string'
            ? value.text
            : typeof value.result === 'string' || typeof value.result === 'number'
              ? String(value.result)
              : Array.isArray(value.richText)
                ? value.richText.map((part) => part.text).join('')
                : '';
        for (let index = values.length + 1; index < colNumber; index += 1) values.push('');
        values.push(text);
        return;
      }
      if (raw instanceof Date) {
        for (let index = values.length + 1; index < colNumber; index += 1) values.push('');
        values.push(raw.toISOString());
        return;
      }
      for (let index = values.length + 1; index < colNumber; index += 1) values.push('');
      values.push(raw as ExcelCell);
    });
    if (values.length === 0) return;
    lines.push(values.map((value) => csvEscape(cellToText(value))).join(options.delimiter));
  });

  const body = options.includeHeader ? lines : lines.slice(1);
  if (lines.length === 0) throw new ToolError('emptyOutput');
  return { text: `${body.join('\n')}\n`, sheets, usedSheet: sheet.name };
}

/** Reads only the sheet names so the UI can list them before conversion. */
export async function listExcelSheets(bytes: Uint8Array): Promise<string[]> {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new ToolError('invalidInput');
  }
  const names = workbook.worksheets.map((sheet) => sheet.name);
  if (names.length === 0) throw new ToolError('emptyOutput');
  return names;
}
