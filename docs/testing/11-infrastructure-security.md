# Module 11: Infrastructure, Config & Deployment Security — QA Audit

> Last updated: December 2026 · Covers `application.yml`, `application-dev.yml`, `application-prod.yml`, `docker-compose.yml`, `Dockerfile`, `backend/Dockerfile`, `.github/workflows/ci.yml`, `SecurityConfig.java`, `RateLimit*`, Flyway migrations `V1`–`V13`.

---

## QA & Security Checklist

| ID | Feature | Input / Check | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| INF-001 | Secrets management | Inspect `application.yml`, `docker-compose.yml`, `.env.example` | Zero hardcoded prod secrets for `JWT_SECRET`, `QR_SECRET`, `STRIPE_SECRET_KEY`, `GOOGLE_CLIENT_SECRET`, DB password | Secret leakage via git repo | Critical | Security |
| INF-002 | Production Hibernate & Flyway | `SPRING_PROFILES_ACTIVE=prod` (`application-prod.yml`) | `ddl-auto: validate`, `flyway.enabled: true`, `h2.console.enabled: false`, `show-sql: false` | Schema drift or accidental prod DDL mutation | Critical | Security |
| INF-003 | Flyway schema coverage (DB-003) | `MigrationSchemaCoverageTest` | Every JPA `@Entity` field maps to a column created by `V1`–`V13` | Startup crash on fresh Flyway DB | Critical | Static |
| INF-004 | Security headers | HTTP response headers from Spring Security | `X-Frame-Options: SAMEORIGIN`, CSP `default-src 'self'; frame-ancestors 'self'` | Clickjacking | High | Security |
| INF-005 | CORS strict allowlist | Cross-origin request from arbitrary `https://evil.vercel.app` | Rejected; only `http://localhost:5173` and `${frontend.base-url}` allowed with `allowCredentials=true` | Credentialed cross-origin data theft | Critical | Security |
| INF-006 | Rate limiting | Burst login, register, and guest booking requests | `429 Too Many Requests` + `Retry-After` header; login only charges on failure; memory capped at 100k entries | Brute force / spam DoS / OOM | High | Security |
| INF-007 | Log PII hygiene | `application.yml` & `application-prod.yml` logging levels | `org.springframework.security: WARN`, `org.springframework.web: WARN`, `show-sql: false` | Passwords, JWTs, emails written to logs | High | Security |
| INF-008 | Actuator exposure | `GET /actuator/health` vs `/actuator/env` | `/health` returns UP/DOWN only (`show-details: when-authorized`); all other `/actuator/**` require `ROLE_ADMIN` | Infrastructure/env secret exposure | Critical | Security |
| INF-009 | Non-root backend container | `backend/Dockerfile` | Runs JAR as unprivileged `spring:spring` user | Container breakout escalation | Medium | Security |
| INF-010 | Full-stack CI pipeline | `.github/workflows/ci.yml` | Runs frontend (`tokens --check`, `lint`, `test`, `build`), Playwright E2E, AND backend `./gradlew test` | Regressions merged untested | High | Static |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Missing `application-prod.yml` & Docker Env Mismatch | `docker-compose.yml` enabled `prod` profile and `SPRING_DATASOURCE_URL`, but `application-prod.yml` was missing and `application.yml` expected `PGHOST` + `ddl-auto: update` | Run `docker compose up` | Broken local prod stack or unsafe `ddl-auto: update` | High | **Fixed** (Created `backend/src/main/resources/application-prod.yml` enforcing `validate` + Flyway + supporting both `SPRING_DATASOURCE_*` and Railway `PG*` env vars; updated `docker-compose.yml`). |
| V-02 | Missing Backend Tests in CI | PRs breaking Java code/tests passed GitHub Actions | Push broken backend commit | Undetected backend regressions | High | **Fixed** (Added `backend` Java 17 Gradle test job to `.github/workflows/ci.yml`). |
| V-03 | Unbounded OAuth2 Pending Code Map | Repeated abandoned OAuth2 starts fill `pendingLogins` in memory | Trigger OAuth2 callbacks without calling `/exchange` | Memory leak / OOM | Medium | **Fixed** (`OAuth2CodeExchangeService.issueCode` prunes expired entries and enforces `MAX_ENTRIES = 10_000`). |
| V-04 | Single-Instance In-Memory State (Rate Limiter, Revocation, OAuth Codes) | Scaling backend to >1 replica behind a load balancer splits in-memory maps | Run 2 backend replicas | Revoked JWT or OAuth code misses on replica B | Low | **Documented Scaling Seam** (Expected for v1 single-instance deployment; `RateLimiter` is an interface ready for Redis/DB backing in v2). |

---

## Dependency Posture

- **Frontend (`package-lock.json`):** React 19, Vite 8, TypeScript 6, Tailwind v4, React Router 7, TanStack Query 5, Playwright 1.60. Lockfile committed; run `npm audit --omit=dev` in a networked environment or enable GitHub Dependabot alerts.
- **Backend (`backend/build.gradle`):** Spring Boot 3.2.5, Java 17, Flyway, PostgreSQL driver, Stripe Java SDK, JJWT. Upgrade Spring Boot patch releases and run Gradle dependency verification / Dependabot in CI.
