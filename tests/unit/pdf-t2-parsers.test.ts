import { describe, expect, it } from 'vitest';
import {
  DOC_MAX_INPUT_CHARS,
  blocksToText,
  htmlToBlocks,
  markdownToBlocks,
  textToBlocks,
} from '@/tools/pdf/document-blocks';
import {
  diffLines,
  formatDiffReport,
  splitLines,
  summarizeDiff,
} from '@/tools/pdf/text-diff';

describe('markdown → blocks', () => {
  it('maps headings, bullets, numbered items, quotes and code', () => {
    const blocks = markdownToBlocks(
      '# Title\n\n## Sub\n\n### Deep\n\nPara with **bold**.\n\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n\n```\nconst a = 1;\n```',
    );
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'Title' },
      { type: 'heading', level: 2, text: 'Sub' },
      { type: 'heading', level: 3, text: 'Deep' },
      { type: 'paragraph', text: 'Para with bold.' },
      { type: 'bullet', text: 'one' },
      { type: 'bullet', text: 'two' },
      { type: 'number', text: 'first' },
      { type: 'number', text: 'second' },
      { type: 'quote', text: 'quoted' },
      { type: 'code', text: 'const a = 1;' },
    ]);
  });

  it('strips inline emphasis, code and link syntax', () => {
    expect(markdownToBlocks('a *b* _c_ __d__ [e](https://x)')).toEqual([
      { type: 'paragraph', text: 'a b c d e' },
    ]);
  });

  it('keeps deeper-than-h3 markers as plain paragraphs', () => {
    expect(markdownToBlocks('#### h4')).toEqual([
      { type: 'paragraph', text: '#### h4' },
    ]);
  });

  it('throws empty for blank input and tooLarge for oversized input', () => {
    expect(() => markdownToBlocks('   ')).toThrowError();
    expect(() => markdownToBlocks('a'.repeat(DOC_MAX_INPUT_CHARS + 1))).toThrowError();
  });
});

describe('text → blocks', () => {
  it('splits paragraphs on blank lines', () => {
    expect(textToBlocks('one\n\ntwo')).toEqual([
      { type: 'paragraph', text: 'one' },
      { type: 'paragraph', text: 'two' },
    ]);
  });

  it('throws empty for blank input and tooLarge for oversized input', () => {
    expect(() => textToBlocks('   ')).toThrowError();
    expect(() => textToBlocks('a'.repeat(DOC_MAX_INPUT_CHARS + 1))).toThrowError();
  });
});

describe('html → blocks', () => {
  it('reads structural tags and drops scripts, styles and non-prose blocks', () => {
    const blocks = htmlToBlocks(
      '<style>p{}</style><script>x()</script><h1>Title</h1><p>Hello <strong>world</strong></p><ul><li>a</li><li>b</li></ul><blockquote>q</blockquote><pre><code>c1\nc2</code></pre>',
    );
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'Title' },
      { type: 'paragraph', text: 'Hello world' },
      { type: 'bullet', text: 'a' },
      { type: 'bullet', text: 'b' },
      { type: 'quote', text: 'q' },
      { type: 'code', text: 'c1 c2' },
    ]);
  });

  it('maps h2 and h3 headings and splits on br', () => {
    const blocks = htmlToBlocks('<h2>a</h2><p>x<br>y</p>');
    expect(blocks[0]).toEqual({ type: 'heading', level: 2, text: 'a' });
    expect(blocks).toContainEqual({ type: 'paragraph', text: 'x' });
    expect(blocks).toContainEqual({ type: 'paragraph', text: 'y' });
  });

  it('unescapes entities and collapses whitespace', () => {
    expect(htmlToBlocks('<p>a&amp;b &lt;c&gt; &quot;d&quot;</p>')).toEqual([
      { type: 'paragraph', text: 'a&b <c> "d"' },
    ]);
  });

  it('throws when no element converts to a block', () => {
    expect(() => htmlToBlocks('<style>p{}</style>')).toThrowError();
    expect(() => htmlToBlocks('<!-- only a comment -->')).toThrowError();
  });
});

describe('blocks helpers', () => {
  it('blocksToText prefixes lists and keeps paragraphs', () => {
    const blocks = markdownToBlocks('# t\n\np\n\n- b\n\n1. n');
    const text = blocksToText(blocks);
    expect(text).toContain('• b');
    expect(text).toContain('1. n');
    expect(text).toContain('t');
  });
});

describe('text diff', () => {
  it('marks added and removed lines', () => {
    const diff = diffLines(splitLines('a\nb\nc'), splitLines('a\nx\nc'));
    expect(summarizeDiff(diff)).toEqual({ same: 2, added: 1, removed: 1 });
    expect(diff.filter((line) => line.type === 'removed').map((line) => line.text)).toEqual(['b']);
    expect(diff.filter((line) => line.type === 'added').map((line) => line.text)).toEqual(['x']);
  });

  it('handles an empty side', () => {
    const diff = diffLines(splitLines('a\nb'), []);
    expect(summarizeDiff(diff).removed).toBe(2);
    expect(summarizeDiff(diff).same).toBe(0);
  });

  it('is stable for identical text', () => {
    const text = 'one\ntwo\nthree';
    expect(summarizeDiff(diffLines(splitLines(text), splitLines(text)))).toEqual({
      same: 3,
      added: 0,
      removed: 0,
    });
  });

  it('formats a report naming both files with firewall markers', () => {
    const report = formatDiffReport('a.pdf', 'b.pdf', diffLines(splitLines('x'), splitLines('y')));
    expect(report).toContain('a.pdf');
    expect(report).toContain('b.pdf');
    expect(report).toMatch(/-\s*x/);
    expect(report).toMatch(/\+\s*y/);
  });

  it('stores line text without markers', () => {
    const diff = diffLines(splitLines('keep'), splitLines('keep'));
    expect(diff[0]?.text).toBe('keep');
  });
});
