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

## PDF

- **Text editing fidelity.** Editing existing PDF text means rewriting content-stream
  operators. Embedded or subset fonts are preserved when possible; unknown encodings fall
  back to a close standard font and the UI says which fallback was used. Complex layouts,
  rotated text and text inside forms may not be editable.
- **Byte equality.** Pages the user did not touch should keep equivalent content streams.
  Full byte-for-byte file equality is not guaranteed because cross-reference tables and
  object ordering may be rewritten by `pdf-lib`.
- **Scanned PDFs.** No text layer means no text editing. The editor offers to run OCR
  first; OCR output is a new text layer and is not pixel-perfect.
- **Encrypted PDFs.** Password-protected files can only be opened when the user supplies
  the password and the document permits extraction.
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

## Images

- Very large images (over ~80 MP) can exhaust mobile browser memory. The UI warns above a
  configurable threshold and reports out-of-memory failures in plain language.
- Colour profiles are not fully preserved by Canvas export. EXIF orientation is applied
  before processing.
- Upscaling is interpolation, not true detail recovery. The UI calls it "enlarge", not
  "AI upscale".

## Bengali

- Bengali PDF text shaping needs HarfBuzz. `pdf-lib`'s `drawText` alone does not shape
  conjuncts and will be used only for Latin text.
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

- Modern evergreen browsers only. Web Workers, WebAssembly, Canvas and File APIs are
  required.
- iOS Safari may reload background tabs and drop in-memory files; users should keep the
  tab open until the download starts.
- Private browsing can block `localStorage`; theme and acknowledgement choices then apply
  only to the current page.
