# Module 06: Gamification (Badges, Missions, Streaks & Activity) — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `GamificationService`, `GamificationController`, `MissionsPanel`, `pickMissions`, `BadgeShowcase`, `ActivityFeed`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| GAM-001 | Badge creation validation | Blank name or case-insensitive duplicate name | `400 Bad Request` (`InvalidRequestException`) | Corrupt/duplicate badges | Medium | Sad |
| GAM-002 | Mission creation validation | Blank title, invalid type (`MONTHLY`), negative `rewardPoints`, `requiredCount < 1` | `400 Bad Request`; valid type normalized to uppercase (`DAILY`/`WEEKLY`/`QUEST`) | Unrenderable missions or divide-by-zero progress | High | Sad |
| GAM-003 | Horizontal authz on user gamification data | Member A calls `/api/gamification/badges/{B}`, `/missions/{B}`, `/activity/{B}` | `403 Forbidden` | Cross-member activity/badge snooping | Critical | Security |
| GAM-004 | Admin read access | `ROLE_ADMIN` queries any member's badges/missions/activity | `200 OK` | Broken admin oversight | Medium | Happy |
| GAM-005 | Automatic booking completion progression | Member completes 1st, 5th booking | `streakWeeks` updated; milestone badges (`First Blood`, `The Regular`, etc.) awarded; `BOOKING` missions increment & award `rewardPoints` + `MISSION_COMPLETED` log | Static/dead gamification engine | High | Business Logic |
| GAM-006 | Mission progress idempotency | Completed mission when another booking completes | Completed mission is not re-awarded | Infinite mission points farming | Critical | Business Logic |
| GAM-007 | Mission panel slot picking (`pickMissions`) | Mix of DAILY, WEEKLY, QUEST, open & completed | Shows max 3 missions, open before completed, round-robin across mission types | Quests starved by daily/completed items | Medium | UI |
| GAM-008 | Zero `requiredCount` UI guard | Mission with `requiredCount: null` or `0` | Renders safely without `NaN%` / `Infinity%` width | Broken CSS bar | Low | Edge |
| GAM-009 | Badge full collection modal | Member clicks `"View Collection"` in `BadgeShowcase` | Opens modal listing all badges with descriptions & unlock date | Dead `<a href="#">` anchor | Low | UI |
| GAM-010 | Activity feed PII hygiene | `GET /api/gamification/activity/{id}` & `/api/admin/activity` | `ActivityLog.user` is `@JsonIgnore`d; no base64 avatars or passwords leaked | Excess PII exposure | High | Security |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | IDOR on Gamification User Endpoints | Member passes another member's UUID to `/api/gamification/activity/{userId}` | Send GET with User A JWT and User B UUID | Private transaction/visit history leaked | High | **Fixed** (`GamificationController` enforces `AuthorizationUtil.requireSelfOrAdmin`, verified by `GamificationControllerAuthorizationTest`). |
| V-02 | Unauthenticated Admin Badge/Mission Creation | Non-admin posts fake high-reward mission | `POST /api/gamification/missions` with `ROLE_USER` JWT | Arbitrary points minting | Critical | **Fixed** (`SecurityConfig` restricts `POST /api/gamification/badges` and `/missions` to `ROLE_ADMIN`). |
| V-03 | Unvalidated Mission `requiredCount=0` / Negative Points | Admin submits `requiredCount: 0` or `rewardPoints: -50` | `POST /api/gamification/missions` | Broken progress math or point deduction | Medium | **Fixed** (`GamificationService.createMission` enforces `requiredCount >= 1`, `rewardPoints >= 0`, allowed types). |
| V-04 | Unbounded Admin Activity Dump | `/api/admin/activity` loaded full `point_transactions` table | `GET /api/admin/activity` | OOM DoS on large tables | Medium | **Fixed** (`Pageable` capped at 200, sorted by `timestamp DESC`). |
