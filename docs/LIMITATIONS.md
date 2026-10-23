# Limitations

Honest limits, by area. This file is updated with every tool phase.

## Word count (ready)

- Accepts TXT, Markdown, CSV, JSON, LOG and TSV up to **5 MB**, or pasted text.
- The live preview is skipped above 200,000 characters to keep the main thread responsive;
  the worker still analyses the full text.
- Characters are counted as Unicode code points, not grapheme clusters. Combining marks
  count separately.
- Paragraphs are separated by line breaks. A sentence ends at `.`, `!`, `?` or `।`; text
  with no sentence punctuation counts as one sentence.
- Reading time assumes 200 words per minute and is an estimate, not a promise.
- Counting runs locally in a Web Worker. The report is generated in the browser; no file
  or text is uploaded.

## PDF tools (ready)

- **Limits.** Up to 20 PDFs per merge, 100 MB per file and 100 output files. Split, PDF to
  images, strong compression and other multi-file jobs stop with a plain-language limit
  error beyond that.
- **Encryption.** Protect and unlock use AES-256 through `@cantoo/pdf-lib`. A password of
  at least four characters is required; the owner password defaults to the user password.
  Permissions such as "no printing" are requests that some viewers ignore, and no PDF
  password can prevent screen capture.
- **Unlocking.** The user must know the current password. This is not a password cracker
  and it cannot recover a forgotten password.
- **Safe compression** rewrites object streams without touching page content. It can make
  a file slightly larger; keep the original in that case.
- **Strong compression** renders each selected page to a JPEG and rebuilds the PDF. This
  usually shrinks scans, but selectable text, links, forms and annotations are lost. The UI
  says so before the run. It is not OCR and does not improve scan quality.
- **PDF → images** renders at 96, 150 or 300 DPI and caps the job at 100 pages. Large pages
  at 300 DPI can exhaust memory on phones; the job then reports an out-of-memory message.
- **PDF → text** preserves the order returned by PDF.js, which may interleave columns,
  headers and footers. Scanned PDFs without a text layer produce little or no text. It does
  not perform OCR. PDF.js does not honour the `ActualText` entry used by exported Bengali
  text, so a pre-base vowel can come back in visual order and a mark may split the cluster.
  Poppler-based tools that do honour `ActualText` return the logical string.
- **Page numbers** use Helvetica and Latin digits. There is no custom font, Bengali numeral
  or arbitrary prefix/suffix option.
- **Watermarks** use Helvetica for Latin text and the embedded Noto Sans Bengali subset for
  Bengali. Emoji and scripts outside Latin/Bengali are rejected with a clear message rather
  than drawn as missing glyphs. Bengali is shaped through OpenType layout before drawing.
  A long label is reduced so its rotated bounding box fits inside the page.
- **Watermark opacity** is a visual overlay, not a cryptographic guarantee. Removing a
  watermark from a PDF is possible with other tools.
- **Metadata** changes the document information dictionary only. Some producers keep their
  own copy of these values elsewhere.
- **Page rotation** changes the page's rotation entry; it does not rewrite content streams
  or annotations that assume the old orientation.
- **JPG/PNG → PDF** embeds the image as-is. It does not auto-rotate EXIF orientation, run
  OCR, or reduce the image size first. Very large images may need resizing beforehand.
- **Document-level features.** Merge, split, extract, remove, organise and rotate copy
  pages into a new document. Page content and page annotations are kept, but document
  outlines/bookmarks, attachments, page labels and AcroForm field definitions may not
  survive. Flatten forms or use a dedicated editor when those matter.
- **Signatures.** Any edit, including page numbers, metadata or compression, invalidates
  existing digital signatures. The tools do not re-sign documents.
- **Output names** are derived from the first input file. Bengali letters and combining
  marks are preserved; separators that are unsafe on common filesystems become hyphens.

## File and data tools (ready)

