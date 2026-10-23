export type ToolErrorCode =
  | 'wrongType'
  | 'tooLarge'
  | 'tooMany'
  | 'empty'
  | 'invalidPdf'
  | 'invalidImage'
  | 'encrypted'
  | 'wrongPassword'
  | 'outOfMemory'
  | 'unsupported'
  | 'unsupportedText'
  | 'invalidRange'
  | 'invalidOrder'
  | 'noPages'
  | 'tooManyOutputs'
  | 'passwordRequired'
  | 'invalidInput'
  | 'invalidJson'
  | 'invalidCsv'
  | 'invalidBase64'
  | 'invalidZip'
  | 'invalidXml'
  | 'emptyOutput'
  | 'failed';

/** A typed, translatable failure raised by a tool or worker. */
export class ToolError extends Error {
  readonly code: ToolErrorCode;

  constructor(code: ToolErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'ToolError';
    this.code = code;
  }
}

export function toToolError(error: unknown, fallback: ToolErrorCode = 'failed'): ToolError {
  if (error instanceof ToolError) return error;

  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (lower.includes('out of memory') || lower.includes('allocation failed')) {
    return new ToolError('outOfMemory', message);
  }
  if (lower.includes('password') || lower.includes('decrypt')) {
    return new ToolError('wrongPassword', message);
  }
  if (lower.includes('encrypt') || lower.includes('encryptedpdf')) {
    return new ToolError('encrypted', message);
  }
  if (
    lower.includes('invalid pdf') ||
    lower.includes('no pdf header') ||
    lower.includes('failed to parse') ||
    lower.includes('not a pdf')
  ) {
    return new ToolError('invalidPdf', message);
  }
  if (lower.includes('winansi') || lower.includes('cannot encode')) {
    return new ToolError('unsupportedText', message);
  }
  if (lower.includes('json') && (lower.includes('parse') || lower.includes('position'))) {
    return new ToolError('invalidJson', message);
  }
  if (lower.includes('zip') || lower.includes('archive')) {
    return new ToolError('invalidZip', message);
  }
  if (lower.includes('base64') || lower.includes('invalid character')) {
    return new ToolError('invalidBase64', message);
  }
  if (
    lower.includes('image') &&
    (lower.includes('decode') || lower.includes('invalid') || lower.includes('unsupported'))
  ) {
    return new ToolError('invalidImage', message);
  }

  return new ToolError(fallback, message);
}
