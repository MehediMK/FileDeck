type JsonLdProps = {
  data: Record<string, unknown>;
};

/**
 * Renders schema.org data. `<` is escaped so a translated string can never
 * close the script element early.
 */
export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }}
    />
  );
}