- **CSV↔JSON.** Delimiters are comma, tab, semicolon or pipe. Quoted fields, escaped
  quotes and line breaks inside quoted fields are supported. JSON→CSV expects an array of
  objects (or a single object); nested objects and arrays become JSON strings in a cell.
  Headers are made unique. Type detection turns numbers, booleans and `null` into JSON
  values, but identifiers with leading zeroes stay text. There is no spreadsheet formula
  evaluation.
- **JSON format.** The parser is strict JSON, not JSON5 or JavaScript object literals.
  Comments, trailing commas, `NaN` and unquoted keys are rejected with a line and column.
  Duplicate object keys are accepted; the last value wins.
- **Base64.** Encoding uses UTF-8. Decoding accepts the standard and URL-safe alphabets,
  optional padding and a `data:…;base64,` prefix. Invalid characters or impossible padding
  produce a translated error. This is encoding, not encryption.
- **Change case.** Works on Unicode text. Sentence and title case are deliberately simple
  rules, not natural-language title detection; acronyms and names may need manual edits.
- **Hashes.** SHA-256, SHA-384 and SHA-512 use Web Crypto. Up to 100 MB per file and
  100 MB per text input. A hash verifies integrity; it does not prove who created a file.
- **Passwords.** Generated with `crypto.getRandomValues`, with at least one character from
  every selected class. Length 8–128 and up to 10 passwords at once. Entropy is an
  estimate, not a guarantee against a compromised device or weak storage. There is no
  password manager or recovery feature.
- **QR codes.** Messages are capped at 2,000 characters, but the real capacity depends on
  the chosen error-correction level and byte length. A message that fits the textarea may
  still be too large for a QR symbol; the tool then explains the capacity failure. Scannable
  output also depends on print size and contrast.
- **ZIP creation.** Up to 100 files, 200 MB of input and 100 MB archive size. Entry names are
  flattened and made safe for common filesystems. Compression level changes size and speed,
  not integrity.
- **ZIP extraction.** Inspects the central directory before decompression, then enforces
  100 entries and 200 MB of claimed output. Encrypted ZIP entries and unsupported
  compression methods are rejected. It does not preserve macOS resource forks, extended
  attributes or symlinks.
- **Bijoy→Unicode.** The MIT `bijoy2unicode` mapping covers the common Bijoy/Sutonny MJ
  character set and handles pre-base vowels, reph and conjuncts. Custom legacy fonts,
  unusual ligatures and mixed encoding can still need manual correction. Keep a copy of
  the original text.

## PDF editor (ready)

- **Adding objects.** Supports text, PNG/JPEG images, rectangles, ellipses, arrows,
  highlights and freehand drawing, with select, move, resize, delete, page navigation,
  zoom and 40-step undo/redo. Overlays become ordinary PDF page content; they are not
  editable PDF annotations or form fields.
- **Text fonts.** Added and replacement text uses Helvetica for Latin text and the embedded
  Noto Sans Bengali subset for Bengali. Other scripts and emoji are rejected rather than
  drawn as missing glyphs; delete still works. Text inside source images and scanned pages
  cannot be edited. Bengali is shaped with OpenType layout, and `ActualText` preserves the
  logical string for copy/paste in viewers that support it.
- **Existing text removal.** The editor removes text-showing operators (`Tj`, `TJ`, `'`,
  `"`) from the page content stream instead of painting a cover rectangle. This only works
  when PDF.js text items pair one-to-one with those operators. Text inside Form XObjects,
  optional-content groups, patterns, clipped fragments, complex encodings or unusual
  layouts may not match; the page then becomes read-only and says so.
- **Touch-up limits.** Removing an operator does not reflow surrounding text, so gaps can
  remain. It does not remove images, vector glyphs, annotations or OCR layers. Replacing text
  can change its width; the new text is not auto-fitted.
- **Rotated pages.** Objects are placed through the PDF.js viewport, so click positions map
  back to page coordinates. A rectangle drawn on a heavily rotated page can still appear
  as an axis-aligned box around the rotated view; check the export before relying on precise
  placement.
