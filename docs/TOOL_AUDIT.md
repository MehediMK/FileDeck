# Tool audit

Automated pass over all 94 ready tools on 24 October 2026. Every page was rendered
from a production build at 1440px and 360px in English, and at 360px in Bengali.
The script checks layout width, horizontal overflow, touch-target sizes, serious or
critical axe violations, and browser console errors:

```bash
npm run build && npm run start -- -p 4350
node scripts/audit-tools.mjs
```

## What was already solid

- Every tool page uses the same 1152px container as the header and footer.
- No horizontal overflow in any tool, in either language, at 1440px or 360px.
- Workers, uploads and tool-specific controls mount without layout shifts.

## Fixed after the audit

- **Accessibility:** all 94 pages reported a serious `label-content-name-mismatch`
  from the Support Kori button. The widget is now loaded on request behind a native
  button whose visible “Support Me” text is also its accessible name, and the vendor's
  duplicate button is hidden. This removed all 188 desktop/mobile violations and stopped
  third-party connections on page load.
- **Missing AI option labels:** the 23 AI tools rendered raw keys such as
  `AiTools.language` and `AiTools.tone`. The controls now use the existing
  `languageLabel`, `toneLabel`, `lengthLabel` and `audienceLabel` messages.
- **XML tools:** `xml-to-json` and `json-to-xml` looked up dashed namespaces, so their
  labels showed `FileTools.xml-to-json`. They now use the `xmlToJson`/`jsonToXml`
  message objects.
- **Image to Base64:** added the missing drop-active message in both languages.
- **Touch targets:** “Use a sample” grew from 79×16 to at least 44px high, and the
  hash tool’s Text/File tabs from 36px to 44px. Native checkboxes remain 16×16 but are
  wrapped in full-size labels, so the effective target is larger.

Re-auditing the affected tools reports zero serious/critical axe issues, zero console
errors and no overflow.

## Improvement priorities

### P1 — the complex workspaces

- **PDF editor, sign, redact, forms:** zoom controls, undo/redo, touch-friendly handles,
  page thumbnails and a clearer “apply to page” model.
  - Done: the editor keeps its zoom and undo/redo controls and now has a **Fit width**
    action that measures the scroll area instead of guessing a percentage.
  - Done: Sign PDF now shows a live page preview with the saved signature overlaid.
    Clicking the preview places the signature and syncs both position sliders, so the
    page can be positioned visually rather than only by percentages.
  - Remaining: page thumbnails, touch-friendly resize handles, and an equivalent
    visual placement flow for Redact and Fill forms.
- **OCR:** per-page progress, cancel, language picker and a side-by-side text preview.
  - Done: PDF and image OCR both have a **Cancel** action that aborts the worker,
    returns to the configured form, and ignores late progress updates.
  - Remaining: side-by-side page thumbnails/text preview in the results stage.

### P2 — common PDF and image tasks

- **Merge, organise, remove/extract:** drag-to-reorder, page thumbnails and select-all.
- **Crop:** visible handles, zoom, aspect presets and rotate-before-crop.
- **Compress:** before/after size and quality comparison instead of a single number.

### P2 — AI tools

- Per-tool prompt examples, retry/edit after streaming, and short descriptions for
  tone, length and audience options.

### P3 — data and file tools

- File-size guards with a clear recovery path, validation examples, and previews before
  download.

### Shared across tools

- Remember the last-used options per tool.
- A sample file in every tool that accepts one.
- A consistent action bar: primary action, cancel and reset in the same place.
- A “try another tool” action on success.
