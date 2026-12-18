# Hyecuts: The Studio — QA Testing Index & Coverage Dashboard

> Last updated: December 2026 · Methodology defined in [2026-06-24-qa-test-plan-design.md](./2026-06-24-qa-test-plan-design.md).

---

## Module Matrix Index

| # | Module | Document | Primary Automated Coverage | Status |
|---|---|---|---|---|
| 01 | Auth & Authorization | [01-auth-authorization.md](./01-auth-authorization.md) | `JwtUtilTest`, `JwtRequestFilterTest`, `CustomUserDetailsServiceTest`, `AccountResolutionIntegrationTest`, `AuthController*Test`, `RateLimit*Test`, `AuthProvider.test.tsx`, `OAuth2Callback.test.tsx`, `ProtectedRoute.test.tsx`, `AdminRoute.test.tsx`, `e2e/auth.spec.ts` | Hardened (note: original June 2026 critical findings V-01/V-04/V-07/V-11/V-14/V-15/V-16/V-19 are fixed in code) |
| 02 | Booking Flow | [02-booking-flow.md](./02-booking-flow.md) | `BookingServiceTest`, `BookingController*Test`, `BookingEndpointSecurityTest`, `BusinessHoursTest`, `BusinessHoursParityTest`, `BookingRepositoryTest`, `BookingFlow.test.tsx`, `RescheduleModal.test.tsx`, `useBookingStore.test.ts`, `availability.test.ts`, `e2e/booking.spec.ts` | Hardened (DB uniqueness `V5`, `@Version` `V8`, guest bookings `V9`, reschedule cap `V10`, `NO_SHOW` guards, KL timezone clock, cancel UI) |
| 03 | Loyalty & Tiers | [03-loyalty-tiers.md](./03-loyalty-tiers.md) | `LoyaltyServiceTest`, `BenefitsServiceTest`, `GlobalSettingsServiceTest`, `UserRepositoryTest`, `QuarterlyVoucherSchedulerTest`, `useTierProgress.test.ts`, `useLoungeData.test.ts` | Hardened & Complete |
| 04 | Rewards & Vouchers | [04-rewards-vouchers.md](./04-rewards-vouchers.md) | `RewardServiceTest`, `RewardErrorResponseTest`, `VoucherRepositoryTest`, `VoucherQrServiceTest`, `RewardsInventory.test.tsx`, `e2e/admin.spec.ts` | Hardened & Complete |
| 05 | Admin Dashboard (Atelier) | [05-admin-dashboard.md](./05-admin-dashboard.md) | `AnalyticsControllerTest`, `StaffServiceTest`, `ReviewServiceTest`, `ConcurrentUpdateResponseTest`, `e2e/admin.spec.ts` | Hardened & Complete |
| 06 | Gamification | [06-gamification.md](./06-gamification.md) | `GamificationServiceTest`, `GamificationControllerAuthorizationTest`, `MissionsPanel.test.tsx` | Hardened & Complete |
| 07 | User Profile & PDPA | [07-user-profile.md](./07-user-profile.md) | `LoyaltyServiceTest`, `IdentifierAvailabilityTest`, `phone.test.ts`, `e2e/profile.spec.ts` | Hardened & Complete |
| 08 | Barber Services | [08-barber-services.md](./08-barber-services.md) | `BarberServiceServiceTest`, `NameUniquenessQueryTest`, `hyecuts.test.ts` | Hardened & Complete |
| 09 | Payments (Stripe) | [09-payments.md](./09-payments.md) | `PaymentControllerTest`, `PaymentStep.test.tsx`, `e2e/booking.spec.ts` | Hardened (v1) |
| 10 | Frontend UI/UX, i18n & PWA | [10-frontend-uiux.md](./10-frontend-uiux.md) | `App.test.tsx`, `tokens.test.ts`, `i18n/config.test.ts`, `usePWAInstall.test.ts`, `datetime.test.ts`, `text.test.ts`, `client.test.ts`, `e2e/frontend-ui.spec.ts` | Complete |
| 11 | Infrastructure & Security | [11-infrastructure-security.md](./11-infrastructure-security.md) | `MigrationSchemaCoverageTest`, `GlobalExceptionHandlerTest`, `RateLimitContextTest`, `.github/workflows/ci.yml` | Hardened & Complete |

---

## Automated Verification Commands

```bash
# Frontend: design tokens, ESLint, Vitest unit tests, TypeScript + Vite build
npm run tokens -- --check
npm run lint
npm test
npm run build

# End-to-End: Playwright against production build + MockApi
npm run test:e2e

# Backend: JUnit 5, Mockito, @DataJpaTest, @WebMvcTest, Flyway schema coverage
cd backend && ./gradlew test
```
