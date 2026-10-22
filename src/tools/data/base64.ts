import { ToolError } from '@/tools/tool-error';
import { base64ToBytes, bytesToBase64, decodeUtf8, encodeUtf8 } from './bytes';

export type Base64Direction = 'encode' | 'decode';

export type Base64Options = {
  direction: Base64Direction;
  urlSafe: boolean;
};

export const DEFAULT_BASE64_OPTIONS: Base64Options = {
  direction: 'encode',
  urlSafe: false,
};

export function convertBase64(
  text: string,
  options: Base64Options = DEFAULT_BASE64_OPTIONS,
): string {
  if (!text) throw new ToolError('empty');

  if (options.direction === 'encode') {
    let encoded = bytesToBase64(encodeUtf8(text));
    if (options.urlSafe)
      encoded = encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return encoded;
  }

  const payload = text.replace(/^data:[^,]*;base64,/i, '');
  return decodeUtf8(base64ToBytes(payload));
}
