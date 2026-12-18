# Module 03: Loyalty & Tiers — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `LoyaltyService`, `BenefitsService`, `GlobalSettingsService`, `LoyaltyController`, `BenefitsController`, `QuarterlyVoucherScheduler`, `useTierProgress`, `useLoungeData`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| LOY-001 | Base earn rate | RM 25 haircut, `POINTS_PER_MYR=1`, `MEMBER` | +25 current & lifetime points | Misconfigured default fallback (`10` vs `1`) inflating balances | High | Happy |
| LOY-002 | Insider+ 10% bonus | RM 25 haircut, `INSIDER` | +27 current & lifetime points (floor rounding) | Bonus omitted or recorded differently in `ActivityLog` | High | Happy |
| LOY-003 | Tier boundary thresholds | 0, 99, 100, 349, 350, 749, 750, 1499, 1500 lifetime pts | Exact `MEMBER`/`INSIDER`/`ARTISAN`/`CONNOISSEUR`/`PATRON` | Off-by-one boundary error | High | Edge |
| LOY-004 | Bonus tips tier crossing | 1450 lifetime pts + 46 base pts (+10% = 50) | Crosses 1500 → `PATRON` | Tier evaluated on base pts instead of credited pts | Medium | Edge |
| LOY-005 | Negative admin adjustment | Admin adjusts `-100` pts on `ARTISAN` (350/350) | `currentPoints=250`, `lifetimePoints=350`, tier stays `ARTISAN`, no +10% bonus amplification | Decrementing `lifetimePoints` violates `tier-system.md` | Critical | Business Logic |
| LOY-006 | Negative balance floor | Admin adjusts `-50` pts on balance `20` | `currentPoints` floors at `0`, `lifetimePoints` unchanged | Negative spendable balance | High | Edge |
| LOY-007 | Integer overflow clamp | `Integer.MAX_VALUE` multiplier or huge adjustment | Clamped safely to `Integer.MAX_VALUE` in `long`/`BigDecimal` math | Silent int overflow wrapping negative | Critical | Security |
| LOY-008 | Tier override without lifetime inflation (LOY-014) | Admin overrides 0-pt user to `PATRON`, then earns 10 pts | Tier remains `PATRON`, `lifetimePoints=10` | Subsequent earn auto-demotes overridden tier | High | Business Logic |
| LOY-009 | Invalid tier override | `tier="GOLD"` | HTTP `400 Bad Request` (`InvalidRequestException`), no audit log | HTTP 500 leaking raw exception | Medium | Sad |
| LOY-010 | Concurrent earn + redeem (LOY-021) | Parallel `redeemPoints` + `addPointsToUser` | Atomic UPDATE bumps `@Version`; stale save fails with `409 Conflict` | Lost update silently restoring spent points | Critical | Concurrency |
| LOY-011 | Negative cost on `/loyalty/redeem` | `cost=-1000` | Rejected with `400`, zero DB writes | Minting points via negative redemption cost | Critical | Security |
| LOY-012 | Seasonal multiplier | `SEASONAL_MULTIPLIER=1.5`, RM 100 service | Base points = 150 (then Insider+ bonus applied) | Configured multiplier ignored | Medium | Happy |
| LOY-013 | Artisan+ monthly beard trim | `ARTISAN` claims via `POST /api/benefits/{id}/beard-trim` twice in one month | 1st succeeds + logs activity; 2nd returns `400` | Unlimited free beard trims | High | Business Logic |
| LOY-014 | Connoisseur+ annual birthday bonus | Birth month matches KL month; claim twice | 1st awards +100 pts + `BIRTHDAY_BONUS` log; 2nd returns `400` | Multiple birthday bonuses in same year | High | Business Logic |
| LOY-015 | Quarterly Patron scheduler | Multiple replicas trigger on quarter start | Atomic `markQuarterlyVoucherIssued` issues exactly 1 `Q-` voucher per Patron | Duplicate quarterly vouchers across replicas | High | Concurrency |
| LOY-016 | Lounge tier progress arc | Member with 400 lifetime pts, 50 spendable pts | Arc uses `lifetimePoints` (400), not `pointsBalance` (50) | Progress bar drops when spending rewards | Medium | UI |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Concurrent Earn + Redeem Lost Update | Attacker races reward redemption with booking completion to keep spent points | Send simultaneous `POST /api/rewards/redeem/...` and `/complete` | Free rewards without point deduction | Critical | **Fixed** (`V12__User_Optimistic_Lock.sql`, `@Version` on `User`, atomic `deductPointsIfSufficient` bumping version). |
| V-02 | Negative Admin Adjustment Decrements Lifetime & Amplifies -10% | Admin corrects -100 pts on Insider+ member; code subtracted -110 from both `currentPoints` and `lifetimePoints` | `POST /api/admin/points/adjust/{id}?points=-100` | Corrupted lifetime total & negative balance | High | **Fixed** (`LoyaltyService.addPointsToUser` now floors `currentPoints` at 0, skips Insider bonus, leaves `lifetimePoints` intact). |
| V-03 | Unauthenticated Direct Mint/Burn on `/loyalty/earn` & `/redeem` | Regular member invokes `/api/loyalty/earn/{id}?points=9999` | Call endpoint with `ROLE_USER` JWT | Infinite points & Patron tier | Critical | **Fixed** (`SecurityConfig` restricts `/api/loyalty/earn/**` and `/redeem/**` to `ROLE_ADMIN`; `redeemPointsWithAudit` logs both audit & activity). |
| V-04 | Benefits Endpoints Unexposed / Unprotected | Member tries to claim another user's birthday bonus or beard trim | `POST /api/benefits/{otherUserId}/birthday-bonus` | Unauthorized benefit consumption | High | **Fixed** (`BenefitsController` enforces `AuthorizationUtil.requireSelfOrAdmin` on all endpoints). |
| V-05 | Timezone Drift on Monthly/Birthday/Quarterly Checks | Server in UTC runs 8 hours behind Malaysia time | Claim birthday bonus between 00:00 and 08:00 MYT on 1st of month | Premature rejection or missed quarter boundary | Medium | **Fixed** (`BenefitsService` & `QuarterlyVoucherScheduler` now use injected `Clock` with `Asia/Kuala_Lumpur` zone). |
