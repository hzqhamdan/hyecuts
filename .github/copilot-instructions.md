# Copilot instructions for Hyecuts

## Project shape
- This repo is split into a Vite + React 19 + TypeScript 6 frontend in `src/` and a Spring Boot 3.2.5 (Java 17) backend in `backend/`.
- The frontend uses **React Router v7** (`src/App.tsx`) with lazy-loaded pages under `src/pages/`: `/` (`LandingPage`), `/login` (`LoginScreen`), `/oauth2/callback` (`OAuth2Callback`), `/booking` (`BookingFlow`), `/my-bookings` (`UserBookings`), `/lounge` (`MemberLounge`), `/admin/*` (`AtelierDashboard` with nested routes for `bookings`, `members`, `staff`, `reviews`, `loyalty`, `analytics`, `validator`, `history`), plus a `*` `NotFoundPage`. `AuthProvider` and `QueryClientProvider` are mounted at the root in `src/main.tsx`.
- The backend exposes domain APIs under `/api/*` for auth (JWT + Google OAuth2 single-use code exchange + password change + token revocation), bookings, loyalty, benefits, rewards & HMAC QR vouchers, gamification, staff roster, reviews, services, admin, global settings, payments (Stripe), and analytics.
- Data is persisted with Spring Data JPA against PostgreSQL (`prod`, Flyway `V1`–`V13` + `ddl-auto: validate` in `application-prod.yml`) or H2 (`dev`). `MigrationSchemaCoverageTest` statically enforces that every JPA entity column is declared in Flyway migrations.
- `DatabaseSeeder` bootstraps catalog data (services, rewards, badges, missions, staff, global settings) and seeds dev-only demo accounts under the `dev` profile.

## Build, test, and lint
- Frontend: `npm run tokens -- --check`, `npm run lint`, `npm test` (Vitest), `npm run build`, `npm run test:e2e` (Playwright against `vite preview` + `e2e/support/mockApi.ts`).
- Backend: `cd backend && ./gradlew test` (`.\gradlew.bat test` on Windows), `./gradlew bootRun`, `./gradlew bootJar`.
- Single backend test: `cd backend && ./gradlew test --tests com.hyecuts.loyalty.service.LoyaltyServiceTest`.
- Docker stack: `docker compose up --build`.

## Architecture & Conventions
- All frontend HTTP calls go through `src/api/client.ts` (`api.get/post/put/del`), backed by `API_BASE` / `API_URL` in `src/config.ts`. Never use raw `fetch()` or hardcode localhost URLs.
- Preserve storage keys: `hc_token` & `hc_user` (`sessionStorage`), `hyecuts-theme-v2` (`localStorage`).
- Route guards: `ProtectedRoute` enforces authentication; `AdminRoute` enforces `ROLE_ADMIN`.
- Backend security (`SecurityConfig`) enforces stateless JWT auth, strict CORS (`localhost:5173` + `FRONTEND_BASE_URL`), `ROLE_ADMIN` on admin/catalog/staff/analytics endpoints, self-or-admin checks via `AuthorizationUtil`, and rate limiting via `RateLimitGuard`.
- Business time is **Asia/Kuala_Lumpur (UTC+8)** — `BusinessHoursParityTest` enforces exact parity between `src/data/hyecuts.ts` and `BusinessHours.java` (open daily 12:00–22:00, Friday 14:30–22:00).
- Design tokens live in `src/styles/tokens.json`; run `npm run tokens` after editing so `src/styles/tokens.css` stays in sync.
- Keep `src/i18n/locales/en.json` and `src/i18n/locales/ms.json` at 100% key and placeholder parity (enforced by `src/i18n/config.test.ts`).
- Loyalty rules (`tier-system.md`, `cancellation-policy.md`): `1 MYR = 1 pt`; tiers (`MEMBER 0`, `INSIDER 100`, `ARTISAN 350`, `CONNOISSEUR 750`, `PATRON 1500`) depend strictly on `lifetimePoints`, which is never decremented.
