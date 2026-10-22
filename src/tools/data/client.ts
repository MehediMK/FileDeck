import { ToolError, type ToolErrorCode } from '@/tools/tool-error';
import type { DataOperation, DataOutput, DataWorkerRequest, DataWorkerResponse } from './protocol';

export class DataJobError extends ToolError {
  readonly line?: number;
  readonly column?: number;

  constructor(code: ToolErrorCode, line?: number, column?: number) {
    super(code);
    this.name = 'DataJobError';
    this.line = line;
    this.column = column;
  }
}

export type DataRunContext = {
  onProgress?: (value: number) => void;
  signal?: AbortSignal;
};

export function runDataJob(
  operation: DataOperation,
  context: DataRunContext = {},
): Promise<DataOutput[]> {
  return new Promise((resolve, reject) => {
    if (context.signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const worker = new Worker(new URL('../../workers/data.worker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;

    const cleanup = () => {
      worker.terminate();
      context.signal?.removeEventListener('abort', abort);
    };
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      action();
    };
    const abort = () => {
      finish(() => reject(new DOMException('Aborted', 'AbortError')));
    };
    context.signal?.addEventListener('abort', abort, { once: true });

    worker.onmessage = (event: MessageEvent<DataWorkerResponse>) => {
      const response = event.data;
      if (response.type === 'progress') {
        if (!settled) context.onProgress?.(Math.max(0, Math.min(1, response.value)));
        return;
      }
      if (response.type === 'error') {
        finish(() => reject(new DataJobError(response.code, response.line, response.column)));
        return;
      }
      finish(() => resolve(response.outputs));
    };
    worker.onerror = () => {
      finish(() => reject(new ToolError('failed')));
    };

    const request: DataWorkerRequest = { operation };
    worker.postMessage(request, transferables(operation));
  });
}

function transferables(operation: DataOperation): Transferable[] {
  if (operation.kind === 'hash-bytes' || operation.kind === 'unzip') return [operation.bytes];
  if (operation.kind === 'zip') return operation.files.map((file) => file.bytes);
  return [];
}
