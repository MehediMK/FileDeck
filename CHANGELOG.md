# Changelog

All notable changes are recorded here. One line per phase or tool.

## [0.2.0] — Phase 1: bilingual shell and content

- Add header navigation, accessible mobile menu, language switcher (preserves the hash)
  and the full footer with explore, legal and support columns.
- Rebuild the home page with hero pipeline card, four tool groups, promises, planned
  popular jobs, three-step flow, showcase band, explainer, trust points, FAQ preview and
  an optional donation card.
- Add static pages in English and Bengali: features, 14-question FAQ, security, about,
  contact (mailto draft, no backend), privacy, terms, cookies and donation.
- Mark legal pages as drafts for legal review.
- Add unique per-page metadata, canonical URLs and en/bn hreflang, plus OG/Twitter cards.
- Add a Bengali heading line-height rule and unit tests for the mailto builder.
- Extend Playwright to 56 cases across Chromium and a mobile profile: every content page,
  Bengali routing, mobile menu, FAQ expansion, contact validation, hash-preserving language
  switching and 360px overflow checks.

## [0.1.0] — Phase 0: foundation

- Scaffold Next.js 16 App Router with TypeScript strict mode and Tailwind CSS 4.
- Add bilingual routing (`/en`, `/bn`) with next-intl, a persistent language toggle and
  original English/Bengali copy for the shell.
- Add semantic light/dark design tokens and a Vitest test that parses the CSS and enforces
  WCAG AA (4.5:1) contrast for every text pair.
- Add a dark-mode pre-hydration script and a CSS-driven theme toggle (no hydration flash).
- Add the minimal bilingual shell: header, footer, hero and three product promises.
- Add a strict CSP, security headers, `/api/health`, Vitest, Playwright (Chromium, WebKit,
  360 px) and GitHub Actions CI.
- Add architecture, tool-authoring, limitations and dependency docs.
