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

## PDF editor (Phase 4, not ready)

- **Text editing fidelity.** Editing existing PDF text means rewriting content-stream
  operators. Embedded or subset fonts are preserved when possible; unknown encodings fall
  back to a close standard font and the UI says which fallback was used. Complex layouts,
  rotated text and text inside forms may not be editable.
- **Byte equality.** Pages the user did not touch should keep equivalent content streams.
  Full byte-for-byte file equality is not guaranteed because cross-reference tables and
  object ordering may be rewritten by `pdf-lib`.
- **Scanned PDFs.** No text layer means no text editing. The editor offers to run OCR
  first; OCR output is a new text layer and is not pixel-perfect.
- **PDF/A, repair.** Strict PDF/A conversion and deep repair are not planned client-side;
  they need heavy validation tooling.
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
  conjuncts, so Phase 3 page numbers and watermarks use Helvetica and accept Latin text
  only. Bengali shaping arrives in Phase 5.
- Legacy Bijoy/ANSI documents may use font-specific glyph mappings. `bijoy2unicode` covers
  the common mapping and reorders pre-base vowels, but unusual conjuncts or custom fonts
  can need manual correction. The UI will say so.
- OCR accuracy for Bengali is lower than English, especially on low-resolution scans.
- PDFs produced from legacy non-Unicode Bengali fonts may extract as garbage. `pdf2txt`
  and `pdf2md` surface a warning instead of pretending the text is valid.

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
