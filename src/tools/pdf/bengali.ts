import fontkit, { type Font } from '@cantoo/fontkit';
import type { PDFDocument, PDFFont } from '@cantoo/pdf-lib';
import { ToolError } from '@/tools/tool-error';

/** Registers fontkit once per document before a custom font is embedded. */
export function registerFontkit(doc: PDFDocument): void {
  doc.registerFontkit(fontkit);
}

/**
 * Embeds the self-hosted Noto Sans Bengali for a document. Subsetting keeps a
 * watermark or a few editor labels from adding half a megabyte to the export.
 */
export async function embedBengaliFont(doc: PDFDocument, fontBytes: Uint8Array): Promise<PDFFont> {
  if (fontBytes.byteLength === 0) {
    throw new ToolError('unsupportedText');
  }

  registerFontkit(doc);
  try {
    return await doc.embedFont(fontBytes, { subset: true });
  } catch {
    throw new ToolError('unsupportedText');
  }
}

export type ShapedGlyph = {
  glyphId: number;
  /** Advance and offsets are in em units, so the draw code can scale them. */
  advance: number;
  xOffset: number;
  yOffset: number;
  pen: number;
  line: number;
  /** Index within the shaped line; used to read the subset glyph id. */
  index: number;
};

export type ShapedBengaliText = {
  glyphs: ShapedGlyph[];
  /** Sanitised lines used to register every glyph in the font subset. */
  lines: string[];
};

let layoutFontCache: { bytes: Uint8Array; font: Font } | null = null;

function layoutFont(fontBytes: Uint8Array): Font {
  if (layoutFontCache?.bytes === fontBytes) return layoutFontCache.font;

  try {
    const font = fontkit.create(fontBytes) as Font;
    layoutFontCache = { bytes: fontBytes, font };
    return font;
  } catch {
    throw new ToolError('unsupportedText');
  }
}

/**
 * Runs OpenType shaping and keeps the per-glyph offsets. pdf-lib's normal
 * text path emits one `Tj` for the whole run, which discards GPOS offsets and
 * leaves Bengali marks and reph at the wrong place. The draw helper applies
 * these positions with a text matrix per line and TJ/text-rise adjustments.
 */
export function shapeBengaliText(text: string, fontBytes: Uint8Array): ShapedBengaliText {
  if (fontBytes.byteLength === 0) throw new ToolError('unsupportedText');

  const font = layoutFont(fontBytes);
  const em = 1 / font.unitsPerEm;
  const lines = text.split('\n').map((line) => line.replace(/\t/g, '    '));
  const glyphs: ShapedGlyph[] = [];

  lines.forEach((line, lineIndex) => {
    const run = font.layout(line);
    if (run.direction !== 'ltr') throw new ToolError('unsupportedText');
    // A .notdef glyph means the font has no outline for at least one accepted
    // character. Reject the run rather than drawing a visible missing glyph.
    if (run.glyphs.some((glyph) => glyph.id === 0)) throw new ToolError('unsupportedText');

    let pen = 0;
    const positions = run.positions ?? [];
    run.glyphs.forEach((glyph, index) => {
      const position = positions[index];
      if (!position) return;

      glyphs.push({
        glyphId: glyph.id,
        advance: position.xAdvance * em,
        xOffset: position.xOffset * em,
        yOffset: position.yOffset * em,
        pen,
        line: lineIndex,
        index,
      });
      pen += position.xAdvance * em;
    });
  });

  return { glyphs, lines };
}

let cachedFont: Uint8Array | null = null;
let pendingFont: Promise<Uint8Array> | null = null;

/**
 * Loads the font from the same origin. Called inside PDF workers, so the font
 * asset is never fetched by a server and never depends on a third-party CDN.
 */
export function loadBengaliFontBytes(
  basePath: string = process.env.NEXT_PUBLIC_BASE_PATH ?? '',
): Promise<Uint8Array> {
  if (cachedFont) return Promise.resolve(cachedFont);
  if (pendingFont) return pendingFont;

  pendingFont = (async () => {
    const prefix = basePath.replace(/\/$/, '');
    const response = await fetch(`${prefix}/fonts/NotoSansBengali-Variable.ttf`, {
      cache: 'force-cache',
    });
    if (!response.ok) {
      throw new ToolError('failed');
    }
    cachedFont = new Uint8Array(await response.arrayBuffer());
    return cachedFont;
  })().finally(() => {
    pendingFont = null;
  });

  return pendingFont;
}
