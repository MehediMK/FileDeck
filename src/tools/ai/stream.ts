import type { AiErrorCode, AiStreamEvent } from './types';

const ERROR_CODES: readonly AiErrorCode[] = [
  'consent',
  'invalidInput',
  'tooLong',
  'rateLimited',
  'quota',
  'timeout',
  'unavailable',
  'forbidden',
  'failed',
];

function isErrorCode(value: string): value is AiErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value);
}

export function isAiErrorCode(value: unknown): value is AiErrorCode {
  return typeof value === 'string' && isErrorCode(value);
}

export type SseFrame = { event: string; data: string };

/**
 * Incremental SSE parser. Chunks can split anywhere, including between a
 * `data:` prefix and its value, so the unfinished tail stays buffered.
 */
export function createSseParser(): (chunk: string) => SseFrame[] {
  let buffer = '';

  return (chunk: string): SseFrame[] => {
    buffer += chunk.replace(/\r\n/g, '\n');
    const frames: SseFrame[] = [];
    let boundary = buffer.indexOf('\n\n');

    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data: string[] = [];
      let event = 'message';

      for (const line of block.split('\n')) {
        if (!line || line.startsWith(':')) continue;
        const colon = line.indexOf(':');
        const field = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
        if (field === 'event') event = value;
        if (field === 'data') data.push(value);
      }

      if (data.length > 0) frames.push({ event, data: data.join('\n') });
      boundary = buffer.indexOf('\n\n');
    }

    return frames;
  };
}

export type OpenAiChunk = { kind: 'text'; text: string } | { kind: 'done' } | { kind: 'error' };

/** Reads one OpenAI-compatible stream payload without exposing provider text. */
export function readOpenAiChunk(payload: string): OpenAiChunk | null {
  if (payload.trim() === '[DONE]') return { kind: 'done' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  if (record.error) return { kind: 'error' };

  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0];
  if (typeof first !== 'object' || first === null) return null;

  const delta = (first as Record<string, unknown>).delta;
  if (typeof delta !== 'object' || delta === null) return null;
  const content = (delta as Record<string, unknown>).content;
  if (typeof content !== 'string' || content.length === 0) return null;
  return { kind: 'text', text: content };
}

/** Decodes one of FilePolish's own SSE frames. */
export function decodeAiFrame(frame: SseFrame): AiStreamEvent | null {
  if (frame.event === 'done') return { type: 'done' };
  if (frame.event !== 'delta' && frame.event !== 'error') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(frame.data);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const record = parsed as Record<string, unknown>;

  if (frame.event === 'delta' && typeof record.text === 'string') {
    return { type: 'delta', text: record.text };
  }
  if (frame.event === 'error' && typeof record.code === 'string' && isErrorCode(record.code)) {
    return { type: 'error', code: record.code };
  }
  return null;
}
