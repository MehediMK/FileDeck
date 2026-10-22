import { create, toCanvas, type QRCodeErrorCorrectionLevel } from 'qrcode';
import { ToolError } from '@/tools/tool-error';

export type QrErrorLevel = 'L' | 'M' | 'Q' | 'H';

export type QrRenderOptions = {
  errorCorrectionLevel: QrErrorLevel;
  size: number;
  margin: number;
  dark: string;
  light: string;
};

export const DEFAULT_QR_RENDER: QrRenderOptions = {
  errorCorrectionLevel: 'M',
  size: 512,
  margin: 4,
  dark: '#0f2f2f',
  light: '#ffffff',
};

export function qrMatrix(
  text: string,
  errorCorrectionLevel: QrErrorLevel = 'M',
): { size: number; modules: Uint8Array } {
  if (!text.trim()) throw new ToolError('empty');
  if (text.length > 2000) throw new ToolError('tooLarge');
  try {
    const qr = create(text, {
      errorCorrectionLevel: errorCorrectionLevel as QRCodeErrorCorrectionLevel,
    });
    return { size: qr.modules.size, modules: new Uint8Array(qr.modules.data) };
  } catch (error) {
    throw new ToolError('invalidInput', error instanceof Error ? error.message : undefined);
  }
}

export async function renderQr(
  canvas: HTMLCanvasElement,
  text: string,
  options: QrRenderOptions = DEFAULT_QR_RENDER,
): Promise<void> {
  // Validate capacity first so a long message becomes a translated input error,
  // rather than a generic drawing failure from the QR library.
  qrMatrix(text, options.errorCorrectionLevel);
  try {
    // Drawing through the library gives a standards-compliant quiet zone.
    await toCanvas(canvas, text, {
      errorCorrectionLevel: options.errorCorrectionLevel as QRCodeErrorCorrectionLevel,
      width: options.size,
      margin: options.margin,
      color: { dark: options.dark, light: options.light },
    });
  } catch (error) {
    throw new ToolError('failed', error instanceof Error ? error.message : undefined);
  }
}

export function canvasToPng(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new ToolError('failed'));
        return;
      }
      resolve(new File([blob], name, { type: 'image/png' }));
    }, 'image/png');
  });
}
