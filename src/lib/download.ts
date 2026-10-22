/** Keeps download names filesystem-safe without stripping Bengali letters. */
export function safeBaseName(input: string, fallback = 'file'): string {
  const withoutExtension = input.trim().replace(/\.[^.]+$/, '');
  const cleaned = withoutExtension
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '');

  return cleaned || fallback;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function downloadText(
  text: string,
  filename: string,
  type = 'text/plain;charset=utf-8',
): void {
  downloadBlob(new Blob([text], { type }), filename);
}
