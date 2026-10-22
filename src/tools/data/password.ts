import { ToolError } from '@/tools/tool-error';

export type PasswordOptions = {
  length: number;
  lower: boolean;
  upper: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
  count: number;
};

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 20,
  lower: true,
  upper: true,
  numbers: true,
  symbols: true,
  excludeAmbiguous: false,
  count: 1,
};

export const PASSWORD_SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
} as const;

const AMBIGUOUS = new Set(['I', 'l', '1', 'O', '0', 'o']);

type RandomSource = (values: Uint32Array) => Uint32Array;

export function generatePasswords(
  options: PasswordOptions = DEFAULT_PASSWORD_OPTIONS,
  random: RandomSource = defaultRandom,
): string[] {
  const length = Math.trunc(options.length);
  const count = Math.trunc(options.count);
  if (length < 8 || length > 128) throw new ToolError('invalidRange');
  if (count < 1 || count > 20) throw new ToolError('invalidRange');

  const classes = selectedSets(options);
  if (classes.length === 0) throw new ToolError('invalidInput');

  const passwords: string[] = [];
  for (let index = 0; index < count; index += 1) {
    passwords.push(buildPassword(length, classes, random));
  }
  return passwords;
}

export function passwordEntropy(options: PasswordOptions): number {
  const pool = selectedSets(options).reduce((sum, set) => sum + set.length, 0);
  if (pool <= 1) return 0;
  return Math.round(options.length * Math.log2(pool));
}

function selectedSets(options: PasswordOptions): string[] {
  const sets: string[] = [];
  if (options.lower) sets.push(PASSWORD_SETS.lower);
  if (options.upper) sets.push(PASSWORD_SETS.upper);
  if (options.numbers) sets.push(PASSWORD_SETS.numbers);
  if (options.symbols) sets.push(PASSWORD_SETS.symbols);
  if (!options.excludeAmbiguous) return sets;
  return sets.map((set) =>
    Array.from(set)
      .filter((char) => !AMBIGUOUS.has(char))
      .join(''),
  );
}

function buildPassword(length: number, classes: string[], random: RandomSource): string {
  if (length < classes.length) throw new ToolError('invalidRange');
  const all = classes.join('');
  const output: string[] = classes.map((set) => pick(set, random));
  while (output.length < length) output.push(pick(all, random));

  for (let index = output.length - 1; index > 0; index -= 1) {
    const target = randomIndex(index + 1, random);
    const current = output[index];
    const other = output[target];
    if (current === undefined || other === undefined) continue;
    output[index] = other;
    output[target] = current;
  }
  return output.join('');
}

function pick(set: string, random: RandomSource): string {
  return set[randomIndex(set.length, random)] ?? '';
}

function randomIndex(size: number, random: RandomSource): number {
  if (size <= 0) return 0;
  const limit = Math.floor(0x1_0000_0000 / size) * size;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = random(new Uint32Array(1))[0] ?? 0;
    if (value < limit) return value % size;
  }
  throw new ToolError('failed', 'Random source did not produce a usable value');
}

function defaultRandom(values: Uint32Array): Uint32Array {
  const crypto = globalThis.crypto;
  if (!crypto?.getRandomValues) throw new ToolError('unsupported', 'Secure random is unavailable');
  return crypto.getRandomValues(values);
}
