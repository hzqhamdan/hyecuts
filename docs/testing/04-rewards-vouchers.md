# Module 04: Rewards & Vouchers — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `RewardService`, `VoucherQrService`, `RewardController`, `AdminController` redemption endpoints, `RewardPortfolio`, `VouchersPanel`, `VoucherModal`, `ValidatorView`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| RW-001 | List active rewards | `GET /api/rewards` | Returns catalog; Member Lounge filters `isActive && !systemOnly` | Inactive or system-only rewards shown to members | Medium | Happy |
| RW-002 | Redeem eligible reward | Sufficient points, eligible tier, stock > 0 | Atomic stock decrement + atomic point deduction + `V-` voucher + negative `ActivityLog` | Partial state on mid-flight error | Critical | Happy |
| RW-003 | Insufficient points | Balance < `pointsCost` | `400 Bad Request` (`Insufficient points`), stock rolled back | Stock permanently lost on failed points check | High | Sad |
| RW-004 | Out of stock race | 2 concurrent redemptions for last unit (`stockCount=1`) | Exactly 1 succeeds via `decrementStockIfAvailable`; loser gets `400 Out of stock` | Overselling limited physical merchandise | Critical | Concurrency |
| RW-005 | Tier-locked reward | `MEMBER` redeems `PATRON`-only reward | `400` (`Your tier does not qualify for this reward.`) | Lower tier redeeming VIP perks | High | Security |
| RW-006 | Unknown `minTier` on DB row | Corrupted `minTier="DIAMOND"` | Fails closed to `Tier.PATRON` | Fail-open letting all members redeem | High | Security |
| RW-007 | Direct redemption of system-only reward | Patron calls `POST /api/rewards/redeem/{id}/{quarterlyRewardId}` | `400` (`This reward is issued automatically and cannot be redeemed directly.`) | Unlimited free Patron vouchers minted at 0 cost | Critical | Security |
| RW-008 | Double voucher fulfillment | Staff submits same `V-` voucher twice concurrently | Atomic `fulfillIfActive` succeeds once; 2nd returns `400 Voucher has already been redeemed.` | Double free haircut on one voucher | Critical | Concurrency |
| RW-009 | Expired voucher fulfillment | Staff validates voucher past `expiresAt` | `400` (`Voucher is expired or no longer active.`) | Redeeming expired quarterly voucher | High | Business Logic |
| RW-010 | HMAC QR generation | Member requests `GET /api/rewards/vouchers/{uid}/{vid}/qr` | Returns `voucherId|expiresEpoch|hmacHex` valid for 60 min | Static replayable screenshot | High | Security |
| RW-011 | HMAC QR tampering / expiry | Tampered signature or token > 60 min old submitted to `/api/admin/redemptions/validate` | `400` (`Invalid QR voucher signature` / `QR code has expired`) | Forged voucher fulfillment | Critical | Security |
| RW-012 | Reward creation validation (RW-030) | Negative cost, negative stock, blank title, unknown tier, or existing `id` in payload | `400` on invalid input; `id` forced to `null` on create | Overwriting existing rewards or negative-cost point minting | Critical | Security |
| RW-013 | Horizontal access on vouchers | User A calls `GET /api/rewards/vouchers/{userB}` or `/qr` | `403 Forbidden` | Stealing another member's voucher code | Critical | Security |
| RW-014 | Duplicate quarterly reward seed | Fresh Flyway DB (`V3`) + `DatabaseSeeder` startup | `DatabaseSeeder` checks `findFirstByTitle` before inserting; scheduler uses `findFirstByTitle` | `IncorrectResultSizeDataAccessException` crashing quarterly job | High | Edge |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Unlimited Free Patron Voucher Minting | Any Patron calls `POST /api/rewards/redeem/{uid}/{quarterlyId}` repeatedly since `pointsCost=0, stockCount=null` | Fetch `/api/rewards`, find `"Quarterly Complimentary Service"`, POST redeem in a loop | Unlimited complimentary haircuts | Critical | **Fixed** (`V13` adds `rewards.system_only`, marked `TRUE` on Quarterly reward; `RewardService.redeemReward` rejects `systemOnly`; Lounge filters it out). |
| V-02 | Concurrent Last-Unit Stock Oversell | Two members redeem last unit simultaneously | Fire two parallel `POST /api/rewards/redeem/...` | Negative stock / unfulfillable vouchers | High | **Fixed** (`RewardRepository.decrementStockIfAvailable` atomic conditional UPDATE + `@Transactional` rollback). |
| V-03 | Voucher Double-Fulfillment Race | Two staff scan same voucher simultaneously | Fire two parallel `POST /api/admin/redemptions/{id}/fulfill` | Voucher redeemed twice | Critical | **Fixed** (`VoucherRepository.fulfillIfActive` atomic conditional UPDATE with `clearAutomatically = true`). |
| V-04 | Screenshot Replay of Voucher Codes | Member screenshots voucher and shares it | Reuse static code after screenshot | Fraudulent redemption | Medium | **Fixed** (`VoucherQrService` generates 60-min HMAC-SHA256 tokens verified on `/api/admin/redemptions/validate`). |
| V-05 | Stale Persistence Context After Bulk Fulfillment | Controller returns pre-update `ACTIVE` voucher after bulk UPDATE | Call `/fulfill` and inspect returned JSON `status` | Confusing staff UI state | Medium | **Fixed** (`@Modifying(clearAutomatically = true)` + re-read in `RewardService.fulfillVoucher`). |
