# Changelog

All notable changes are recorded here. One line per phase or tool.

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
