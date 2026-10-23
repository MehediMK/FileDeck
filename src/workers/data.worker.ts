import { toToolError, ToolError } from '../tools/tool-error';
import { convertBase64 } from '../tools/data/base64';
import { changeCase } from '../tools/data/case';
import { csvToJson, jsonToCsv } from '../tools/data/csv';
import { splitCsv } from '../tools/data/csv-split';
import { bijoyToUnicode } from '../tools/data/bijoy';
import { encodeUtf8 } from '../tools/data/bytes';
import { csvToExcel, excelToCsv, listExcelSheets } from '../tools/data/excel';
import { hashBytes } from '../tools/data/hash';
import { formatJson } from '../tools/data/json-format';
import { jsonToXml, xmlToJson } from '../tools/data/xml';
import { createZip, unzipArchive } from '../tools/data/zip';
import type {
  DataOperation,
  DataOutput,
  DataWorkerRequest,
  DataWorkerResponse,
} from '../tools/data/protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<DataWorkerRequest>) => void) | null;
  postMessage: (message: DataWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = async (event) => {
  try {
    const outputs = await runOperation(event.data.operation, (value) => {
      scope.postMessage({ type: 'progress', value });
    });
    const response: DataWorkerResponse = { type: 'result', outputs };
    scope.postMessage(
      response,
      outputs.map((output) => output.bytes),
    );
  } catch (error) {
    const toolError = toToolError(error);
    const match = /line\s+(\d+),\s*column\s+(\d+)/i.exec(toolError.message);
    scope.postMessage({
      type: 'error',
      code: toolError.code,
      ...(match?.[1] && match[2] ? { line: Number(match[1]), column: Number(match[2]) } : {}),
    });
  }
};

async function runOperation(
  operation: DataOperation,
  progress: (value: number) => void,
): Promise<DataOutput[]> {
  progress(0.08);
  switch (operation.kind) {
    case 'hash': {
      const hex = await hashBytes(encodeUtf8(operation.text), operation.algorithm);
      progress(1);
      return [textOutput(`hash-${operation.algorithm.toLowerCase()}.txt`, hex)];
    }
    case 'hash-bytes': {
      const hex = await hashBytes(new Uint8Array(operation.bytes), operation.algorithm);
      progress(1);
      return [textOutput(`hash-${operation.algorithm.toLowerCase()}.txt`, hex)];
    }
    case 'csv-to-json': {
      const text = csvToJson(operation.text, operation.options);
      progress(1);
      return [textOutput('data.json', text, 'application/json')];
    }
    case 'json-to-csv': {
      const text = jsonToCsv(operation.text, operation.options);
      progress(1);
      return [textOutput('data.csv', text, 'text/csv;charset=utf-8')];
    }
    case 'base64': {
      const text = convertBase64(operation.text, operation.options);
      progress(1);
      return [textOutput('base64.txt', text)];
    }
    case 'case': {
      const text = changeCase(operation.text, operation.options);
      progress(1);
      return [textOutput('text.txt', text)];
    }
    case 'format-json': {
      const text = formatJson(operation.text, operation.options);
      progress(1);
      return [textOutput('formatted.json', text, 'application/json')];
    }
    case 'bijoy': {
      const text = bijoyToUnicode(operation.text);
      progress(1);
      return [textOutput('unicode.txt', text)];
    }
    case 'zip': {
      progress(0.2);
      const zip = createZip(
        operation.files.map((file) => ({
          name: file.name,
          bytes: new Uint8Array(file.bytes),
        })),
        operation.level,
      );
      progress(1);
      return [
        {
          name: 'archive.zip',
          mime: 'application/zip',
          bytes: toArrayBuffer(zip),
        },
      ];
    }
    case 'unzip': {
      progress(0.15);
      const files = unzipArchive(new Uint8Array(operation.bytes));
      progress(1);
      return files.map((file) => ({
        name: file.outputName,
        mime: mimeForName(file.outputName),
        bytes: toArrayBuffer(file.bytes),
      }));
    }
    case 'xml-to-json': {
      const text = xmlToJson(operation.text, operation.options);
      progress(1);
      return [textOutput('data.json', text, 'application/json')];
    }
    case 'json-to-xml': {
      const text = jsonToXml(operation.text, operation.options);
      progress(1);
      return [textOutput('data.xml', text, 'application/xml')];
    }
    case 'csv-to-excel': {
      progress(0.3);
      const bytes = await csvToExcel(operation.text, operation.delimiter, operation.name);
      progress(1);
      return [
        {
          name: operation.name,
          mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          bytes: toArrayBuffer(bytes),
        },
      ];
    }
    case 'excel-to-csv': {
      progress(0.3);
      const result = await excelToCsv(new Uint8Array(operation.bytes), {
        sheetIndex: operation.sheetIndex,
        delimiter: operation.delimiter,
        includeHeader: operation.includeHeader,
      });
      progress(1);
      return [textOutput('data.csv', result.text, 'text/csv;charset=utf-8')];
    }
    case 'excel-list-sheets': {
      progress(0.3);
      const sheets = await listExcelSheets(new Uint8Array(operation.bytes));
      progress(1);
      return [textOutput('sheets.json', JSON.stringify(sheets), 'application/json')];
    }
    case 'csv-split': {
      const parsed = splitCsv(operation.text, operation.options, operation.baseName);
      progress(0.5);
      return parsed.chunks.map((chunk) =>
        textOutput(chunk.name, chunk.text, 'text/csv;charset=utf-8'),
      );
    }
    default:
      throw new ToolError('unsupported');
  }
}

function textOutput(name: string, text: string, mime = 'text/plain;charset=utf-8'): DataOutput {
  return { name, mime, bytes: toArrayBuffer(encodeUtf8(text)) };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function mimeForName(name: string): string {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  switch (extension) {
    case 'txt':
    case 'md':
    case 'log':
      return 'text/plain;charset=utf-8';
    case 'csv':
      return 'text/csv;charset=utf-8';
    case 'json':
      return 'application/json';
    case 'pdf':
      return 'application/pdf';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'zip':
      return 'application/zip';
    case 'svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}
