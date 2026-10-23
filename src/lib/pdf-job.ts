import { ToolError } from '@/tools/tool-error';
import type { PdfInfo, PdfOperation } from '@/tools/pdf/operations';
import type { PdfWorkerRequest, PdfWorkerResponse } from '@/tools/pdf/protocol';

const WORKER_URL = new URL('../workers/pdf.worker.ts', import.meta.url);

function createWorker(): Worker {
  return new Worker(WORKER_URL, { type: 'module' });
}

function abortError(): DOMException {
  return new DOMException('The job was cancelled.', 'AbortError');
}

/** Inspects a PDF in a worker so encryption and page count never block the UI. */
export function inspectPdfFile(file: File): Promise<PdfInfo> {
  return new Promise((resolve, reject) => {
    const worker = createWorker();

    const finish = () => {
      worker.terminate();
    };

    worker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'inspection') {
        finish();
        resolve(message.info);
      } else if (message.type === 'error') {
        finish();
        reject(new ToolError(message.code));
      }
    };
    worker.onerror = () => {
      finish();
      reject(new ToolError('invalidPdf'));
    };

    void file.arrayBuffer().then(
      (buffer) => {
        const request: PdfWorkerRequest = { type: 'inspect', bytes: buffer };
        worker.postMessage(request, [buffer]);
      },
      () => {
        finish();
        reject(new ToolError('invalidPdf'));
      },
    );
  });
}

/** Reads AcroForm field descriptors in the pdf worker. */
export function inspectPdfForm(file: File): Promise<import('@/tools/pdf/tier2').FormFieldInfo[]> {
  return new Promise((resolve, reject) => {
    if (file.size > 100 * 1024 * 1024) {
      reject(new ToolError('tooLarge'));
      return;
    }
    const worker = createWorker();

    const finish = () => {
      worker.terminate();
    };

    worker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'form-fields') {
        finish();
        resolve(message.fields);
      } else if (message.type === 'error') {
        finish();
        reject(new ToolError(message.code));
      }
    };
    worker.onerror = () => {
      finish();
      reject(new ToolError('invalidPdf'));
    };

    void file.arrayBuffer().then(
      (buffer) => {
        const request: PdfWorkerRequest = { type: 'forms-inspect', bytes: buffer };
        worker.postMessage(request, [buffer]);
      },
      () => {
        finish();
        reject(new ToolError('invalidPdf'));
      },
    );
  });
}

export type PdfJobFile = { name: string; file: File };
export type PdfJobOutput = { name: string; blob: Blob };

/** Runs a pdf-lib operation in a dedicated worker. */
export function runPdfJob(
  operation: PdfOperation,
  files: PdfJobFile[],
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<PdfJobOutput[]> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }

    const worker = createWorker();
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

    const onAbort = () => {
      fail(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') {
        onProgress(message.value);
        return;
      }
      if (message.type === 'error') {
        fail(new ToolError(message.code));
        return;
      }
      if (message.type === 'result') {
        finish();
        resolve(
          message.outputs.map((output) => ({
            name: output.name,
            blob: new Blob([output.bytes], { type: output.mime }),
          })),
        );
      }
    };

    worker.onerror = () => fail(new ToolError('failed'));

    Promise.all(
      files.map(async (entry) => ({
        name: entry.name,
        bytes: await entry.file.arrayBuffer(),
      })),
    ).then(
      (payload) => {
        if (settled) return;
        const request: PdfWorkerRequest = { type: 'run', operation, files: payload };
        worker.postMessage(
          request,
          payload.map((file) => file.bytes),
        );
      },
      () => fail(new ToolError('failed')),
    );
  });
}
