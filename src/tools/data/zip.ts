import { unzipSync, zipSync, type UnzipFileInfo, type Zippable } from 'fflate';
import { ToolError } from '@/tools/tool-error';

export type ZipInputFile = { name: string; bytes: Uint8Array };

export type ZipEntry = {
  path: string;
  size: number;
  compressedSize: number;
  directory: boolean;
};

export type UnzippedEntry = ZipEntry & {
  bytes: Uint8Array;
  outputName: string;
};

export const ZIP_LIMITS = {
  maxFiles: 100,
  maxInputBytes: 200 * 1024 * 1024,
  maxArchiveBytes: 100 * 1024 * 1024,
  maxOutputBytes: 200 * 1024 * 1024,
} as const;

export function createZip(files: ZipInputFile[], level = 6): Uint8Array {
  if (files.length === 0) throw new ToolError('empty');
  if (files.length > ZIP_LIMITS.maxFiles) throw new ToolError('tooMany');

  const total = files.reduce((sum, file) => sum + file.bytes.length, 0);
  if (total > ZIP_LIMITS.maxInputBytes) throw new ToolError('tooLarge');

  const used = new Set<string>();
  const data: Zippable = {};
  for (const file of files) {
    const name = uniqueName(sanitizePath(file.name) || 'file', used);
    data[name] = file.bytes;
  }

  try {
    return zipSync(data, {
      level: Math.max(0, Math.min(9, Math.trunc(level))) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9,
    });
  } catch (error) {
    throw new ToolError('invalidZip', error instanceof Error ? error.message : undefined);
  }
}

/** Reads the central directory only, so a bomb cannot decompress before we check it. */
export function inspectZip(bytes: Uint8Array): ZipEntry[] {
  if (bytes.length === 0) throw new ToolError('empty');
  if (bytes.length > ZIP_LIMITS.maxArchiveBytes) throw new ToolError('tooLarge');

  const entries: ZipEntry[] = [];
  try {
    unzipSync(bytes, {
      filter: (info: UnzipFileInfo) => {
        entries.push(toEntry(info));
        return false;
      },
    });
  } catch (error) {
    throw new ToolError('invalidZip', error instanceof Error ? error.message : undefined);
  }

  validateEntries(entries);
  return entries;
}

export function unzipArchive(bytes: Uint8Array): UnzippedEntry[] {
  const entries = inspectZip(bytes);
  const files = entries.filter((entry) => !entry.directory);
  if (files.length === 0) throw new ToolError('emptyOutput');
  if (files.length > ZIP_LIMITS.maxFiles) throw new ToolError('tooMany');

  const allowed = new Set(files.map((entry) => entry.path));
  let extracted: Record<string, Uint8Array> = {};
  try {
    extracted = unzipSync(bytes, {
      filter: (info: UnzipFileInfo) => allowed.has(info.name) && !info.name.endsWith('/'),
    });
  } catch (error) {
    throw new ToolError('invalidZip', error instanceof Error ? error.message : undefined);
  }

  const used = new Set<string>();
  return files.map((entry) => {
    const data = extracted[entry.path];
    if (!data) throw new ToolError('invalidZip', `Missing entry: ${entry.path}`);
    return {
      ...entry,
      bytes: data,
      outputName: uniqueName(safeOutputName(entry.path), used),
    };
  });
}

function toEntry(info: UnzipFileInfo): ZipEntry {
  return {
    path: info.name,
    size: info.originalSize,
    compressedSize: info.size,
    directory: info.name.endsWith('/'),
  };
}

function validateEntries(entries: ZipEntry[]): void {
  if (entries.length === 0) throw new ToolError('invalidZip');
  if (entries.length > ZIP_LIMITS.maxFiles * 2) throw new ToolError('tooMany');
  const total = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (total > ZIP_LIMITS.maxOutputBytes) throw new ToolError('tooLarge');
}

/** Makes a display/download name without allowing path traversal or empty names. */
export function safeOutputName(path: string): string {
  const clean = path
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('-')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return clean || 'file';
}

function sanitizePath(path: string): string {
  return path
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let index = 2;
  let candidate = `${stem}-${index}${extension}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${stem}-${index}${extension}`;
  }
  used.add(candidate);
  return candidate;
}
