# Dependencies and licences

Pinned versions are installed in `package.json`. Libraries marked "planned" are added in
the phase that first uses them, at a version pinned at that time. No AGPL code is used.

## Installed in Phase 0

| Package                     | Version | Licence    | Purpose                           |
| --------------------------- | ------- | ---------- | --------------------------------- |
| next                        | 16.4.2  | MIT        | App Router, static rendering, API |
| react / react-dom           | 19.3.1  | MIT        | UI                                |
| next-intl                   | 4.14.9  | MIT        | en/bn routing and messages        |
| tailwindcss                 | 4.3.3   | MIT        | Styling and tokens                |
| @tailwindcss/postcss        | 4.3.3   | MIT        | Tailwind pipeline                 |
| typescript                  | 5.9.3   | Apache-2.0 | Type checking                     |
| eslint                      | 9.39.5  | MIT        | Linting                           |
| eslint-config-next          | 16.4.2  | MIT        | Next.js lint rules                |
| prettier                    | 3.9.10  | MIT        | Formatting                        |
| prettier-plugin-tailwindcss | 0.8.1   | MIT        | Class ordering                    |
| vitest                      | 5.0.5   | MIT        | Unit tests                        |
| @playwright/test            | 1.64.1  | Apache-2.0 | End-to-end tests                  |
| @types/node, @types/react*  | pinned  | MIT        | Type definitions                  |

## Installed in Phase 3

| Package         | Version | Licence    | Purpose                                            |
| --------------- | ------- | ---------- | -------------------------------------------------- |
| @cantoo/pdf-lib | 2.11.1  | MIT        | PDF create/modify/encrypt/decrypt                  |
| pdfjs-dist      | 6.4.299 | Apache-2.0 | PDF parse, render, thumbnails, text, rasterisation |

`@cantoo/pdf-lib` is a maintained fork of `pdf-lib`. The stock package cannot read or
write encrypted PDFs, so protect and unlock need the fork. The API is otherwise compatible.
`pdfjs-dist` pulls `@napi-rs/canvas` as an optional Node dependency; it is not used by the
browser bundle.

PDF.js runtime assets are copied verbatim from `pdfjs-dist` into `public/pdfjs/`:

| Folder            | Size | Purpose                                    |
| ----------------- | ---- | ------------------------------------------ |
| `cmaps/`          | 1.7M | CJK character maps for PDFs that need them |
| `standard_fonts/` | 820K | Fallback for the PDF standard 14 fonts     |
| `wasm/`           | 1.6M | JBIG2, OpenJPEG and other image decoders   |
| `iccs/`           | 24K  | Colour profile compatibility               |
| `LICENSE`         | —    | Apache-2.0 notice for the copied assets    |

They are served from the site origin under `NEXT_PUBLIC_BASE_PATH` (empty at the site root).
No PDF.js request goes to a CDN. `public/pdfjs/**` is excluded from Prettier and ESLint
because it is vendored, unmodified upstream code.

## Installed in Phase 4

| Package             | Version | Licence | Purpose                                      |
| ------------------- | ------- | ------- | -------------------------------------------- |
| fflate              | 0.8.3   | MIT     | ZIP create/extract and compression streams   |
| qrcode              | 1.5.4   | MIT     | QR matrix and canvas/PNG rendering           |
| bijoy2unicode       | 1.0.2   | MIT     | Legacy Bijoy/Sutonny MJ → Unicode conversion |
| @types/qrcode (dev) | 1.5.6   | MIT     | Type definitions for `qrcode`                |

ZIP creation and extraction both run inside `data.worker.ts`. `fflate` is used in two
passes for extraction: the central directory is read first under entry/size limits, then
only the validated entries are decompressed. QR generation stays on the main thread because
it draws to a canvas; the input is short and the work is bounded.

## Installed in Phase 5

| Package         | Version | Licence | Purpose                                               |
| --------------- | ------- | ------- | ----------------------------------------------------- |
| @cantoo/fontkit | 2.0.12  | MIT     | OpenType layout and custom-font embedding for pdf-lib |
| resend          | 6.34.1  | MIT     | Server-only transactional email for the contact form  |

`@cantoo/pdf-lib` only embeds custom TTF fonts after `doc.registerFontkit(fontkit)` is
called. The PDF workers fetch the self-hosted Noto Sans Bengali file, register fontkit,
shape the run, embed a subset and position each glyph with `TJ` adjustments and text rise
so GPOS offsets survive.
This is the shaping path used at runtime; a separate HarfBuzz runtime is not bundled. The
result stays selectable PDF text, and `ActualText` carries the logical Unicode string for
viewers that support it.

`resend` is imported only from `src/app/api/contact/route.ts`. The API key is read from
`RESEND_API_KEY` on the server and must never use a `NEXT_PUBLIC_` name. Without server
configuration the contact page uses the mailto fallback.

## Installed in Phase 6

No new runtime dependency was added for the AI tools. The provider call is a plain `fetch`
from the server route, so the API key and provider endpoint never enter the browser bundle.

## Planned — client-side tools

| Package         | Planned version | Licence    | Phase | Purpose                    |
| --------------- | --------------- | ---------- | ----- | -------------------------- |
| tesseract.js    | 7.0.0           | Apache-2.0 | 7     | English/Bengali OCR (lazy) |
| exceljs         | pinned in 7     | MIT        | 7     | CSV <-> XLSX data tools    |
| fast-xml-parser | pinned in 7     | MIT        | 7     | XML <-> JSON               |

Image compression is written in-house on the Canvas API rather than pulling a wrapper
library. CSV and JSON parsing are in-house: the CSV reader tracks quotes and embedded line
breaks, and a small strict JSON parser supplies line/column positions for errors. There is
no spreadsheet formula engine.

## Fonts and data assets

| Asset                           | Licence     | Use                              |
| ------------------------------- | ----------- | -------------------------------- |
| `NotoSansBengali-Variable.ttf`  | SIL OFL 1.1 | Bengali UI and shaped PDF output |
| `public/fonts/OFL.txt`          | SIL OFL 1.1 | Font licence notice              |
| Noto Sans (system fallback)     | SIL OFL 1.1 | Cross-platform Latin fallback    |
| pdf.js cmaps/standard fonts     | Apache-2.0  | Self-hosted PDF compatibility    |
| tesseract traineddata (Phase 7) | Apache-2.0  | eng + ben OCR, self-hosted       |

## Explicitly excluded

- **MuPDF** — AGPL, incompatible with this project's licensing direction.
- **Google Fonts / CDN runtime loading** — fonts and cmaps are self-hosted to keep the
  CSP at `default-src 'self'`.
- **HarfBuzz WASM** — evaluated during Phase 5. The embedded `pdf-lib` + fontkit text path
  already shapes Bengali, keeps text selectable and avoids a second WASM bundle. See
  `docs/LIMITATIONS.md` for the trade-off.
- **Third-party analytics** — none in Phase 0. If added later, it must be cookieless and
  disclosed in `/privacy`.

## Installed in Phase 8

| Package              | Version | Licence    | Purpose                                   |
| -------------------- | ------- | ---------- | ----------------------------------------- |
| @axe-core/playwright | 4.14.0  | MPL-2.0    | WCAG A/AA browser audits                  |
| sharp                | 0.35.5  | Apache-2.0 | Build-time icon and social-card rendering |

`sharp` runs only through `npm run assets` and is never imported by application code.
