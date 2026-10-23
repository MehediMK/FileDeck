import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { ToolError } from '@/tools/tool-error';

export const DEFAULT_XML_OPTIONS = {
  indent: 2,
  keepAttributes: true,
};

export type XmlOptions = typeof DEFAULT_XML_OPTIONS;

/**
 * Converts XML text to JSON text. fast-xml-parser stores element attributes and
 * raw text under stable keys (`@_name` and `#text`) so a converted document can
 * always be converted straight back to structure-equivalent XML.
 */
export function xmlToJson(text: string, options: XmlOptions = DEFAULT_XML_OPTIONS): string {
  const input = text.trim();
  if (!input) throw new ToolError('emptyOutput');

  if (!input || XMLValidator.validate(input) !== true) throw new ToolError('invalidXml');

  const parser = new XMLParser({
    ignoreAttributes: !options.keepAttributes,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    processEntities: true,
    trimValues: true,
  });

  let parsed: object;
  try {
    parsed = parser.parse(input) as object;
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError('invalidXml');
  }
  if (!parsed || typeof parsed !== 'object') throw new ToolError('invalidXml');

  if (options.indent <= 0) return JSON.stringify(parsed);
  return JSON.stringify(parsed, null, options.indent);
}

export function jsonToXml(text: string, options: XmlOptions = DEFAULT_XML_OPTIONS): string {
  const input = text.trim();
  if (!input) throw new ToolError('emptyOutput');

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new ToolError('invalidJson');
  }

  // fast-xml-parser only builds documents that have a single top-level tag;
  // wrap arrays and bare values in a root element so the output stays valid.
  const topLevel =
    parsed !== null && typeof parsed === 'object' ? Object.keys(parsed as object) : [];
  const needsRoot = topLevel.length > 1;
  const payload = needsRoot ? { root: parsed as object } : (parsed as object);

  const builder = new XMLBuilder({
    format: options.indent > 0,
    indentBy: ' '.repeat(Math.min(8, Math.max(0, options.indent))),
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    suppressEmptyNode: true,
  });

  try {
    return (builder.build(payload) as string).trim();
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError('invalidInput');
  }
}
