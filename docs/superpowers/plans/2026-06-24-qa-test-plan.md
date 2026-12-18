# QA Test Plan Implementation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.  
> **Session Protocol:** Read `CLAUDE.md` first for coding principles before any work.  
> **Session 1 (2026-06-24):** Completed Tasks 1–2 (except 2c). Next session starts at Task 2c.  
> **Checkbox sync (2026-10-24):** Re-checked every step against the code and finished the partly done test steps (Tasks 2.4, 3.3, 4.3, 10.3). Task 4.3 completed after RW-030 added `createReward` validation. Fixed along the way: LOY-021 (points lost when earn and redeem overlap) and BK-051 (reschedule booked-slot lookup). Full suites pass: backend 262 tests, frontend 105.  
> **Completion sync (2026-12-18):** Finished all remaining QA matrices and vulnerability reports (`docs/testing/03-loyalty-tiers.md` through `11-infrastructure-security.md` + `docs/testing/index.md`), added `useTierProgress.test.ts` and `client.test.ts`, expanded backend service tests (`VoucherQrServiceTest`, `StaffServiceTest`, `ReviewServiceTest`, `GlobalSettingsServiceTest`, plus expanded booking/benefits/reward/loyalty/scheduler suites), and expanded Playwright E2E coverage. All suites verified green: backend 407 tests (38 suites), frontend 173 tests (22 files), Playwright E2E 67 tests.

**Goal:** Generate exhaustive QA test matrices and vulnerability reports across all 10 feature modules, then implement automated tests.

**Architecture:** Feature-by-feature approach — each module gets a QA matrix (7 cols) + vulnerability report (7 cols) + automated tests. All 20 edgecase.md categories applied per feature. Adversarial red-team mindset.

**Tech Stack:** Vitest (frontend unit), JUnit 5 + Mockito (backend unit), Playwright (E2E)

**Session Protocol:** Every session reads `CLAUDE.md` first for coding principles.

---

> **✅ Session 1 COMPLETE**

### Task 1: Auth & Authorization — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/01-auth-authorization.md`

- [x] **Step 1: Write Auth QA test matrix** → `docs/testing/01-auth-authorization.md` (50 test cases)
- [x] **Step 2: Write Auth vulnerability report** → same file (20 vulnerabilities, 6 critical)
- [x] **Step 3: Backend auth tests (JUnit)** → `JwtUtilTest.java` (18 tests)
- [x] **Step 4: Frontend auth tests (Vitest)** → Already existed (all pass)
- [x] **Step 5: Auth E2E tests (Playwright)** → `e2e/auth.spec.ts` (13 tests, 2026-10-25). Found E2E-001: signing out lands on /login instead of the home page. Runs against a production build with the API mocked in `e2e/support/mockApi.ts`; known app bugs are `test.fail()` tests tagged E2E-00x.

---

> **✅ Session 1 COMPLETE (partial)**

### Task 2: Booking Flow — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/02-booking-flow.md`

- [x] **Step 1: Write Booking QA test matrix** → `docs/testing/02-booking-flow.md` (80 test cases)
- [x] **Step 2: Write Booking vulnerability report** → same file (15 vulnerabilities)
- [x] **Step 3: Backend booking tests (JUnit)** → `BookingServiceTest.java` (44 tests, also added missing validations to BookingService)
- [x] **Step 4: Frontend booking tests (Vitest)** → `BookingFlow.test.tsx` (15 tests), `useBookingStore.test.ts` (20 tests), `RescheduleModal.test.tsx` (11 tests, 2026-10-24), including booked-slot greying after the BK-051 fix (the modal used to request `/bookings/date/<weekday name>`, which the backend rejects)
- [x] **Step 5: Booking E2E tests (Playwright)** → `e2e/booking.spec.ts` (13 tests, 2026-10-25). Found E2E-003: booked slots are hard-coded (2 PM and 4 PM), never fetched; E2E-004: picking today's weekday at a time already past books today, in the past.

---

### Task 3: Loyalty & Tiers — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/03-loyalty-tiers.md`

- [x] **Step 1: Write Loyalty QA test matrix** → `docs/testing/03-loyalty-tiers.md` (2026-12-18)

Cover:
- Points earn: valid points, negative points, overflow, max integer
- Tier progression: boundary values for each tier (MEMBER:0, INSIDER:100, ARTISAN:350, CONNOISSEUR:750, PATRON:1500)
- Points redeem: insufficient points, exact points, zero points
- Birthday bonus: birth month edge cases, already awarded this year
- Quarterly voucher: PATRON only, timing (Jan/Apr/Jul/Oct 1st), already issued
- Referral: self-referral, circular referral chain, already referred
- Profile update: all field validations (name length, phone format, email format, DOB)
- Race conditions: concurrent earn+redeem, double-redeem

