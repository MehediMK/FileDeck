import type { ToolErrorCode } from '@/tools/tool-error';
import type { PdfInfo, PdfOperation } from './operations';

export type PdfWorkerFile = { name: string; bytes: ArrayBuffer };

export type PdfWorkerRequest =
  | { type: 'inspect'; bytes: ArrayBuffer }
  | { type: 'run'; operation: PdfOperation; files: PdfWorkerFile[] };

export type PdfWorkerOutput = { name: string; bytes: ArrayBuffer; mime: string };

export type PdfWorkerResponse =
  | { type: 'progress'; value: number }
  | { type: 'inspection'; info: PdfInfo }
  | { type: 'result'; outputs: PdfWorkerOutput[] }
  | { type: 'error'; code: ToolErrorCode };
