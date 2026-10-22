import { toToolError } from '../tools/tool-error';
import { exportEditedPdf } from '../tools/pdf/editor';
import { loadBengaliFontBytes } from '../tools/pdf/bengali';
import { containsBengali } from '../tools/pdf/text-support';
import type { PdfEditorWorkerRequest, PdfEditorWorkerResponse } from '../tools/pdf/editor-protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<PdfEditorWorkerRequest>) => void) | null;
  postMessage: (message: PdfEditorWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = async (event) => {
  try {
    const state = event.data.state;
    const needsBengali = state.items.some(
      (item) => item.type === 'text' && containsBengali(item.text),
    );
    const bengaliFontBytes = needsBengali ? await loadBengaliFontBytes() : undefined;
    const result = await exportEditedPdf(
      new Uint8Array(event.data.bytes),
      state,
      (value) => scope.postMessage({ type: 'progress', value }),
      { bengaliFontBytes },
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