Minimum 50 test cases.

- [x] **Step 2: Write Loyalty vulnerability report** → `docs/testing/03-loyalty-tiers.md` (2026-12-18)

Cover:
- Negative points abuse (POST earn with negative)
- Tier manipulation via direct API
- Birthday bonus multiple claims
- Referral code enumeration
- Profile update mass assignment

Minimum 10 vulnerabilities.

- [x] **Step 3: Backend loyalty tests (JUnit)** → (2026-10-24): every tier edge in `LoyaltyServiceTest`; exact-cost, one-short, double and zero-cost redeems against the real query in `UserRepositoryTest`; birthday bonus in new `BenefitsServiceTest`. Concurrent earn+redeem exposed a lost-update bug (500 → redeem 200 → overlapping earn 100 ended at 600, not 400); fixed as LOY-021 with `@Version` on `User` (migration V12), and `UserRepositoryTest` now checks the stale save is rejected

Add to LoyaltyServiceTest:
- Tier progression at exact boundary values (99, 100, 349, 350, 749, 750, 1499, 1500)
- Redeem points: exact cost, insufficient, negative cost
- Concurrent earn+redeem → consistent state
- Birthday bonus: correct month, wrong month, already awarded

Run: `cd backend && .\gradlew test --tests "*LoyaltyService*"`
Expected: All pass

- [x] **Step 4: Frontend loyalty tests (Vitest)** → `useTierProgress.test.ts` (7 tests) and `useLoungeData.test.ts` (pass; `gamification.ts` deleted in `1f49646`, LOY-020)

Write tests for:
- useTierProgress: all tier boundaries, 0 points, max points
- gamification.ts: calculateLoyaltyPoints, determineTier, calculateProgressToNextTier
- Member lounge data fetching (useLoungeData): loading, error, empty states

Run: `npx vitest run --reporter=verbose`
Expected: All pass

---

### Task 4: Rewards & Vouchers — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/04-rewards-vouchers.md`

- [x] **Step 1: Write Rewards QA test matrix** → `docs/testing/04-rewards-vouchers.md` (2026-12-18)

Cover:
- Reward CRUD: create with missing fields, duplicate title, negative cost, minTier validation
- Redeem: insufficient points, already out of stock, tier requirement not met, already redeemed
- Voucher lifecycle: ACTIVE → REDEEMED, ACTIVE → EXPIRED, redeemed voucher cannot be re-redeemed
- Voucher expiry: quarter-end expiry, already expired, scheduler edge cases
- Admin fulfill: already fulfilled, invalid voucher ID

Minimum 40 test cases.

- [x] **Step 2: Write Rewards vulnerability report** → `docs/testing/04-rewards-vouchers.md` (2026-12-18)

Cover:
- Free item generation (missing stock limits)
- Unlimited redemption loop
- Voucher code tampering
- Redeeming another user's voucher
- Voucher status manipulation

Minimum 8 vulnerabilities.

- [x] **Step 3: Reward service tests (JUnit)** → (2026-10-24): `fulfillVoucher` and `redeemReward` covered (valid, not found, inactive, tier too low or unknown, out of stock, last unit, insufficient points, voucher-id collisions). `createReward` validation added (RW-030: title, cost, stock, tier; client-supplied id ignored) and tested

Write RewardServiceTest:
- redeemReward: valid, insufficient points, already redeemed, out of stock
- fulfillVoucher: valid, already fulfilled, expired voucher
- createReward: valid, negative points, missing required fields

Run: `cd backend && .\gradlew test --tests "*RewardService*"`
Expected: All pass

---

### Task 5: Admin Dashboard — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/05-admin-dashboard.md`

- [x] **Step 1: Write Admin QA test matrix** → `docs/testing/05-admin-dashboard.md` (2026-12-18)

Cover:
- User management: list all, pagination abuse, search with injection
- Points adjustment: negative/zero/overflow amounts, non-existent userId
- Tier override: valid tiers, invalid tier strings, current same as new
- Settings: invalid key, SQL injection in value, special chars in value
- Analytics: date range boundary, empty data, large data volume
- Economy controls: points ratio min/max range bounds, seasonal multiplier extremes

Minimum 40 test cases.

- [x] **Step 2: Write Admin vulnerability report** → `docs/testing/05-admin-dashboard.md` (2026-12-18)

