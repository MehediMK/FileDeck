import { convertBijoyToUnicode } from 'bijoy2unicode';
import { ToolError } from '@/tools/tool-error';

/**
 * Thin, testable wrapper around the MIT-licensed Bijoy/Sutonny MJ mapping.
 * The converter handles the character map, pre-base vowel reordering, reph
 * placement and conjunct sequences. Keeping the boundary here means the UI
 * and worker never need to know about the encoding details.
 */
export function bijoyToUnicode(text: string): string {
  if (!text.trim()) throw new ToolError('empty');
  return convertBijoyToUnicode(text);
}
