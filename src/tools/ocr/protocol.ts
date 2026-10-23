import type { ToolErrorCode } from '@/tools/tool-error';

export type OcrLanguage = 'eng' | 'ben' | 'eng+ben';

export type OcrWorkerInput = { name: string; bytes: ArrayBuffer; mime: string };

export type OcrWorkerRequest = {
  type: 'recognize';
  images: OcrWorkerInput[];
  language: OcrLanguage;
};

export type OcrWorkerResponse =
  | { type: 'progress'; page: number; value: number }
  | { type: 'text'; name: string; text: string; confidence: number }
  | { type: 'error'; code: ToolErrorCode };

export const OCR_PAGE_LIMIT = 100;
