import {
  PDFArray,
  PDFHexString,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  type PDFPage,
} from '@cantoo/pdf-lib';

/** UTF-16BE with a BOM, as required by the PDF ActualText entry. */
export function toActualTextHex(text: string): string {
  let hex = 'FEFF';

  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined) continue;

    if (codePoint <= 0xffff) {
      hex += codePoint.toString(16).padStart(4, '0');
      continue;
    }

    const offset = codePoint - 0x10000;
    hex += (0xd800 + (offset >> 10)).toString(16).padStart(4, '0');
    hex += (0xdc00 + (offset & 0x3ff)).toString(16).padStart(4, '0');
  }

  return hex.toUpperCase();
}

/** Starts a marked-content span carrying the logical Unicode string. */
export function beginActualText(page: PDFPage, text: string): void {
  const properties = page.doc.context.obj({
    ActualText: PDFHexString.of(toActualTextHex(text)),
  });

  page.pushOperators(
    PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
      PDFName.of('Span'),
      // pdf-lib serialises PDFDict operands correctly, but its public operator
      // argument union omits them. BDC requires the property-list dictionary.
      properties as unknown as PDFArray,
    ]),
  );
}

export function endActualText(page: PDFPage): void {
  page.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent));
}
