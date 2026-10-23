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
    }
  | {
      kind: 'edit-text';
      text: string;
      fontSize: number;
      color: string;
      position: 'top' | 'center' | 'bottom';
      format: ImageFormat;
      quality: number;
    }
  | { kind: 'edit-border'; width: number; color: string; format: ImageFormat; quality: number }
  | { kind: 'edit-round'; radius: number; format: ImageFormat; quality: number }
  | {
      kind: 'edit-effects';
      grayscale: boolean;
      sepia: boolean;
      invert: boolean;
      brightness: number;
      contrast: number;
      saturation: number;
      format: ImageFormat;
      quality: number;
    }
  | {
      kind: 'edit-transparency';
      mode: 'opacity' | 'chroma';
      opacity: number;
      color: string;
      tolerance: number;
      format: ImageFormat;
      quality: number;
    }
  | { kind: 'edit-meme'; topText: string; bottomText: string; format: ImageFormat; quality: number }
  | { kind: 'edit-upscale'; scale: 2 | 3; format: ImageFormat; quality: number }
  | {
      kind: 'edit-split';
      rows: number;
      columns: number;
      format: ImageFormat;
      quality: number;
      baseName: string;
    };

export type ImageWorkerInput = { name: string; bytes: ArrayBuffer; mime: string };

/** Multi-image jobs loaded in one worker run. */
export type ImageBatchOperation =
  | { kind: 'combine'; format: ImageFormat; quality: number; gap: number }
  | {
      kind: 'collage';
      format: ImageFormat;
      quality: number;
      gap: number;
      columns: 2 | 3;
      background: string;
    };

export type PaletteColor = { hex: string; ratio: number };

export type ImageWorkerRequest =
  | { type: 'image'; bytes: ArrayBuffer; mime: string; operation: ImageOperation }
  | { type: 'image-batch'; files: ImageWorkerInput[]; operation: ImageBatchOperation }
  | { type: 'image-palette'; bytes: ArrayBuffer; mime: string; count: number };

export type ImageWorkerResult = {
  bytes: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
};

export type ImageWorkerResponse =
  | { type: 'progress'; value: number }
  | { type: 'result'; result: ImageWorkerResult }
  | { type: 'palette'; colors: PaletteColor[] }
  | { type: 'error'; code: ToolErrorCode };
