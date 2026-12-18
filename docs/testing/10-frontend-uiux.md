# Module 10: Frontend UI/UX, i18n, Theme & PWA — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `App.tsx`, `tokens.json`/`tokens.css`, `i18n/*`, `usePWAInstall`, `PWAInstallPrompt`, `NotFoundPage`, responsive layouts (375×812).

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| UI-001 | Design token parity | `npm run tokens -- --check` & `tokens.test.ts` | `tokens.css` and `tokenHex` exactly match `tokens.json` | Color drift between Tailwind, CSS, WebGL, and Stripe | Medium | Edge |
| UI-002 | EN / MS i18n parity | `src/i18n/config.test.ts` | 100% key parity, zero empty strings, 100% `{{placeholder}}` parity | Raw translation keys shown in Malay | Medium | Edge |
| UI-003 | Regional locale toggle (E2E-002) | Browser `en-US` or `ms-MY` clicks language toggle once | `supportedLngs: ['en', 'ms']` normalizes to `'en'`/`'ms'`; switches in 1 click & persists across reload | Required 2 clicks to switch to Malay | Medium | Edge |
| UI-004 | Dark mode toggle & persistence | Toggle floating theme button, reload page | Toggles `html.dark`, persists in `localStorage['hyecuts-theme-v2']`, unknown value defaults to light | Broken theme contrast or reset on reload | Medium | UI |
| UI-005 | Mobile viewport overflow (375×812) | Visit `/`, `/booking`, `/login`, `/lounge` on phone width | Zero horizontal overflow (`scrollWidth <= clientWidth`) | Broken mobile layout | High | UI |
| UI-006 | PWA install prompt | Fire `beforeinstallprompt`, click install | Stashes event, shows localized prompt on booking confirmation Step 6, clears on accepted | Missed native install prompt | Low | Happy |
| UI-007 | 404 Not Found fallback | Navigate to `/does-not-exist` | Renders Studio-styled `404 Page Not Found` with Return Home CTA | Blank white screen on typos | Low | Sad |
| UI-008 | Sign-out redirect (E2E-001) | Click Logout from `/lounge` or `/admin/*` | Lands on `/` (not `/login`), revokes token, clears `sessionStorage` | Guard overriding sign-out redirect | Medium | UI |
| UI-009 | Login error clarity | Wrong password (401) vs server down (503) | 401 displays server message (`Invalid credentials`); 503 displays `Network error or server unreachable` | Misleading network error on wrong password | Medium | Sad |
| UI-010 | Strict lint & React Compiler | `npm run lint` (`eslint .`) | Zero errors, zero React Compiler rule violations | Subtle memoization / hook bugs | High | Static |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | XSS in Rendered User Content | User injects `<script>` in name, review comment, or guest name | Submit `<img src=x onerror=alert(1)>` | Session token theft from `sessionStorage` | High | **Mitigated** (React JSX auto-escapes all text nodes; zero `dangerouslySetInnerHTML` in app; `.ics` exports use RFC 5545 `escapeICSText`). |
| V-02 | `.ics` Calendar Injection (BK-057) | Service name containing `\r\n` injects rogue `VEVENT` lines | Export `.ics` for service with CRLF | Spoofed calendar invite | Medium | **Fixed** (`escapeICSText` escapes `\`, `;`, `,`, and CR/LF). |
| V-03 | JWT Stored in `sessionStorage` | Any future XSS could read `hc_token` | Inspect `sessionStorage.getItem('hc_token')` | Token exfiltration for up to 24h | Medium | **Accepted v1** (Tab-scoped `sessionStorage` avoids cross-tab/persistent `localStorage` exposure; moving to `HttpOnly; Secure; SameSite=Strict` cookies is tracked for v2). |
