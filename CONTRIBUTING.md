# Contributing to Job Autofill India

Thanks for helping job seekers spend less time on forms. Every contribution counts: a bug report, a new label wording, a docs fix or a new site adapter.

## Ground rules (non-negotiable)

These protect users and are checked in review and by tests:

1. **No network code.** No `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, remote scripts, analytics or telemetry. The E2E test greps `src/` and `dist/` for these.
2. **Never submit.** The engine must never click Submit / Apply / Next / Continue, call `form.submit()` / `requestSubmit()`, or press Enter in a page form. Route every click through `safeClick` in `src/content/engine/interact.ts`.
3. **Never set file inputs.** Resume upload always stays manual.
4. **Government IDs and bank details are never auto-filled.** PAN, Aadhaar, passport, UAN, bank account and IFSC stay amber with a click-to-fill chip.
5. **Never fill hidden fields.** Visibility checks in `detect.ts` must not be weakened.
6. **No personal data in the repo.** Use the fictional profile in `tests/e2e/fixture.json` for tests, screenshots and issues.

## Getting started

```bash
git clone https://github.com/<your-username>/job-autofill-india.git
cd job-autofill-india
npm install
npm test          # unit tests
npm run build     # type-check + build dist/
```

Load `dist/` unpacked in `chrome://extensions` (Developer mode). After each change, run `npm run build` and click **Reload** on the extension card.

Optional end-to-end run (Windows + Edge + Python, or pass `--browser <path to chromium>`):

```bash
node tests/e2e/e2e.cjs --shots
```

## Workflow

1. Find or open an issue first for anything bigger than a small fix, so we agree on the approach.
2. Fork, then create a branch: `feat/naukri-dropdowns`, `fix/workday-date`, `docs/readme-typo`.
3. Write a failing test first where possible (Vitest, under `tests/`), then make it pass.
4. Run `npm test` and `npm run build` locally. CI runs both on every PR.
5. Commit using [Conventional Commits](https://www.conventionalcommits.org): `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`, `refactor: ...`, `chore: ...`.
6. Open a pull request and fill in the template. Add a screenshot or GIF for UI changes.

## Where things live

| Want to... | Look at |
|---|---|
| Add a label wording or synonym | `src/shared/catalog.ts`, `src/shared/matching.ts` + `tests/shared/engine.test.ts` |
| Change how fields are found | `src/content/engine/detect.ts` |
| Change how values are typed / clicked | `src/content/engine/interact.ts` + `tests/content/interact.test.ts` |
| Change the fill loop | `src/content/engine/run.ts` |
| Change the review panel | `src/content/panel/` |
| Change the popup / options UI | `src/app/` |
| Change storage or the profile schema | `src/shared/storage.ts`, `src/shared/profile.ts`, `src/shared/types.ts` |

## Coding style

- TypeScript `strict`; no `any` unless unavoidable and commented.
- Small, focused functions and files; prefer pure functions in `src/shared/` so they are unit-testable.
- Immutable updates (return new objects instead of mutating).
- Keep the fill engine framework-free; React belongs only in `src/app/` and `src/content/panel/`.
- UI uses the existing shadcn/ui components and Tailwind tokens in `src/styles/globals.css`.

## Reporting a site that doesn't work

Use the **Site support** issue template. Include the site / ATS, the field labels (copy the visible text), what happened and what you expected. **Never paste your real profile, phone number, email or IDs.** A saved copy of the form HTML with your data removed is very helpful.

## Questions

Open a [Discussion](https://github.com/manju1807/job-autofill-india/discussions) for questions and ideas. By contributing you agree that your contributions are licensed under the [MIT License](LICENSE) and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
