import type { ToolErrorCode } from '@/tools/tool-error';
import type { EditorDocumentState } from './editor';

export type PdfEditorWorkerRequest = {
  bytes: ArrayBuffer;
  state: EditorDocumentState;
};

export type PdfEditorWorkerResponse =
  | { type: 'progress'; value: number }
  | {
      type: 'result';
      bytes: ArrayBuffer;
      removedTexts: number;
      changedPages: number[];
    }
  | { type: 'error'; code: ToolErrorCode };
