import { ToolError } from '@/tools/tool-error';
import { bytesToHex, encodeUtf8 } from './bytes';

export type HashAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512';

export const HASH_ALGORITHMS: readonly HashAlgorithm[] = ['SHA-256', 'SHA-384', 'SHA-512'];

export async function hashBytes(bytes: Uint8Array, algorithm: HashAlgorithm): Promise<string> {
  if (!HASH_ALGORITHMS.includes(algorithm)) throw new ToolError('unsupported');
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new ToolError('unsupported', 'Web Crypto is unavailable');
  const source = bytes.slice();
  const digest = await subtle.digest(algorithm, source);
  return bytesToHex(new Uint8Array(digest));
}

export function hashText(text: string, algorithm: HashAlgorithm): Promise<string> {
  if (!text) return Promise.reject(new ToolError('empty'));
  return hashBytes(encodeUtf8(text), algorithm);
}
