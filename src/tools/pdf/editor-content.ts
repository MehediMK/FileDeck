import { ToolError } from '@/tools/tool-error';

type TokenKind =
  'string' | 'hex' | 'array-start' | 'array-end' | 'number' | 'name' | 'operator' | 'other';

type Token = {
  kind: TokenKind;
  start: number;
  end: number;
  value: string;
};

type Removal = { start: number; end: number; replacement: string };

const SHOW_OPERATORS = new Set(['Tj', 'TJ', "'", '"']);

export type TextShowInfo = {
  count: number;
  operators: { index: number; operator: string }[];
};

export function countTextShows(content: string): TextShowInfo {
  const tokens = tokenize(content);
  const operators: TextShowInfo['operators'] = [];
  for (const token of tokens) {
    if (token.kind === 'operator' && SHOW_OPERATORS.has(token.value)) {
      operators.push({ index: operators.length, operator: token.value });
    }
  }
  return { count: operators.length, operators };
}

/**
 * Removes selected text-showing operators while leaving every other content
 * stream instruction untouched. `Tj` and `TJ` operands are deleted with their
 * operator; `'` and `"` are replaced by `T*` so the text line still advances.
 */
export function removeTextShows(
  content: string,
  selected: ReadonlySet<number>,
): { content: string; removed: number; total: number } {
  const tokens = tokenize(content);
  const showTokens: number[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind === 'operator' && SHOW_OPERATORS.has(token.value)) showTokens.push(index);
  }

  const removals: Removal[] = [];
  let removed = 0;
  for (const [showIndex, tokenIndex] of showTokens.entries()) {
    if (!selected.has(showIndex)) continue;
    const token = tokens[tokenIndex];
    if (!token) continue;
    const removal = removalFor(tokens, tokenIndex, token.value);
    if (!removal) {
      throw new ToolError('unsupported', 'This text operator has an unexpected shape.');
    }
    removals.push(removal);
    removed += 1;
  }

  if (removed === 0) return { content, removed, total: showTokens.length };
  removals.sort((left, right) => left.start - right.start);

  let output = '';
  let cursor = 0;
  for (const removal of removals) {
    if (removal.start < cursor) continue;
    output += content.slice(cursor, removal.start);
    output += removal.replacement;
    cursor = removal.end;
  }
  output += content.slice(cursor);
  return { content: output, removed, total: showTokens.length };
}

function removalFor(tokens: Token[], operatorIndex: number, operator: string): Removal | null {
  const operatorToken = tokens[operatorIndex];
  if (!operatorToken) return null;

  if (operator === 'Tj') {
    const operand = tokens[operatorIndex - 1];
    if (!operand || (operand.kind !== 'string' && operand.kind !== 'hex')) return null;
    return { start: operand.start, end: operatorToken.end, replacement: '' };
  }

  if (operator === 'TJ') {
    const end = tokens[operatorIndex - 1];
    if (!end || end.kind !== 'array-end') return null;
    let depth = 1;
    for (let index = operatorIndex - 2; index >= 0; index -= 1) {
      const token = tokens[index];
      if (!token) continue;
      if (token.kind === 'array-end') depth += 1;
      if (token.kind === 'array-start') {
        depth -= 1;
        if (depth === 0) {
          return { start: token.start, end: operatorToken.end, replacement: '' };
        }
      }
    }
    return null;
  }

  const string = tokens[operatorIndex - 1];
  if (!string || (string.kind !== 'string' && string.kind !== 'hex')) return null;

  if (operator === "'") {
    return { start: string.start, end: operatorToken.end, replacement: 'T*' };
  }

  const wordSpacing = tokens[operatorIndex - 3];
  const charSpacing = tokens[operatorIndex - 2];
  if (
    !wordSpacing ||
    !charSpacing ||
    wordSpacing.kind !== 'number' ||
    charSpacing.kind !== 'number'
  ) {
    return { start: string.start, end: operatorToken.end, replacement: 'T*' };
  }
  return { start: wordSpacing.start, end: operatorToken.end, replacement: 'T*' };
}