- **Forms and signatures.** Existing AcroForm field appearances are not regenerated. Any
  edit invalidates existing digital signatures. The editor does not sign or certify PDFs.
- **Unchanged pages.** Pages without edits keep their original content streams. Full
  byte-for-byte file equality is not guaranteed because `pdf-lib` rewrites object streams,
  the cross-reference table and metadata ordering.
- **Memory and speed.** Files up to 100 MB are accepted. Export copies the source for the
  worker and can need two to three times the file size in memory; very large files may fail
  with an out-of-memory message. Rendering is capped by browser canvas limits.
- **PDF/A and repair.** Strict PDF/A conversion and deep repair are not available; they need
  heavy validation tooling.
- **No MuPDF.** MuPDF is AGPL and is not used anywhere in this project.

## Office formats (Tier 4)

`word2pdf`, `ppt2pdf`, `excel2pdf`, `pdf2word`, `pdf2ppt`, `pdf2excel` are **not**
feasible with high fidelity fully in the browser. Office layout depends on proprietary
engines, fonts and pagination. They will not be built unless explicitly requested; the
honest options are a server-side LibreOffice worker (content leaves the device and must be
disclosed) or a limited best-effort converter with clear warnings. The default is not to
ship them.

`.docx`/`.xlsx` _data_ tools (CSV <-> Excel, text extraction) are feasible client-side with
`exceljs` and belong to Tier 2.

## Image tools (ready)

- JPG, PNG and WebP up to 50 MB each. The browser must support decoding the source format;
  Safari and older browsers may fall back to JPG for WebP output or refuse the file.
- Resize and crop keep the source format. Convert and rotate let the user choose JPG, PNG
  or WebP. JPEG has no alpha channel, so transparency is flattened to white.
- Resize uses high-quality canvas interpolation. Upscaling adds pixels but not detail; the
  UI calls it "enlarge", not "AI upscale".
- Compression re-encodes the image and may make an already optimised file larger. The UI
  says to keep the original in that case. It does not optimise PNG losslessly.
- Crop takes exact pixel values or a preset ratio. Values outside the image are rejected
  rather than silently clamped.
- EXIF orientation is applied before processing, but EXIF metadata (camera, location,
  capture date) is not copied to the output. Exporting is therefore also a small privacy
  cleanup.
- Colour profiles are not fully preserved by Canvas export. Very large images (over roughly
  80 MP) can exhaust mobile browser memory; failures are reported in plain language.
- The browser Canvas limit is enforced before allocation. Extremely large output requests
  are refused with a message rather than crashing the tab.

## Bengali

- **Ready for watermarks and editor text.** The variable Noto Sans Bengali font is
  self-hosted and embedded only when Bengali text is present. `@cantoo/fontkit` supplies
  the OpenType shaping; this is a deliberate embedded-text path rather than a separate
  HarfBuzz runtime, which keeps text selectable and avoids a second shaping engine.
- **Glyph offsets are applied, not discarded.** pdf-lib's normal `drawText` emits one
  text-showing operator and ignores GPOS x/y offsets, which moves Bengali marks and reph.
  The shaped path positions each glyph with `TJ` adjustments and text rise instead of one
  plain text-showing call. This is also why the output contains more operators than a
  Latin-only export. Accepted text is also checked against the font's cmap, so a character
  without an outline is rejected rather than drawn as a missing glyph.
- Conjuncts such as ক্ষ and জ্ঞ, reph and pre-base vowels are shaped by the font engine.
  The output is still a PDF, not a word processor: text does not reflow, and very unusual
  clusters should be checked in the exported file.
- **Extraction is viewer-dependent.** Exported Bengali text is wrapped in `ActualText` so
  Poppler and viewers that honour it copy the logical string. PDF.js ignores `ActualText`,
  so the in-app PDF → text tool can reorder a pre-base vowel. This is a PDF.js limitation,
  not a reason to re-encode the source text.
