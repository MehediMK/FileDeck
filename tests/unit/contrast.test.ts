import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHexColor } from '@/lib/contrast';

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

function readTokenBlock(selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1];

  if (!block) {
    throw new Error(`Design token block not found: ${selector}`);
  }

  const tokens = new Map<string, string>();
  for (const match of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) {
      tokens.set(name, value.trim());
    }
  }
  return tokens;
}

const light = readTokenBlock(':root');
const dark = readTokenBlock('.dark');

/** Every pair is text on a background and must reach WCAG AA (4.5:1). */
const TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['foreground', 'background'],
  ['foreground', 'surface'],
  ['foreground', 'surface-strong'],
  ['foreground', 'muted'],
  ['card-foreground', 'card'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'surface'],
  ['muted-foreground', 'surface-strong'],
  ['primary-foreground', 'primary'],
  ['primary-foreground', 'primary-hover'],
  ['accent-foreground', 'accent'],
  ['danger-foreground', 'danger'],
];

function resolve(tokens: Map<string, string>, name: string): string {
  const value = tokens.get(`--${name}`);
  if (!value) {
    throw new Error(`Missing design token: --${name}`);
  }
  if (!/^#[0-9a-f]{3,6}$/i.test(value)) {
    throw new Error(`Token --${name} should be a hex colour, got: ${value}`);
  }
  return value;
}

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_theme, tokens) => {
  it('defines the same semantic tokens in both themes', () => {
    expect([...light.keys()].sort()).toEqual([...dark.keys()].sort());
  });

  it.each(TEXT_PAIRS)('text pair %s on %s meets WCAG AA', (foreground, background) => {
    const ratio = contrastRatio(resolve(tokens, foreground), resolve(tokens, background));
    expect(ratio, `${foreground} on ${background} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

describe('contrast maths', () => {
  it('gives 21:1 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#0e726f', '#ffffff')).toBeCloseTo(
      contrastRatio('#ffffff', '#0e726f'),
      10,
    );
  });

  it('expands short hex values', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
  });

  it('rejects malformed colours', () => {
    expect(() => parseHexColor('rebeccapurple')).toThrow(/Unsupported colour format/);
    expect(() => parseHexColor('#12345')).toThrow(/Unsupported colour format/);
  });
});
