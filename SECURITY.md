# Security Policy

Job Autofill India handles sensitive personal data (contact details, salary, education and optionally IDs), so security and privacy reports are taken seriously.

## Reporting a vulnerability

**Please do not open a public issue.** Report privately through [GitHub's private vulnerability reporting](https://github.com/manju1807/job-autofill-india/security/advisories/new).

Include:

- what an attacker (usually a malicious web page or frame) can do;
- steps to reproduce, ideally a minimal HTML page;
- the extension version (`manifest.json`) and browser.

You should get a first response within 7 days. Once fixed, you will be credited in the release notes unless you prefer otherwise.

## In scope

- A web page reading profile data, Q&A answers or the application log.
- A page making the extension fill hidden or attacker-controlled fields.
- A page triggering a fill, a click on submit / navigation controls, or a file-input change without a real user action.
- Government ID or bank data filled without an explicit click.
- Any network request made by the extension.
- Unsafe handling of imported backup files.

## Supported versions

Only the latest release on the `main` branch receives security fixes.
