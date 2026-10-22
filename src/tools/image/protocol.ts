import type { ToolErrorCode } from '@/tools/tool-error';
import type { CropOptions, ImageFormat } from './geometry';

export type ImageOperation =
  | { kind: 'resize'; width: number; height: number }
  | {
      kind: 'compress';
      quality: number;
      maxWidth: number;
      format: 'jpeg' | 'webp';
    }
  | { kind: 'crop'; crop: CropOptions }
  | { kind: 'convert'; format: ImageFormat; quality: number }
  | {
      kind: 'rotate';
      angle: 0 | 90 | 180 | 270;
      flipHorizontal: boolean;
      flipVertical: boolean;
      format: ImageFormat;
      quality: number;
    };

export type ImageWorkerRequest = {
  type: 'image';
  bytes: ArrayBuffer;
  mime: string;
  operation: ImageOperation;
};

export type ImageWorkerResult = {
  bytes: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
};

export type ImageWorkerResponse =
  | { type: 'progress'; value: number }
  | { type: 'result'; result: ImageWorkerResult }
  | { type: 'error'; code: ToolErrorCode };
