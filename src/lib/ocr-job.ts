import { ToolError } from '@/tools/tool-error';
import type { OcrLanguage, OcrWorkerRequest, OcrWorkerResponse } from '@/tools/ocr/protocol';

const WORKER_URL = new URL('../workers/ocr.worker.ts', import.meta.url);

function abortError(): DOMException {
  return new DOMException('The job was cancelled.', 'AbortError');
}

export type OcrPageResult = { name: string; text: string; confidence: number };

export type OcrProgress = { page: number; value: number };

/**
 * Recognises text on already-rendered page images. Nothing leaves the device:
 * the worker only fetches the self-hosted OCR engine and language data.
 */
export function runOcrJob(
  images: { name: string; file: File }[],
  language: OcrLanguage,
  onPageProgress: (progress: OcrProgress) => void,
  signal: AbortSignal,
): Promise<OcrPageResult[]> {
  return new Promise((resolve, reject) => {
    if (images.length === 0) {
      reject(new ToolError('empty'));
      return;
    }
    if (signal.aborted) {
      reject(abortError());
      return;
    }

    const worker = new Worker(WORKER_URL, { type: 'module' });
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    const fail = (error: unknown) => {
      finish();
      reject(error);
    };
    const onAbort = () => fail(abortError());
    signal.addEventListener('abort', onAbort, { once: true });

    const results: OcrPageResult[] = [];

    worker.onmessage = (event: MessageEvent<OcrWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') {
        onPageProgress({ page: message.page, value: message.value });
        return;
      }
      if (message.type === 'error') {
        fail(new ToolError(message.code));
        return;
      }
      results.push({ name: message.name, text: message.text, confidence: message.confidence });
      if (results.length === images.length) {
        finish();
        resolve(results);
      }
    };
    worker.onerror = () => fail(new ToolError('failed'));

    void Promise.all(images.map((image) => image.file.arrayBuffer())).then(
      (buffers) => {
        if (settled) return;
        const request: OcrWorkerRequest = {
          type: 'recognize',
          language,
          images: images.map((image, index) => ({
            name: image.name,
            bytes: buffers[index] ?? new ArrayBuffer(0),
            mime: image.file.type || 'image/jpeg',
          })),
        };
        worker.postMessage(
          request,
          buffers.filter((buffer) => buffer.byteLength > 0),
        );
      },
      () => fail(new ToolError('invalidImage')),
    );
  });
}
