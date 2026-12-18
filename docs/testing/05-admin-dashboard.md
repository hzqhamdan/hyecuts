# Module 05: Admin Dashboard (Atelier) — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `AdminController`, `AnalyticsController`, `GlobalSettingsController`, `StaffController`, `ReviewController`, `AtelierDashboard`, `BookingsManager`, `MemberManager`, `StaffManager`, `ReviewQueue`, `LoyaltyConfigurator`, `OverviewView`, `ValidatorView`, `FulfillmentHistory`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| ADM-001 | Admin route RBAC | `ROLE_USER` visits `/admin/*` or calls `/api/admin/**`, `/api/analytics/**`, `/api/staff`, `/api/reviews/pending` | UI redirects to `/lounge`; API returns `403 Forbidden` | Privilege escalation to studio operations | Critical | Security |
| ADM-002 | Audit trail on point adjustments | Admin adjusts member points | `AdminAuditLog` records `actorId`, `actorEmail`, `targetUserId`, `details` | Untraceable insider point manipulation | High | Business Logic |
| ADM-003 | Audit trail on tier overrides | Admin overrides member tier | `AdminAuditLog` records `previousTier -> newTier` | Silent tier tampering | High | Business Logic |
| ADM-004 | Pagination bounds | `GET /api/admin/users?size=999999` (and bookings/activity/redemptions/audit) | Server caps `size` at `MAX_PAGE_SIZE = 200` | Memory exhaustion / DoS via unbounded `findAll()` | High | Performance |
| ADM-005 | Lightweight user summary | `GET /api/admin/users` | Returns `AdminUserSummary` without 1MB base64 `avatar` or `passwordHash` | Huge payloads & sensitive field exposure | High | Security |
| ADM-006 | Guest bookings in BookingsManager | Guest booking (`user: null`) in `PENDING` & `COMPLETED` lists | Renders `guestName` / `guestEmail` cleanly without TypeError (E2E-006) | Single guest booking crashes entire admin page | High | Edge |
| ADM-007 | Analytics 30-day KL window | `GET /api/analytics/summary` at 04:00 MYT (20:00 UTC prev day) | Exactly 30 daily buckets ending today in `Asia/Kuala_Lumpur`, zero-filled | Off-by-one day or 31 buckets | Medium | Edge |
| ADM-008 | Analytics real KPIs | Completed bookings + redeemed vouchers exist | Returns live `totalRedemptions`, `fulfilledRedemptions`, `completedBookings`, `economyVelocity` | Hardcoded placeholder KPIs misleading curator | Medium | Happy |
| ADM-009 | Member drawer live refresh | Adjust member points while drawer is open (E2E-005) | Open drawer derives member from query list and shows updated balance immediately | Stale balance shown in drawer | Medium | UI |
| ADM-010 | Staff roster CRUD | Create, edit schedule, reset default, deactivate via `/api/staff` | Persisted in `staff_members` table; duplicate name returns `400` | Prototype-only local state lost on reload | Medium | Happy |
| ADM-011 | Review moderation | Approve (`+25 pts`) vs Reject via `/api/reviews/{id}/{decision}` | Approve credits member + writes `REVIEW_BONUS` log; Reject awards 0; re-moderation rejected (`400`) | Double-approving review for infinite points | High | Business Logic |
| ADM-012 | Voucher validator UI | Submit active voucher ID / QR token, then unknown/redeemed code | Active → `Access Granted`; invalid/expired/redeemed → `Access Denied` + reason | Unwired validator UI | High | Happy |
| ADM-013 | Anonymous member search | Member with `fullName: null` in `MemberManager` | Displays `Anonymous`, search & Points sort work without crashing | NullPointer / TypeError on `.toLowerCase()` | Medium | Edge |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Unbounded Admin Table Dumps (DoS / PII) | Admin list endpoints loaded entire tables including base64 avatars into memory | Request `/api/admin/users`, `/bookings/all`, `/admin/activity` on large DB | OOM crash, slow loads, excess PII exposure | High | **Fixed** (All list endpoints use `Pageable` capped at `200`, `AdminUserSummary` DTO, and `@JsonIgnoreProperties` on nested `Booking.user`/`Voucher.user`). |
| V-02 | Analytics Full-Table Java Aggregation | `/api/analytics/summary` called `bookingRepository.findAll()` and `userRepository.findAll()` | Hit `/api/analytics/summary` | Memory exhaustion at scale | High | **Fixed** (Replaced with DB aggregate queries: `dailyCompletedTotals`, `countByTier`, `countByServiceName`, `countByStatus`). |
| V-03 | Missing Admin Audit Attribution | Manual points/tier changes had no record of which admin acted | Call `/api/admin/points/adjust` or `/tier/override` | Zero insider accountability | High | **Fixed** (`V7__Admin_Audit_Log.sql` + `AdminAuditLog` written for all adjustments, overrides, and admin redemptions). |
| V-04 | Unauthenticated `/actuator/**` & `/h2-console/**` | External visitor inspects DB beans, env, or H2 console | Browse `/actuator/env` or `/h2-console` | Full DB/secret compromise | Critical | **Fixed** (`SecurityConfig` locks `/actuator/**` and `/h2-console/**` to `ROLE_ADMIN`, `health.show-details: when-authorized`, H2 disabled in `application-prod.yml`). |
| V-05 | Role Label & Multi-Role Alignment | `AdminRoute` permits only `ROLE_ADMIN` while `AtelierDashboard` checked `'owner'` | Sign in as `ROLE_ADMIN` | Incorrect `"Staff"` badge on owner session | Low | **Fixed** (`AtelierDashboard` recognizes `ROLE_ADMIN` as `isOwner`). |