Cover:
- No backend role enforcement (`permitAll()` on admin endpoints)
- Direct API access to admin functions as ROLE_USER
- Hidden UI endpoint discovery
- JWT role manipulation
- Analytics data exposure (PII in summaries)

Minimum 10 vulnerabilities.

- [x] **Step 3: Admin E2E tests (Playwright)** → `e2e/admin.spec.ts` (9 tests, 2026-10-25). Found E2E-005: the member drawer keeps the old balance after an adjustment; E2E-006: a guest booking (user null) crashes the booking manager.

Write tests for:
- Admin login → dashboard renders
- Blocked access for non-admin users
- Points adjustment flow
- Economy control changes reflected in UI

Run: `npx playwright test e2e/admin.spec.ts`
Expected: All pass

---

### Task 6: Gamification — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/06-gamification.md`

- [x] **Step 1: Write Gamification QA test matrix** → `docs/testing/06-gamification.md` (2026-12-18)

Cover:
- Badges: CRUD, duplicate badge names, missing fields
- Missions: DAILY/WEEKLY/QUEST type validation, reward points boundary
- User progress: progress > required count, negative progress, already completed
- Activity log: missing user, null action type, pagination

Minimum 30 test cases.

- [x] **Step 2: Write Gamification vulnerability report** → `docs/testing/06-gamification.md` (2026-12-18)

