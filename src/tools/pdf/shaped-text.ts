import {
  PDFHexString,
  TextRenderingMode,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  PDFArray,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  setCharacterSpacing,
  setCharacterSqueeze,
  setFillingColor,
  setFontAndSize,
  setGraphicsState,
  setTextMatrix,
  setTextRenderingMode,
  setTextRise,
  setWordSpacing,
  type Color,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { beginActualText, endActualText } from './actual-text';
import type { ShapedBengaliText } from './bengali';
import { ToolError } from '@/tools/tool-error';

export type ShapedDrawOptions = {
  x: number;
  y: number;
  size: number;
  rotate: number;
  color: Color;
  opacity?: number;
  lineHeight?: number;
};

const toHexGlyph = (glyphId: number): string => glyphId.toString(16).padStart(4, '0').slice(-4);

/**
 * Draws a shaped run with a text matrix per line and `TJ` adjustments for the
 * glyph positions. The glyph IDs and offsets come from fontkit's OpenType
 * layout; the surrounding ActualText span keeps the logical Unicode string for
 * extraction. `font.encodeText` is still called for each line so the same glyphs
 * are included in the subset and ToUnicode map that pdf-lib writes.
 */
export function drawShapedText(
  page: PDFPage,
  text: string,
  font: PDFFont,
  shaped: ShapedBengaliText,
  options: ShapedDrawOptions,
): void {
  // The subset embedder remaps original glyph ids to compact ids. Reuse its
  // encoded output line by line so the ids we draw are exactly the ids in the
  // subset and its ToUnicode map.
  const subsetIds = shaped.lines.map((line) =>
    (font.encodeText(line).asString().match(/.{4}/g) ?? []).map((id) => Number.parseInt(id, 16)),
  );

  const fontKey = page.node.newFontDictionary(font.name, font.ref);
  const radians = (options.rotate * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const lineHeight = options.lineHeight ?? options.size * 1.2;
  const opacity = options.opacity;

  let graphicsStateKey: ReturnType<typeof page.node.newExtGState> | undefined;
  if (opacity !== undefined && opacity < 1) {
    graphicsStateKey = page.node.newExtGState(
      'GS',
      page.doc.context.obj({ Type: 'ExtGState', ca: opacity, CA: opacity }),
    );
  }

  beginActualText(page, text);
  try {
    page.pushOperators(pushGraphicsState());
    try {
      if (graphicsStateKey) page.pushOperators(setGraphicsState(graphicsStateKey));
      page.pushOperators(
        setFillingColor(options.color),
        beginText(),
        setFontAndSize(fontKey, options.size),
        setCharacterSpacing(0),
        setWordSpacing(0),
        setCharacterSqueeze(100),
        setTextRise(0),
        setTextRenderingMode(TextRenderingMode.Fill),
      );

      for (let lineIndex = 0; lineIndex < shaped.lines.length; lineIndex += 1) {
        const lineY = -lineIndex * lineHeight;
        const x = options.x - lineY * sin;
        const y = options.y + lineY * cos;
        page.pushOperators(setTextMatrix(cos, sin, -sin, cos, x, y));

        const lineGlyphs = shaped.glyphs.filter((item) => item.line === lineIndex);
        const lineSubsetIds = subsetIds[lineIndex] ?? [];
        if (lineSubsetIds.length !== lineGlyphs.length) {
          throw new ToolError('unsupportedText');
        }

        let array = PDFArray.withContext(page.doc.context);
        let currentPen = 0;
        let groupY: number | null = null;

        const flush = () => {
          if (array.size() === 0) return;
          page.pushOperators(
            setTextRise((groupY ?? 0) * options.size),
            PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [array]),
          );
          array = PDFArray.withContext(page.doc.context);
        };

        for (const glyph of lineGlyphs) {
          const subsetId = lineSubsetIds[glyph.index];
          if (subsetId === undefined) throw new ToolError('unsupportedText');

          if (groupY === null || Math.abs(glyph.yOffset - groupY) > 1e-9) {
            flush();
            groupY = glyph.yOffset;
          }

          const target = glyph.pen + glyph.xOffset;
          const delta = target - currentPen;
          if (Math.abs(delta) > 1e-6) array.push(PDFNumber.of(-delta * 1000));
          array.push(PDFHexString.of(toHexGlyph(subsetId)));
          currentPen = target + glyph.advance;
        }

        flush();
      }

      page.pushOperators(endText());
    } finally {
      page.pushOperators(popGraphicsState());
    }
  } finally {
    endActualText(page);
  }
}