- **Bijoy→Unicode is ready.** It covers the common Bijoy/Sutonny MJ mapping and reorders
  pre-base vowels, but unusual conjuncts or custom legacy fonts can need manual correction;
  the UI says so.
- OCR is not part of Phase 5. When it arrives, Bengali accuracy will be lower than English,
  especially on low-resolution scans.
- PDFs produced from legacy non-Unicode Bengali fonts may extract as garbage. The PDF → text
  tool surfaces the extracted text rather than pretending it is valid Unicode.

## Contact form

- The form sends the name, email address, optional subject and message to the FilePolish
  server, which delivers them through **Resend**. This is the only non-AI route that sends
  user text. The form says so before submission and links to the privacy policy.
- The server validates lengths and email syntax, checks the request origin, ignores a
  filled honeypot field and applies a small in-memory rate limit. Serverless instances do
  not share that counter, so it is a speed bump, not a guarantee.
- Do not send passwords, identity documents or sensitive files. There are no attachments.
  Email is not end-to-end encrypted; FilePolish does not log the message, but Resend and the
  receiving mailbox provider may retain delivery metadata under their own policies.
- Without `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` and a recipient, the page falls back to a
  mailto draft when `NEXT_PUBLIC_CONTACT_EMAIL` is set, or shows a "being finalised" notice.
  The sender domain must be verified in Resend before production use.
- Contact, privacy, terms and cookies pages remain drafts pending legal review.

## AI tools

- The AI tools are one of the two routes that carry user content. The client extracts PDF
  text locally and sends only the extracted text; PDF bytes and images are never uploaded.
  Writing tools send only the text in the textarea.
- The shared `/api/ai` route requires an explicit consent acknowledgement per browser
  session, validates the tool slug and options, checks the origin, applies an in-memory
  rate limit and forwards the request to an OpenAI-compatible chat endpoint with
  streaming.
- Input is bounded by tool: writing and PDF summaries accept 40,000 characters; PDF
  translation accepts 12,000 characters because its output is longer. PDF text work is
  capped at 80 pages and 100 MB per file. The provider request timeout is 45 seconds.
- The rate limiter is in memory and per serverless instance, so it is a speed bump, not a
  distributed quota. It does not make the AI tools "unlimited".
- Prompts and results are not logged by FilePolish. The configured AI provider's retention
  and privacy policies still apply, so clients should not send passwords, ID numbers or
  sensitive personal data.
- The provider must be configured with server-only `AI_API_KEY`, `AI_MODEL` and
  `AI_BASE_URL` (OpenAI-compatible `/chat/completions`); without them the tools return a
  friendly unavailable state rather than fake output.
- Output is streamed from the provider and labelled "AI generated". It can be wrong, and
  FilePolish does not store or auto-save it; users choose whether to copy or download it.
- Provider model behaviour is not deterministic and cannot be guaranteed by FilePolish:
  formatting, length and tone may vary. PDF summary quality depends on the quality of the
  PDF text layer; scanned pages without text need OCR, which is not available in this
  phase.
- PDF text extraction can reorder a pre-base vowel because PDF.js ignores `ActualText`.
  Legacy Bengali PDFs may extract as garbage and then be summarised or translated badly.
- PDF translation output is capped by max_tokens and the input limit, so long documents
  need to be split across page ranges rather than translated in one run.

## Contact form

## Browser support

- Modern evergreen browsers only. Web Workers, WebAssembly, Canvas/OffscreenCanvas and
  File APIs are required. Chromium and the Pixel 7 profile are covered locally; WebKit is
  covered in CI once its host libraries are installed.
- PDF.js cmaps, standard fonts, ICC profiles and WebAssembly decoders are self-hosted under
  `public/pdfjs/`. They are loaded only when a PDF needs them and never from a CDN.
