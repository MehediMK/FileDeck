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
  not perform OCR.
- **Page numbers and watermarks** use the built-in Helvetica font. They support Latin text
  only; Bengali or other non-WinAnsi characters are rejected with a clear message rather
  than drawn as broken glyphs. Bengali shaping arrives in Phase 5.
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
- **Text fonts.** Added and replacement text uses Helvetica with WinAnsi encoding. Bengali
  and other non-Latin text is blocked in the UI with a Phase 5 explanation; delete still
  works. Text inside source images and scanned pages cannot be edited.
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

- Bengali PDF text shaping needs HarfBuzz. `pdf-lib`'s `drawText` alone does not shape
  conjuncts, so Phase 3 page numbers and watermarks, and Phase 4 PDF editor text, use
  Helvetica and accept WinAnsi text only. Bengali shaping arrives in Phase 5.
- **Bijoy→Unicode is ready.** It covers the common Bijoy/Sutonny MJ mapping and reorders
  pre-base vowels, but unusual conjuncts or custom legacy fonts can need manual correction;
  the UI says so.
- OCR accuracy for Bengali is lower than English, especially on low-resolution scans. OCR
  is not part of Phase 4.
- PDFs produced from legacy non-Unicode Bengali fonts may extract as garbage. `pdf2txt`
  surfaces the extracted text rather than pretending it is valid Unicode.

## AI tools

- AI tools are the only features that send content off-device. They require an explicit
  acknowledgement per session and show a notice before every first run.
- Output can be wrong. The UI labels it as a draft and never auto-saves it.
- Rate limits and provider quotas mean these tools are not "unlimited"; only local tools
  are.

## Browser support

- Modern evergreen browsers only. Web Workers, WebAssembly, Canvas/OffscreenCanvas and
  File APIs are required. Chromium and the Pixel 7 profile are covered locally; WebKit is
  covered in CI once its host libraries are installed.
- PDF.js cmaps, standard fonts, ICC profiles and WebAssembly decoders are self-hosted under
  `public/pdfjs/`. They are loaded only when a PDF needs them and never from a CDN.
- iOS Safari may reload background tabs and drop in-memory files; users should keep the
  tab open until the download starts.
- Private browsing can block `localStorage`; theme and acknowledgement choices then apply
  only to the current page.
