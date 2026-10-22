import type { ToolErrorCode } from '@/tools/tool-error';
import type { Base64Options } from './base64';
import type { CaseOptions } from './case';
import type { CsvToJsonOptions, JsonToCsvOptions } from './csv';
import type { HashAlgorithm } from './hash';
import type { JsonFormatOptions } from './json-format';

export type DataOperation =
  | { kind: 'hash'; algorithm: HashAlgorithm; text: string }
  | { kind: 'hash-bytes'; algorithm: HashAlgorithm; bytes: ArrayBuffer }
  | { kind: 'csv-to-json'; text: string; options: CsvToJsonOptions }
  | { kind: 'json-to-csv'; text: string; options: JsonToCsvOptions }
  | { kind: 'base64'; text: string; options: Base64Options }
  | { kind: 'case'; text: string; options: CaseOptions }
  | { kind: 'format-json'; text: string; options: JsonFormatOptions }
  | { kind: 'bijoy'; text: string }
  | { kind: 'zip'; files: { name: string; bytes: ArrayBuffer }[]; level: number }
  | { kind: 'unzip'; bytes: ArrayBuffer };

export type DataOutput = {
  name: string;
  mime: string;
  bytes: ArrayBuffer;
};

export type DataWorkerRequest = {
  operation: DataOperation;
};

export type DataWorkerResponse =
  | { type: 'progress'; value: number }
  | { type: 'result'; outputs: DataOutput[] }
  | { type: 'error'; code: ToolErrorCode; line?: number; column?: number };