- Noto Sans Bengali is self-hosted at `public/fonts/NotoSansBengali-Variable.ttf` with its
  SIL OFL licence. It is fetched from the same origin by the UI and PDF workers.
- iOS Safari may reload background tabs and drop in-memory files; users should keep the
  tab open until the download starts.
- Private browsing can block `localStorage`; theme and acknowledgement choices then apply
  only to the current page.

## Phase 7 — Tier 2 tools

- **Flatten, grayscale and page-size** re-render every page to an image. Text, links and
  form fields stop being selectable; the UI states this before the job runs.
- **Redaction** searches the PDF text layer and removes matching show operators, then draws
  a black box over the same area. Scanned pages and text baked into images are not covered;
  the result screen tells users to verify every page before sharing.
- **Sign PDF** stamps a hand-drawn PNG. It is not a cryptographic signature or a certified
  seal, and the UI says so.
- **Fill forms** handles the AcroForm field types pdf-lib exposes (text, checkbox, dropdown,
  radio). XFA forms are unsupported. Flattening is attempted but some files cannot be
  flattened in place.
- **OCR** runs Tesseract locally with the bundled `eng` and `ben` models. Accuracy drops on
  skew, blur or handwriting; OCR reads rendered pages, so it is limited to 100 pages per run.
- **Upscale** doubles the canvas with smooth interpolation. It improves perceived softness
  but does not invent detail.
- **HTML→PDF** converts a structural subset (`h1`–`h6`, `p`, `li`, `blockquote`, `pre`,
  `br`). CSS, tables, images and scripts are ignored or dropped.
- **Markdown→PDF** supports headings, lists, quotes, fenced code and paragraphs; tables and
  inline images are skipped. Bengali text uses the bundled shaped font.
- **XML→JSON** validates XML first and rejects malformed input; entity handling follows
  fast-xml-parser defaults rather than DTD rules.
- **CSV↔Excel** runs `exceljs` in the data worker; very large workbooks are still bounded by
  browser memory and the 50 MB input limit.
- **Workflows** chain grayscale, page numbers and a light re-save. Heavy raster compression
  is deliberately not bundled.

## PWA and offline mode

- The service worker caches the shell, visited pages, tool chunks and static assets such as
  OCR models. It never caches user files or API responses. Clearing site data removes the
  cache, and Incognito windows usually disable service workers.
- A **first** visit happens before the worker controls the page, so that exact page is not
  available offline until it has been opened once while the worker is active. The offline
  page explains this and links back to the tools.
- Offline AI tools cannot work: they need the network by definition. Local PDF, image and
  data tools keep working for pages and workers already cached.
- The install button appears only when the browser fires `beforeinstallprompt` (Chromium
  family). Safari users can still use "Add to Home Screen" from the share menu; Firefox
  desktop does not install PWAs.
- The worker deletes caches from older versions on activation. A deployment that changes
  caching rules should bump `VERSION` in `public/sw.js`.

## Deployment

- `output: 'export'` is not possible: `/api/ai`, `/api/contact`, locale redirects and the
  security headers need a Node/serverless runtime. Vercel (recommended) or a Node host
  behind a CDN are the supported shapes. See `docs/DEPLOYMENT.md`.
- The contact and AI rate limiters are per instance and in memory, not distributed.
- Lighthouse/Search Console/DNS steps need the owner's domain and account access; the
  repository ships the configuration and automated budget/a11y checks, not a live deploy.

## Donation widget

- The Support Me button appears on every page, but nothing from Support Kori loads until
  it is chosen. After that, `supportkori.com` receives the page URL, may set its own
  cookies and uses its own services (including Google Firestore and Meta). FilePolish's privacy and
  cookies pages say so explicitly.
- The widget is unavailable offline and is not cached by the service worker. Inside its
  iframe, payment-gateway navigation is governed by the provider; if a gateway origin is
  blocked, add it to `frame-src` in `next.config.mjs`.
