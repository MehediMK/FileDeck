import { ToolError, type ToolErrorCode } from '@/tools/tool-error';
import type { EditorDocumentState } from './editor';
import type { PdfEditorWorkerRequest, PdfEditorWorkerResponse } from './editor-protocol';

export type PdfEditorExportResult = {
  bytes: Uint8Array;
  removedTexts: number;
  changedPages: number[];
};

export function exportPdfInWorker(
  bytes: Uint8Array,
  state: EditorDocumentState,
  onProgress?: (value: number) => void,
): Promise<PdfEditorExportResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../workers/pdf-editor.worker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      action();
    };

    worker.onmessage = (event: MessageEvent<PdfEditorWorkerResponse>) => {
      const response = event.data;
      if (response.type === 'progress') {
        if (!settled) onProgress?.(Math.max(0, Math.min(1, response.value)));
        return;
      }
      if (response.type === 'error') {
        finish(() => reject(new ToolError(response.code)));
        return;
      }
      finish(() =>
        resolve({
          bytes: new Uint8Array(response.bytes),
          removedTexts: response.removedTexts,
          changedPages: response.changedPages,
        }),
      );
    };
    worker.onerror = () => finish(() => reject(new ToolError('failed')));

    const request: PdfEditorWorkerRequest = {
      // Copy before transferring so the editor can export again with the same state.
      bytes: bytes.slice().buffer,
      state: {
        items: state.items.map((item) =>
          item.type === 'image' ? { ...item, bytes: item.bytes.slice(0) } : item,
        ),
        removals: state.removals.map((removal) => ({ ...removal })),
      },
    };
    worker.postMessage(request);
  });
}

export type { ToolErrorCode };
