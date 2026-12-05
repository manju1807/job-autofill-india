<div align="center">

<img src="public/icons/icon-128.png" width="88" alt="Job Autofill India logo" />

# Job Autofill India

**Fill Indian job application forms in seconds, review every answer, submit yourself.**

An open-source, privacy-first Chrome / Edge extension (Manifest V3) that autofills Naukri, LinkedIn Easy Apply, Greenhouse, Lever, Workday and company career sites from a profile stored only on your machine.

[![CI](https://github.com/manju1807/job-autofill-india/actions/workflows/ci.yml/badge.svg)](https://github.com/manju1807/job-autofill-india/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-7c6fe0.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![good first issues](https://img.shields.io/github/issues/manju1807/job-autofill-india/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/manju1807/job-autofill-india/labels/good%20first%20issue)

[Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Usage](#use-it) · [How it works](#how-matching-works) · [Privacy](#privacy) · [Contributing](#contributing) · [Roadmap](#roadmap)

</div>

---

## Why?

Indian job forms ask the same 40 questions in 400 different wordings: *current CTC (in LPA)*, *notice period*, *10th percentage*, *willing to relocate to Pune?*, *total experience in years*. Generic browser autofill only knows your name and email. This extension knows the Indian conventions (LPA vs. INR per annum vs. monthly, notice-period buckets, 10th/12th/graduation marks, CGPA scales) and learns every new question you answer once.

It is deliberately **not** a bot. It never clicks Submit, never attaches files and never talks to a server. You stay in control of every application.

## Features

| | |
|---|---|
| ⚡ **One-key fill** | Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> (or the ✦ button) and fields fill one by one, like a person typing. Works in iframes and single-page apps. |
| 🇮🇳 **Built for Indian forms** | 255-key label catalog with synonyms (*mobile no = phone*, *salary = CTC*, *lakhs = LPA*). CTC is written in the unit the field asks for, and range dropdowns pick the right bucket. |
| 🧠 **Learns as you go** | Answer a new screening question once in the review panel and it auto-fills next time, under every wording you have seen. |
| 👀 **Review panel** | A side Sheet lists every field: 🟢 filled, 🟠 needs you, ⚪ left untouched. Click a label to jump to the field. |
| 🔒 **Local-only and private** | Everything lives in `chrome.storage.local` and IndexedDB. No `fetch`, no analytics, no sync, enforced by a test that greps the build. |
| 🛑 **Never auto-submits** | Never clicks Submit / Next / Apply, never calls `form.submit()`, never sets file inputs. Protects your LinkedIn and Naukri accounts. |
| 🪪 **Sensitive IDs stay manual** | PAN, Aadhaar, passport, UAN and bank / IFSC fields are never typed automatically; you click a chip to fill them. |
| 📄 **Resume variants** | Keep up to 3 resumes; the panel remembers which one you use per site and tells you which file to attach. |
| 📊 **Application log** | Every filled page is logged, with an *"already applied here on …"* banner, filters and CSV export. |
| ⚛️ **React-safe filling** | Native value setters plus `input`/`change` events, react-select and Workday listbox handling. Never unchecks or overwrites. |

### Supported sites

Tested on **Greenhouse**, **Lever**, **Workday**, **LinkedIn Easy Apply**, **Naukri** and plain HTML company career pages. Anything with a normal form usually works; see [Troubleshooting](#troubleshooting) for per-site notes, and [open an issue](https://github.com/manju1807/job-autofill-india/issues/new?template=site_support.yml) for a site that doesn't.

## Screenshots

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/sheet.png" alt="Review panel beside a filled job application form" /></td>
    <td><img src="docs/screenshots/popup.png" alt="Popup profile tab" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Review panel</b>: filled, needs-you and skipped fields, resume picker, third-party frame prompt</sub></td>
    <td align="center"><sub><b>Popup</b>: profile, saved automatically</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sheet-toast.png" alt="Answer saved toast after learning a new question" /></td>
    <td><img src="docs/screenshots/popup-q-a-bank.png" alt="Q&amp;A bank tab" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Learning</b>: answer once, saved for next time</sub></td>
    <td align="center"><sub><b>Q&amp;A Bank</b>: every wording mapped to one answer</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/options-profile.png" alt="Full options page" /></td>
    <td><img src="docs/screenshots/popup-resumes.png" alt="Resumes tab" /><br/><img src="docs/screenshots/popup-applications.png" alt="Applications log tab" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Options page</b>: the same tabs, full width</sub></td>
    <td align="center"><sub><b>Resumes</b> and <b>Applications log</b></sub></td>
  </tr>
</table>

<sub>All screenshots use the fictional test profile from <code>tests/e2e/fixture.json</code> on the local test harness.</sub>

## Install

> The extension is not on the Chrome Web Store yet ([help wanted](#roadmap)). Install it from source in about two minutes.

1. Install [Node.js](https://nodejs.org) 20 or newer and clone the repo:

   ```bash
   git clone https://github.com/manju1807/job-autofill-india.git
   cd job-autofill-india
   ```

2. Install dependencies and build:

   ```bash
   npm install
   npm run build
   ```

   The build type-checks and writes the extension to `dist/`.
3. Open `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`) and turn on **Developer mode**.
4. Click **Load unpacked** and pick the **`dist`** folder (not the project folder).
5. Pin the extension. The icon is a lavender tile.

After pulling new code, run `npm run build` again and click **Reload** on the extension card. Reload any open job tabs as well.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload (load `dist/` unpacked once) |
| `npm run build` | Type-check and build `dist/` |
| `npm run typecheck` | Type-check only |
| `npm test` | Unit tests (Vitest): engine, matching, CSV, URL helpers |
| `node tests/e2e/e2e.cjs` | End-to-end acceptance run in Edge over CDP (needs Python for the local test pages). Add `--shots` for screenshots, `--headed` to watch, `--browser <path>` for another Chromium, or `--url <job page>` for a live dry run. |
| `npm run icons` | Regenerate `public/icons/*` from `assets/shadcn-ui.svg` (icon from [svgl.app](https://svgl.app/)) |

## Set up your profile

Click the toolbar icon to open the popup, or use the gear button to open the full options page. Both show the same tabs and save automatically.

- **Profile**:
  - **Personal:** first, middle and last name, an optional full-name override, DOB and gender.
  - **Contact:** email, phone and country code, current city, hometown, address, LinkedIn and GitHub.
  - **Experience:** company, designation, total and relevant years.
  - **Education:** 10th, 12th, degree and more, with institution, year and marks/CGPA.
  - **India-specific:**
    - current and expected CTC in **LPA**;
    - notice period (Immediate, 15, 30, 60 or 90 days, or serving notice with a last working day);
    - relocation and preferred locations.
  - **Default cover letter.**
  - **Other saved fields** (PAN, UAN, …) as key/value pairs.
- **Q&A Bank** holds the answers to screening questions, with every label wording that maps to each answer. You can search, edit and delete entries; deleting asks for confirmation.
- **Resumes** keeps up to **3** resume variants (PDF, DOC, DOCX, RTF, ODT or TXT, max 10 MB each). The files are stored in the extension's IndexedDB and survive browser restarts. You can rename, download or delete them.
- **Applications** is the log of every page you filled. You can filter it, export it as CSV or clear it.
- **Export / Import** saves your profile and Q&A bank to a JSON file and restores it exactly. Import shows a preview and asks before replacing anything. Resume files are not part of the backup.

The header shows **Today: N applications**. The badge turns amber after 35 in a day, as a reminder that a few careful applications beat many rushed ones.

## Use it

1. Open a job application form. A lavender **✦ button** appears at the bottom-right on pages that look like an application.
2. Click it or press **Ctrl+Shift+F** (Mac: ⌘+Shift+F). The shortcut works in iframes too.
3. Fields are filled one at a time, 250–600 ms apart, like a person typing. The **review Sheet** slides in on the right with progress, then lists every field:
   - 🟢 **green**: filled from your profile or Q&A bank.
   - 🟠 **amber**: needs you. This covers:
     - a new question;
     - a dropdown that didn't match;
     - a file upload;
     - a per-job answer to check.
   - ⚪ **grey**: the field already had a value and was left untouched.
4. For an amber row, type the answer (or click an option chip) and press **Enter**, **Fill & save** or **Update**. The field is filled and the answer is saved to your Q&A bank with this label as a new variant. You'll see *"Saved — will auto-fill next time"*.
5. **Per-job answers** (cover letter, expected CTC, "why this company", message to the hiring team) are pre-filled with your defaults but stay **amber**. Their editable box (a Textarea for cover letters) shows the default. Editing one updates the page only and does not overwrite your saved default.
6. **Fill remaining** runs again: for example after a multi-step form shows its next step, or after you answered something that revealed more fields. Fields filled earlier keep their green status. **Dismiss** closes the Sheet.
7. Review the page and **submit it yourself**.

Click a row's label to scroll to that field and highlight it.

### Already applied?

Each run logs `{url without tracking query, domain, title, date}`. Pressing again or reloading within the same visit (2 hours) updates that entry instead of adding a new one. If you come back to a page you filled before, the Sheet shows an amber banner: **"You already applied here on <date>"**. Job-identifying parameters are kept in the URL, for example Greenhouse `gh_jid` and LinkedIn `currentJobId`.

### Resumes

Browsers do not let extensions put files into a page's upload control, and this extension never tries. When a form has a resume upload (a file input, a drag-and-drop zone or an "Upload resume" button):

- the Sheet shows an amber row: **"Resume upload — choose file manually"**;
- a **Resume for this site** picker lists your variants. The last one you picked on this site is pre-selected, and the choice is remembered per site;
- the Sheet tells you which file to attach (e.g. *Attach `Resume_Backend.pdf` with the page's upload button*). **Manage** opens the Resumes tab.

### Change the shortcut

Open `chrome://extensions/shortcuts` and set **Fill the job application form on this page**. If the Chrome shortcut is unassigned, the page-level fallback still listens for a real Ctrl+Shift+F key press.

## How matching works

1. **Labels.** A field's label is found in this order:
   1. `<label for>`, or a `<label>` wrapping the field,
   2. `aria-label`,
   3. `aria-labelledby`,
   4. placeholder (unless it is an example such as "e.g. 15 LPA"),
   5. the nearest preceding text,
   6. the table cell,
   7. the select's placeholder option.

   Radio and checkbox groups use the `<legend>` or the group's question.
2. **Normalizing.** Labels are lowercased, with punctuation, `*` and "(optional)" stripped.
3. **Scoring.** The label is matched against your Q&A bank and a 255-key catalog of Indian form labels, in this order:
   1. **Exact match.**
   2. **Synonyms**, e.g. mobile no = phone, salary = CTC, lakhs = LPA.
   3. **Containment.**
   4. **Fuzzy match**, Levenshtein ratio ≥ 0.8.
4. **Conflicts.** If two **different** answers score high, the field is not filled: it turns amber and offers both answers as chips.
5. **CTC format.** CTC is written to match the field's label or placeholder: `12.5` for "in LPA", `1250000` for "per annum (INR)" or number inputs, and a monthly figure for "monthly salary". Range dropdowns ("10–15 LPA") pick the right bucket.

## Filling details (React-safe)

- **Text inputs and textareas.** The engine focuses the field, sets the value with the native prototype setter, dispatches bubbling `input` and `change`, then blurs. React, Vue and Angular all register the value.
- **Native `<select>`.** Picks the closest option.
- **Custom dropdowns** (react-select, Workday listboxes, `role=combobox`):
  1. Click to open.
  2. Wait for options with a MutationObserver.
  3. If nothing matches, type to filter.
  4. Click the option, wait for the list to close, and confirm the control shows it.

  If any step fails, the row turns amber. No synthetic Escape is sent, so modal dialogs stay open.
- **Radios and checkboxes.** Checks the matching option and **never unchecks** anything.
- **Existing values.** Never overwritten; the row is grey.
- **Iframes.** The content script runs in every frame (`all_frames`). Rows from every frame stream into the one Sheet in the top page. Frames that are not the same site, a known ATS or a local server get one amber **"Form inside <site>"** row with **Fill this frame**, and nothing is filled there until you click it.
- **Single-page apps.** URL changes (`pushState`, `replaceState`, `popstate`, the Navigation API) re-run form detection, so the button comes back on the next step or job.

## No-auto-submit guarantee

The extension **never** clicks Submit, Apply, Next, Continue, Review or Save, never calls `form.submit()` or `requestSubmit()`, and never presses Enter in a page form. `isSubmitLike` / `safeClick` in `src/content/engine/interact.ts` refuse to click anything that is, or sits inside, a submit-type or navigation button.

This is deliberate:

- **Account safety.** Automated submissions can get LinkedIn and Naukri accounts restricted, and you should always read an application before it goes out.
- **Browser security.** File inputs can only be set by the user. The extension never sets them programmatically and always leaves resume uploads to you.

## Privacy

- **Storage.** Data lives only in `chrome.storage.local` (profile, Q&A bank, log, resume list) and the extension's IndexedDB (resume files).
- **No network code.** The source contains no `fetch`, `XMLHttpRequest`, `WebSocket` or `sendBeacon`. The E2E test greps both `src/` and `dist/` for these.
- **Closed panel.** The review Sheet lives in a **closed** shadow root, so page scripts cannot read the answers it shows or drive its controls. Only real (trusted) clicks and key presses count; a page cannot fake the shortcut.
- **Nothing added to the page.** Nothing is added to the page's `<head>`; the panel's CSS is injected only into its own shadow root.
- **Hidden fields.** Fields invisible to you are never filled, so pages cannot harvest autofill data through planted fields. This covers:
  - low opacity anywhere up the page tree;
  - `clip-path` / sr-only clipping;
  - zero-height `overflow:hidden` boxes;
  - tiny or off-page boxes;
  - label text the user cannot see.
- **Government IDs and bank details are never auto-filled.** PAN, Aadhaar, passport, UAN, bank and IFSC fields show amber with your saved value as a chip, and you click it to fill. They are never typed into a dropdown's search box either, and are never saved to the Q&A bank.
- **Frames.** Third-party frames ask before filling. Shared-hosting domains (`*.github.io`, `*.vercel.app`, `*.s3.amazonaws.com`, …) are not treated as "same site". On Oracle Cloud only the Fusion HCM hosts are trusted, and ads cannot make the ✦ button appear.
- **No navigation clicks.** The engine never clicks a real link (`a[href]`) or a button reading Submit, Next, Withdraw, Delete, Confirm, Pay, Upload and so on.
- **Log URLs.** Invite/magic-link `token`, `id` and `pid` parameters are dropped from logged URLs (Greenhouse's job `token` is kept).
- **Import limits.** Import accepts files up to 1 MB, keeps only known profile fields as plain text and caps the Q&A bank at 2,000 entries.
- **Backups.** Exported backups contain personal data, so keep them private.

### Known limitations

- **Typing in the panel.** Keystrokes typed in the in-page panel can be observed by a page's capture-phase keyboard listeners. That is how DOM events cross shadow roots. Answers you type there are meant for that page anyway.
- **Saves at the same moment.** The popup and several job tabs saving at the same instant (for example two tabs learning answers in the same second) can race, and the last write wins.
- **Storage access.** Content scripts read your profile from `chrome.storage.local` in each frame where a fill runs.
- **Detectable.** Sites can detect that the extension is installed (crxjs loads its scripts as web-accessible resources).

## Permissions

| Permission | Why |
|---|---|
| `storage` | Saves your profile, Q&A bank, log and resume list locally. |
| `activeTab`, `scripting` | Injects the script into tabs opened before the extension was installed or reloaded. |
| `host_permissions: <all_urls>` | Career sites live on every company domain and inside ATS iframes. |

## Troubleshooting

- **Nothing happens on the shortcut.**
  - Check `chrome://extensions/shortcuts`.
  - Click inside the page first.
  - Reload the tab after reloading the extension.
  - Shortcuts cannot run on `chrome://` pages, the Web Store or the PDF viewer.
- **Workday** (`*.myworkdayjobs.com`):
  - The form is multi-step and the engine fills **only the visible step**. Click **Next** yourself, then press the shortcut or **Fill remaining** on each step.
  - "How did you hear about us" is a two-level prompt and often stays amber; pick it manually.
  - Month/year date boxes may need a manual check.
- **Greenhouse** (`job-boards.greenhouse.io`, `boards.greenhouse.io`):
  - Every dropdown is a react-select, so each one takes a moment.
  - **Location (City)** needs a suggestion picked; if your city isn't suggested, pick it manually.
  - The phone **Country** picker is matched from your country code (India +91).
  - The resume field is a file upload, so attach it yourself.
- **Lever** (`jobs.lever.co`):
  - Native inputs, so values register directly.
  - "Full name" is one field.
  - **Current location** is an autocomplete that may reject typed text (amber); pick the suggestion yourself.
  - Solve the hCaptcha yourself before submitting.
- **LinkedIn Easy Apply / Naukri.** Press the shortcut on each step or question, then click Next yourself. Numeric experience fields get whole numbers (4.5 → 4).
- **A field was filled wrongly.** Fix it on the page, then fix or delete the entry in **Q&A Bank** so it does not happen again.
- **"No form fields found yet".** The form loads late. Wait for it to render, then click **Fill remaining**.

## Project layout

```
manifest.config.ts        MV3 manifest (crxjs)
src/background/           service worker: shortcut → run in every frame, frame relay
src/content/engine/       framework-agnostic fill engine (detect, interact, run)
src/content/panel/        React review Sheet + FAB (closed shadow root)
src/content/top.ts        top-frame session, log, learned answers
src/popup/, src/options/  entry points for the shared app
src/app/                  Profile / Q&A Bank / Resumes / Applications tabs
src/shared/               types, storage, matching catalog, formatting, IndexedDB resumes
src/components/ui/        shadcn/ui components (Radix portals → shadow-root aware)
tests/                    Vitest unit tests + CDP end-to-end harness
docs/screenshots/         README images
dist/                     build output (git-ignored); load this folder unpacked
```

**Tech stack:** React 18 · TypeScript (strict) · Vite · `@crxjs/vite-plugin` · Tailwind CSS · shadcn/ui (Radix) · lucide-react · Sonner · Vitest. The fill engine is plain TypeScript with no framework; React is used only for the popup, the options page and the in-page review panel.

## Contributing

Contributions of every size are welcome, from a new label synonym to a whole ATS adapter. The fastest ways to help:

- **Report a site that doesn't fill well.** Use the [site support template](https://github.com/manju1807/job-autofill-india/issues/new?template=site_support.yml) with the field labels you saw (never your personal data).
- **Add label wordings** to the catalog in [`src/shared/catalog.ts`](src/shared/catalog.ts), with a test in [`tests/shared/engine.test.ts`](tests/shared/engine.test.ts).
- **Pick a [good first issue](https://github.com/manju1807/job-autofill-india/labels/good%20first%20issue)** or anything labelled [help wanted](https://github.com/manju1807/job-autofill-india/labels/help%20wanted).

Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding style and the non-negotiable rules (no network code, no auto-submit, no auto-filling government IDs). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues through [SECURITY.md](SECURITY.md), not public issues.

## Roadmap

- [ ] Publish to the Chrome Web Store and Edge Add-ons
- [ ] Firefox (MV3) build
- [ ] Better support for more portals: iimjobs, Instahyre, Cutshort, Wellfound, foundit, SuccessFactors, iCIMS, SmartRecruiters
- [ ] Optional encrypted backup file
- [ ] Localised UI (Hindi and regional languages)
- [ ] Dark mode
- [ ] Beyond India: per-country catalogs (salary units, notice conventions)

Have an idea? [Open a feature request](https://github.com/manju1807/job-autofill-india/issues/new?template=feature_request.yml) or start a [discussion](https://github.com/manju1807/job-autofill-india/discussions).

## Disclaimer

This is a personal productivity tool. You are responsible for every application you submit and for following each site's terms of use. By design, the extension never submits on your behalf.

## License

[MIT](LICENSE) © manju1807 and contributors. If this project saves you time, please ⭐ the repo so more job seekers can find it.
