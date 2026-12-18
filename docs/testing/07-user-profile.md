# Module 07: User Profile & PDPA Compliance — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `LoyaltyController` profile CRUD, `AuthController.changePassword`, `LoyaltyService.updateUser` & `deleteUser`, `IdentifierAvailability`, `UserProfileModal`, `phone.ts`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| PRF-001 | Fetch own profile | `GET /api/loyalty/profile/{self}` | `200 OK` without `passwordHash` | Password hash exposure | Critical | Security |
| PRF-002 | Horizontal IDOR on profile | User A calls `GET`/`PUT`/`DELETE /api/loyalty/profile/{userB}` | `403 Forbidden` | Account data theft or unauthorized erasure | Critical | Security |
| PRF-003 | Blank email/username on update | `email: "   "`, `username: ""` | Treated as "do not change", original preserved | Locking user out with blank login identifier | High | Edge |
| PRF-004 | Cross-column email/username squatting (AUTH-027) | User A sets `username` to User B's `email` (any case) or vice versa | `409 Conflict` (`UsernameAlreadyInUseException` / `EmailAlreadyInUseException`) | Hijacking another user's login resolution | Critical | Security |
| PRF-005 | Self case-change allowed | User updates username to own email in different casing | `200 OK` (`isTakenByAnotherUser` excludes self) | False conflict blocking valid edits | Medium | Edge |
| PRF-006 | Malaysian phone normalization (E2E-007) | `0198765432` and `01112345678` | Saved as `+60 19-876 5432` and `+60 11-1234 5678` | Leading `0` corrupting phone number & truncating last digit | Medium | Edge |
| PRF-007 | Avatar size enforcement | > 1MB image in UI; > 1,000,000 chars on API | UI alerts & rejects; API rejects via `@Size(max = 1_000_000)` (`400`) | DB column overflow / storage DoS | High | Security |
| PRF-008 | Change password (local account) | Valid current password + 8–72 char new password via `PUT /api/auth/password` | `200 OK`, BCrypt hash updated; wrong current password → `400` | Unwired password change UI | High | Happy |
| PRF-009 | Change password (OAuth account) | Google OAuth user calls `PUT /api/auth/password` | `400` refusing local password change for OAuth account | Confusing auth state | Medium | Sad |
| PRF-010 | PDPA JSON data export | Member clicks `Export Data (JSON)` | Downloads `thestudio_export_<8chars>.json` containing profile, activities, vouchers, badges, missions | Missing statutory PDPA portability | High | Compliance |
| PRF-011 | PDPA account deletion | Member confirms deletion → `DELETE /api/loyalty/profile/{id}` | Anonymizes email/username (`deleted-<uuid>@hyecuts.invalid`), wipes PII (`fullName`, `phone`, `dob`, `avatar`, hair, `oauthProvider`), randomizes password, invalidates JWT | FK cascade failure or retaining PII after erasure | Critical | Compliance |
| PRF-012 | PDPA consent timestamp on register | Register with `pdpaConsent: true` | Persists `users.pdpa_consent_at` in KL time | Unlogged PDPA consent | High | Compliance |
| PRF-013 | Accessible form labels | `UserProfileModal` General Info fields | Every `<label>` binds via `htmlFor`/`id` to its input | Poor screen-reader accessibility | Low | UI |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Cross-Column Login Identifier Squatting (AUTH-027) | User A sets `username = "victim@example.com"`, colliding with Victim's email | `PUT /api/loyalty/profile/{A}` with `username: victimEmail` | Victim sign-in fails or collides | Critical | **Fixed** (`IdentifierAvailability.isTakenByAnotherUser` checks both `email` and `username` case-insensitively). |
| V-02 | Unbounded Avatar String Payload | Attacker sends 50MB base64 string in `PUT /api/loyalty/profile/{id}` | POST huge `avatar` JSON bypassing frontend 1MB check | Memory spike / DB error | High | **Fixed** (`@Size(max = 1_000_000)` added to `UpdateProfileRequest.avatar`). |
| V-03 | Active JWT Reuse After Account Deletion | Stolen JWT reused after `DELETE /api/loyalty/profile/{id}` | Send authenticated GET with pre-deletion JWT | Access to anonymized account | High | **Fixed** (`deleteUser` randomizes `email`, causing `JwtUtil.validateToken` subject check to fail immediately). |
| V-04 | Unauthenticated Access to `PUT /api/auth/password` | `/api/auth/**` was `permitAll()` | Call `PUT /api/auth/password` without JWT | Null principal NPE or bypass | Critical | **Fixed** (`SecurityConfig` places `PUT /api/auth/password` as `.authenticated()` before `/api/auth/**`). |
