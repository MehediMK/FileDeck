import { ToolError } from '@/tools/tool-error';
import type {
  ImageBatchOperation,
  ImageOperation,
  ImageWorkerResponse,
} from '@/tools/image/protocol';

const WORKER_URL = new URL('../workers/image.worker.ts', import.meta.url);

function createWorker(): Worker {
  return new Worker(WORKER_URL, { type: 'module' });
}

function abortError(): DOMException {
  return new DOMException('The job was cancelled.', 'AbortError');
}

export type ImageInfo = { width: number; height: number };

/** Decodes just enough of the image to learn its oriented pixel size. */
export async function inspectImageFile(file: File): Promise<ImageInfo> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    if (size.width < 1 || size.height < 1) throw new ToolError('invalidImage');
    return size;
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError('invalidImage');
  }
}

export type ImageJobOutput = {
  blob: Blob;
  mime: string;
  width: number;
  height: number;
};

export type ImageJobInput = { name: string; file: File };

/** Runs a multi-image job in the shared image worker. */
export function runImageBatchJob(
  files: ImageJobInput[],
  operation: ImageBatchOperation,
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<ImageJobOutput> {
  return new Promise((resolve, reject) => {
    if (files.length < 2) {
      reject(new ToolError('invalidInput'));
      return;
    }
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
    const onAbort = () => fail(abortError());
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') {
        onProgress(message.value);
        return;
      }
      if (message.type === 'error') {
        fail(new ToolError(message.code));
        return;
      }
      if (message.type !== 'result') return;
      finish();
      resolve({
        blob: new Blob([message.result.bytes], { type: message.result.mime }),
        mime: message.result.mime,
        width: message.result.width,
        height: message.result.height,
      });
    };
    worker.onerror = () => fail(new ToolError('invalidImage'));

    void Promise.all(files.map((input) => input.file.arrayBuffer())).then(
      (buffers) => {
        if (settled) return;
        const inputs = files.map((input, index) => ({
          name: input.name,
          bytes: buffers[index] ?? new ArrayBuffer(0),
          mime: input.file.type || 'application/octet-stream',
        }));
        worker.postMessage(
          { type: 'image-batch', files: inputs, operation },
          buffers.filter((buffer): buffer is ArrayBuffer => buffer.byteLength > 0),
        );
      },
      () => fail(new ToolError('invalidImage')),
    );
  });
}

export type PaletteEntry = import('@/tools/image/protocol').PaletteColor;

/** Reads the dominant palette of one image in the shared image worker. */
export function runImagePaletteJob(
  file: File,
  count: number,
  signal: AbortSignal,
): Promise<PaletteEntry[]> {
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
    const onAbort = () => fail(abortError());
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'error') {
        fail(new ToolError(message.code));
        return;
      }
      if (message.type !== 'palette') return;
      finish();
      resolve(message.colors);
    };
    worker.onerror = () => fail(new ToolError('invalidImage'));

    void file.arrayBuffer().then(
      (bytes) => {
        if (settled) return;
        worker.postMessage(
          {
            type: 'image-palette',
            bytes,
            mime: file.type || 'application/octet-stream',
            count,
          },
          [bytes],
        );
      },
      () => fail(new ToolError('invalidImage')),
    );
  });
}

export function runImageJob(
  file: File,
  operation: ImageOperation,
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<ImageJobOutput> {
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

    const onAbort = () => fail(abortError());
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') {
        onProgress(message.value);
        return;
      }
      if (message.type === 'error') {
        fail(new ToolError(message.code));
        return;
      }
      if (message.type !== 'result') return;
      finish();
      resolve({
        blob: new Blob([message.result.bytes], { type: message.result.mime }),
        mime: message.result.mime,
        width: message.result.width,
        height: message.result.height,
      });
    };
    worker.onerror = () => fail(new ToolError('invalidImage'));

    void file.arrayBuffer().then(
      (bytes) => {
        if (settled) return;
        worker.postMessage(
          {
            type: 'image',
            bytes,
            mime: file.type || 'application/octet-stream',
            operation,
          },
          [bytes],
        );
      },
      () => fail(new ToolError('invalidImage')),
    );
  });
}
