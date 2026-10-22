/** Bengali block plus the joiners and dotted circle used by complex text. */
const BENGALI_TEXT = /[\u0980-\u09ff\u200c\u200d\u25cc]/;

/**
 * Latin-1 text is supported by the standard PDF fonts. With the embedded Noto
 * Sans Bengali font we also support Bengali, its punctuation and the common
 * typographic marks that appear in Bengali copy. This is a script gate; the
 * selected font is checked separately for an actual outline. Scripts outside
 * this set are rejected rather than drawn as missing glyphs.
 */
const SUPPORTED_PDF_TEXT =
  /^[\u0000-\u00ff\u0964-\u0965\u0980-\u09ff\u200c\u200d\u2010-\u2027\u2030\u2032-\u2037\u20b9\u25cc\ufe00-\ufe0f]*$/u;

/** True when the string contains Bengali script. */
export function containsBengali(text: string): boolean {
  return BENGALI_TEXT.test(text);
}

/** True when the embedded PDF fonts cannot draw part of the string. */
export function hasUnsupportedPdfText(text: string): boolean {
  return !SUPPORTED_PDF_TEXT.test(text);
}
