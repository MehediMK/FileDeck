import { toToolError } from '../tools/tool-error';
import { inspectPdf, runPdfOperation } from '../tools/pdf/operations';
import { readFormFields } from '../tools/pdf/tier2';
import { loadBengaliFontBytes } from '../tools/pdf/bengali';
import { containsBengali } from '../tools/pdf/text-support';
import type { PdfWorkerRequest, PdfWorkerResponse } from '../tools/pdf/protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<PdfWorkerRequest>) => void) | null;
  postMessage: (message: PdfWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = async (event) => {
  const request = event.data;

  try {
    if (request.type === 'inspect') {
      const info = await inspectPdf(new Uint8Array(request.bytes));
      scope.postMessage({ type: 'inspection', info });
      return;
    }

    if (request.type === 'forms-inspect') {
      const fields = await readFormFields(new Uint8Array(request.bytes));
      scope.postMessage({ type: 'form-fields', fields });
      return;
    }

    const files = request.files.map((file) => ({
      name: file.name,
      bytes: new Uint8Array(file.bytes),
    }));
    const operation = request.operation;
    const bengaliFontBytes =
      (operation.kind === 'watermark' && containsBengali(operation.text)) ||
      (operation.kind === 'doc-to-pdf' &&
        operation.blocks.some((block) => containsBengali(block.text)))
        ? await loadBengaliFontBytes()
        : undefined;
    const outputs = await runPdfOperation(
      operation,
      files,
      (value) => {
        scope.postMessage({ type: 'progress', value });
      },
      { bengaliFontBytes },
    );

    const response: PdfWorkerResponse = {
      type: 'result',
      outputs: outputs.map((output) => ({
        name: output.name,
        bytes: output.bytes.buffer.slice(
          output.bytes.byteOffset,
          output.bytes.byteOffset + output.bytes.byteLength,
        ) as ArrayBuffer,
        mime: output.mime,
      })),
    };
    scope.postMessage(
      response,
      response.outputs.map((output) => output.bytes),
    );
  } catch (error) {
    scope.postMessage({ type: 'error', code: toToolError(error).code });
  }
};
