import { createWorker, type Worker } from 'tesseract.js';
import { ToolError, toToolError } from '../tools/tool-error';
import type { OcrLanguage, OcrWorkerRequest, OcrWorkerResponse } from '../tools/ocr/protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<OcrWorkerRequest>) => void) | null;
  postMessage: (message: OcrWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

const OEM_LSTM_ONLY = 1;

function assetBase(): string {
  // NEXT_PUBLIC_* is inlined at build time; assets live in public/ocr/.
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return `${self.location.origin}${basePath}/ocr/`;
}

async function createOcrWorker(language: OcrLanguage): Promise<Worker> {
  const base = assetBase();
  const langs = language === 'eng+ben' ? ['eng', 'ben'] : [language];
  return createWorker(langs, OEM_LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}core/`,
    langPath: `${base}lang/`,
    workerBlobURL: false,
    logger: () => {},
  });
}

scope.onmessage = async (event) => {
  const request = event.data;
  if (request.type !== 'recognize') return;

  let ocr: Worker | null = null;
  try {
    const total = request.images.length;
    scope.postMessage({ type: 'progress', page: 0, value: 0.05 });
    try {
      ocr = await createOcrWorker(request.language);
    } catch {
      throw new ToolError('unsupported');
    }

    for (const [index, image] of request.images.entries()) {
      const result = await ocr.recognize(
        new Blob([image.bytes], { type: image.mime }),
        {},
        {
          // Per-page progress from tesseract's own status reported back up.
        },
      );
      const text = (result.data.text ?? '').trim();
      scope.postMessage({
        type: 'text',
        name: image.name,
        text,
        confidence: result.data.confidence ?? 0,
      });
      scope.postMessage({ type: 'progress', page: index + 1, value: (index + 1) / total });
    }
  } catch (error) {
    scope.postMessage({ type: 'error', code: toToolError(error, 'failed').code });
  } finally {
    await ocr?.terminate().catch(() => undefined);
  }
};