function tokenize(content: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < content.length) {
    const char = content[index];
    if (char === undefined) break;
    if (isWhitespace(char)) {
      index += 1;
      continue;
    }
    if (char === '%') {
      while (index < content.length && content[index] !== '\n' && content[index] !== '\r') {
        index += 1;
      }
      continue;
    }
    if (char === '(') {
      const start = index;
      index = scanLiteralString(content, index);
      tokens.push({ kind: 'string', start, end: index, value: content.slice(start, index) });
      continue;
    }
    if (char === '<') {
      if (content[index + 1] === '<') {
        tokens.push({ kind: 'other', start: index, end: index + 2, value: '<<' });
        index += 2;
        continue;
      }
      const start = index;
      index += 1;
      while (index < content.length && content[index] !== '>') index += 1;
      if (index < content.length) index += 1;
      tokens.push({ kind: 'hex', start, end: index, value: content.slice(start, index) });
      continue;
    }
    if (char === '>') {
      if (content[index + 1] === '>') {
        tokens.push({ kind: 'other', start: index, end: index + 2, value: '>>' });
        index += 2;
      } else {
        tokens.push({ kind: 'other', start: index, end: index + 1, value: '>' });
        index += 1;
      }
      continue;
    }
    if (char === '[') {
      tokens.push({ kind: 'array-start', start: index, end: index + 1, value: '[' });
      index += 1;
      continue;
    }
    if (char === ']') {
      tokens.push({ kind: 'array-end', start: index, end: index + 1, value: ']' });
      index += 1;
      continue;
    }
    if (char === '/') {
      const start = index;
      index += 1;
      while (index < content.length && !isDelimiter(content[index] ?? ' ')) index += 1;
      tokens.push({ kind: 'name', start, end: index, value: content.slice(start, index) });
      continue;
    }
    if (char === "'" || char === '"') {
      tokens.push({ kind: 'operator', start: index, end: index + 1, value: char });
      index += 1;
      continue;
    }
    if (char === '#' && content[index + 1] === '#') {
      tokens.push({ kind: 'other', start: index, end: index + 2, value: '##' });
      index += 2;
      continue;
    }

    const start = index;
    while (index < content.length && !isDelimiter(content[index] ?? ' ')) index += 1;
    const value = content.slice(start, index);
    if (!value) {
      index += 1;
      continue;
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)) {
      tokens.push({ kind: 'number', start, end: index, value });
      continue;
    }
    if (value === 'BI') {
      tokens.push({ kind: 'operator', start, end: index, value });
      const end = findInlineImageEnd(content, index);
      if (end > index) {
        tokens.push({ kind: 'other', start: index, end, value: 'inline-image' });
        index = end;
      }
      continue;
    }
    tokens.push({ kind: 'operator', start, end: index, value });
  }

  return tokens;
}

function scanLiteralString(content: string, start: number): number {
  let depth = 0;
  let index = start;
  while (index < content.length) {
    const char = content[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
    index += 1;
  }
  return content.length;
}

function findInlineImageEnd(content: string, start: number): number {
  const match = /(?:^|[\s\r\n])EI(?:[\s\r\n]|$)/g;
  match.lastIndex = start;
  const found = match.exec(content);
  return found ? found.index + found[0].length : content.length;
}

function isWhitespace(char: string): boolean {
  return (
    char === ' ' ||
    char === '\t' ||
    char === '\n' ||
    char === '\r' ||
    char === '\f' ||
    char === '\0'
  );
}

function isDelimiter(char: string): boolean {
  return isWhitespace(char) || '()<>[]{}/%'.includes(char);
}

/** Content streams are byte-oriented; latin1 keeps every byte round-trippable. */
export function latin1FromBytes(bytes: Uint8Array): string {
  let output = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    output += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return output;
}

export function bytesFromLatin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xff;
  }
  return bytes;
}