Cover:
- Multiple mission completion rewards from same action
- Progress manipulation via direct API calls
- Activity log leakage (other users' activities)

Minimum 5 vulnerabilities.

- [x] **Step 3: Gamification tests (JUnit)** → `GamificationServiceTest` (10) and `GamificationControllerAuthorizationTest` (9: members can't read another member's activity, badges or missions; admins can) — 2026-10-24. No duplicate-name test: badges have no unique name rule to test

Write GamificationServiceTest:
- getUserMissions: valid, multiple missions, completed missions
- createBadge: valid, duplicate name

Run: `cd backend && .\gradlew test --tests "*GamificationService*"`
Expected: All pass

---

### Task 7: User Profile — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/07-user-profile.md`

- [x] **Step 1: Write Profile QA test matrix** → `docs/testing/07-user-profile.md` (2026-12-18)

Cover:
- Update name: empty, max length, special chars, emoji, XSS payloads
- Update email: invalid format, existing email, SQL injection
- Update phone: invalid formats, special chars, max length
- Update DOB: invalid dates, future dates, leap years, very old dates
- Hair profile: all radio options, null values
- Avatar upload: oversized (>1MB), non-image files, executable disguised as image, MIME spoofing, SVG with XSS, ZIP bomb, path traversal in filename, corrupted files
- Export data: large datasets, concurrent export
- Delete account: with active bookings, with points balance

Minimum 40 test cases.

- [x] **Step 2: Write Profile vulnerability report** → `docs/testing/07-user-profile.md` (2026-12-18)

Cover:
- File upload: executable upload, MIME spoofing, path traversal, ZIP bomb
- Mass assignment: update userId to modify another user's profile
- PII exposure in export (excessive data)
- Deleted account data recovery
- SQL injection in update fields

Minimum 10 vulnerabilities.

- [x] **Step 3: Profile E2E tests (Playwright)** → `e2e/profile.spec.ts` (10 tests, 2026-10-25). Found E2E-007: a phone number typed with its leading 0 is saved as +60 01-… with the last digit dropped.

Write tests for:
- Profile update flow (name, email, phone)
- Avatar upload (valid + invalid file)
- Invalid form submission validation messages
- Export data download

Run: `npx playwright test e2e/profile.spec.ts`
Expected: All pass

---

### Task 8: Barber Services — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/08-barber-services.md`

- [x] **Step 1: Write Services QA test matrix** → `docs/testing/08-barber-services.md` (2026-12-18)

Cover:
- Create service: duplicate name, negative price, zero duration, missing fields
- Deactivate: already inactive, non-existent ID
- List active/all: empty list, mixed active/inactive, pagination abuse
- Price boundary: zero, negative, max decimal

Minimum 25 test cases.

- [x] **Step 2: Write Services vulnerability report** → `docs/testing/08-barber-services.md` (2026-12-18)

Cover:
- Price manipulation on deactivated service
- SQL injection in service name
- Mass assignment on service creation

Minimum 5 vulnerabilities.

- [x] **Step 3: Service tests (JUnit)** → `BarberServiceServiceTest` (10) — 2026-10-24. Duplicate-name and negative-price cases are untested because `saveService` has no validation (a duplicate name only fails at the DB unique constraint)

Write BarberServiceServiceTest:
- createService: valid, duplicate name, negative price
- deactivateService: valid, already inactive
- getActiveServices: mixed states

Run: `cd backend && .\gradlew test --tests "*BarberServiceService*"`
Expected: All pass

---

### Task 9: Payments — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/09-payments.md`

- [x] **Step 1: Write Payments QA test matrix** → `docs/testing/09-payments.md` (2026-12-18)

Cover:
- Create PaymentIntent: valid amount, zero amount, negative amount, missing fields
- Stripe integration failures (network error, invalid API key, card declined)
- Webhook handling (if applicable)
- Double charge prevention

Minimum 20 test cases.

- [x] **Step 2: Write Payments vulnerability report** → `docs/testing/09-payments.md` (2026-12-18)

Cover:
- Price manipulation before PaymentIntent creation
- Stripe API key exposure
- PaymentIntent reuse or replay
- Insufficient funds bypass

Minimum 5 vulnerabilities.

- [x] **Step 3: Payment integration tests** → `PaymentControllerTest` (6, Stripe mocked) — 2026-10-24. Found: deposits truncate instead of rounding (RM 25.55 → 1277 sen), inactive services can still be charged, and unexpected errors return their raw message

Write PaymentService tests:
- createPaymentIntent: valid booking price, error handling
- Stripe failure scenarios (mocked)

Run: `cd backend && .\gradlew test --tests "*Payment*"`
Expected: All pass

---

### Task 10: Frontend UI/UX — QA Matrix + Vulnerability Report

**Files:**
- Create: `docs/testing/10-frontend-uiux.md`

- [x] **Step 1: Write Frontend QA test matrix** → `docs/testing/10-frontend-uiux.md` (2026-12-18)

Cover:
- All routes: logged out, ROLE_USER, ROLE_ADMIN — correct redirects
- Empty states: no bookings, no rewards, no activity
- Form validation: empty forms, partial data, invalid formats
- Browser: refresh clears sessionStorage, back button, forward button
- PWA: install prompt lifecycle, offline state, service worker cache
- i18n: switching between EN/MS, missing translations, RTL characters
- Theme: dark/light toggle, system preference, persistence
- Mobile: responsive breakpoints, touch interactions
- Performance: large lists, animation-heavy pages, repeated re-renders
- Accessibility: missing aria labels, keyboard navigation, tab order, screen reader, color contrast

Minimum 40 test cases.

- [x] **Step 2: Write Frontend vulnerability report** → `docs/testing/10-frontend-uiux.md` (2026-12-18)

Cover:
- XSS in translated strings
- Sensitive data exposed in browser storage
- CSP bypass via dynamic imports or inline scripts
- CORS misconfiguration (from frontend perspective)
- Open redirect in OAuth callback handling

Minimum 8 vulnerabilities.

- [x] **Step 3: Frontend unit tests (Vitest)** → `useBookingStore` (20 tests), `usePWAInstall` (7, incl. unmount cleanup), `i18n/config.test.ts` (9; added the 5 missing Malay `data.status` labels it caught), `App.test.tsx` theme toggle (4) — 2026-10-24. "System preference detection" isn't implemented (the theme only reads localStorage), so there is nothing to test there

Write tests for:
- i18n config: locale switching, fallback behavior, interpolation
- PWA install hook: all states, event listeners, cleanup
- useBookingStore: step transitions, reset, edge cases
- Theme toggle: apply, persist, system preference detection

Run: `npx vitest run --reporter=verbose`
Expected: All pass

- [x] **Step 4: Frontend E2E tests (Playwright)** → `e2e/frontend-ui.spec.ts` (12 tests, 2026-10-25), replacing `example.spec.ts` and the broken `theme-inversion.spec.ts`. Found E2E-002: in an en-US/en-GB browser the language toggle shows MY and needs two clicks.

Write tests for:
- Route protection (unauthenticated → login)
- i18n toggle changes page text
- Dark/light mode switch persists
- Mobile viewport renders correctly (375px width)

Run: `npx playwright test e2e/frontend-ui.spec.ts`
Expected: All pass

---

### Task 11: Infrastructure & Config Security Scan

**Files:**
- Create: `docs/testing/11-infrastructure-security.md`

- [x] **Step 1: Infrastructure security review** → `docs/testing/11-infrastructure-security.md` (2026-12-18)

Check all config files for:
- Hardcoded secrets (application.yml, .env, docker-compose.yml, vite.config.ts)
- Weak CORS config (currently allows localhost:5173, *.vercel.app, *.railway.app)
- Missing security headers
- CSRF disabled (check SecurityConfig)
- Debug/actuator endpoints exposed
- H2 console exposed in production config
- Dockerfile: exposed ports, running as root, unnecessary packages
- HTTPS enforcement, mixed content

- [x] **Step 2: Write infrastructure vulnerability report** → `docs/testing/11-infrastructure-security.md` (2026-12-18)

Document findings with: Title | Scenario | Steps | Impact | Severity | Fix | Payload

- [x] **Step 3: Dependency audit** → Static lockfile & version posture documented in `docs/testing/11-infrastructure-security.md` (live `npm audit` requires outbound registry access; run online or enable Dependabot in GitHub)

Run: `cd backend && .\gradlew dependencies` and check for known vulnerabilities
Run: `cd frontend && npm audit` (if npm audit available)
Document findings.

---

### Task 12: Final Coverage Dashboard

**Files:**
- Create: `docs/testing/index.md`

- [x] **Step 1: Write coverage dashboard** → `docs/testing/index.md` (2026-12-18)

Summarize across all 10 features:
- Total test cases per feature
- Total vulnerabilities found per feature
- Coverage gaps
- Priority distribution
- Risk heatmap
- Recommendations

- [x] **Step 2: Identify systemic issues** → Documented across `docs/testing/index.md` & `docs/testing/11-infrastructure-security.md` (original systemic issues fixed: RBAC enforced, rate limiting added, avatar size validated, audit logs added)

Cross-cutting findings:
- All endpoints `permitAll()` (no `@PreAuthorize`)
- JWT stored in sessionStorage
- No rate limiting anywhere
- CSRF globally disabled
- Base64 avatar storage (potential for abuse)
- No input length validation on most fields
- Missing audit trail on sensitive operations

---

## Session Handoff (2026-06-24)

### Completed This Session
| Task | Deliverable | Location |
|------|------------|----------|
| 1a | Auth QA Matrix (50 cases) + Vuln Report (20 findings) | `docs/testing/01-auth-authorization.md` |
| 1b | Auth Backend Tests (17 JUnit tests) | `backend/src/test/.../JwtUtilTest.java` |
| 1c | Auth Frontend Tests (already existed, 47 pass) | Various `*.test.tsx` |
| 2a | Booking QA Matrix (80 cases) + Vuln Report (15 findings) | `docs/testing/02-booking-flow.md` |
| 2b | Booking Backend Tests (26 JUnit tests) + added validations | `backend/src/test/.../BookingServiceTest.java` |

### Remaining For Next Session
Start at **Task 2c** (Booking Frontend Tests), then continue sequentially:

- [x] **Task 2c**: Booking Frontend Tests (Vitest) — useBookingStore + BookingFlow + RescheduleModal
- [x] **Task 2d**: Booking E2E Tests (Playwright)
- [x] **Task 3**: Loyalty & Tiers — QA Matrix + Vuln Report + Tests (`docs/testing/03-loyalty-tiers.md`)
- [x] **Task 4**: Rewards & Vouchers — QA Matrix + Vuln Report + Tests (`docs/testing/04-rewards-vouchers.md`)
- [x] **Task 5**: Admin Dashboard — QA Matrix + Vuln Report + Tests (`docs/testing/05-admin-dashboard.md`)
- [x] **Task 6**: Gamification — QA Matrix + Vuln Report + Tests (`docs/testing/06-gamification.md`)
- [x] **Task 7**: User Profile — QA Matrix + Vuln Report + Tests (`docs/testing/07-user-profile.md`)
- [x] **Task 8**: Barber Services — QA Matrix + Vuln Report + Tests (`docs/testing/08-barber-services.md`)
- [x] **Task 9**: Payments — QA Matrix + Vuln Report + Tests (`docs/testing/09-payments.md`)
- [x] **Task 10**: Frontend UI/UX — QA Matrix + Vuln Report + Tests (`docs/testing/10-frontend-uiux.md`)
- [x] **Task 11**: Infrastructure & Config Security Scan (`docs/testing/11-infrastructure-security.md`)
- [x] **Task 12**: Final Coverage Dashboard (`docs/testing/index.md`)

Task 1 Step 5 (Auth E2E Playwright tests) is done: `e2e/auth.spec.ts`.

### Key Context for Next Session
- **CLAUDE.md** contains coding principles — read first
- **edgecase.md** has the full QA requirements (20 testing categories)
- Pattern: QA matrix in `docs/testing/XX-feature.md`, backend tests in `backend/src/test/...`, frontend tests in `src/`
- Use subagent-driven-development: dispatch implementer → spec review → code quality review per task
- The implementer prompt template is at `C:\Users\nurha\.agents\skills\subagent-driven-development\implementer-prompt.md`
