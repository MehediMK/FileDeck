import { toToolError } from '../tools/tool-error';
import { exportEditedPdf } from '../tools/pdf/editor';
import type { PdfEditorWorkerRequest, PdfEditorWorkerResponse } from '../tools/pdf/editor-protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<PdfEditorWorkerRequest>) => void) | null;
  postMessage: (message: PdfEditorWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = async (event) => {
  try {
    const result = await exportEditedPdf(
      new Uint8Array(event.data.bytes),
      event.data.state,
      (value) => scope.postMessage({ type: 'progress', value }),
    );
    const bytes = result.bytes.buffer.slice(
      result.bytes.byteOffset,
      result.bytes.byteOffset + result.bytes.byteLength,
    ) as ArrayBuffer;
    scope.postMessage(
      {
        type: 'result',
        bytes,
        removedTexts: result.removedTexts,
        changedPages: result.changedPages,
      },
      [bytes],
    );
  } catch (error) {
    const toolError = toToolError(error);
    scope.postMessage({ type: 'error', code: toolError.code });
  }
};
