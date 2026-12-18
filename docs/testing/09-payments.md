# Module 09: Payments (Stripe Deposits) — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `PaymentController`, `PaymentStep.tsx`, `useBookingStore.ts`, `BookingFlow.tsx` Step 5.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| PAY-001 | Create deposit PaymentIntent | Authenticated member, `serviceId=1` (RM 25.00) | `200 OK` `{ clientSecret, depositAmount: "12.50" }`, Stripe amount = `1250` sen (`myr`) | Wrong deposit amount or currency | Critical | Happy |
| PAY-002 | Odd-sen HALF_UP rounding | `serviceId` with `priceMyr = 25.55` | `1278` sen (`RM 12.78`), never truncated to `1277` | Undercharging 1 sen per odd price | Medium | Edge |
| PAY-003 | Server-side price authority | Client sends manipulated amount or spoofed `userId` | Amount computed strictly from DB `service.priceMyr`; `userId` metadata set from authenticated principal | Paying RM 0.01 deposit for RM 200 service | Critical | Security |
| PAY-004 | Missing or inactive service | `serviceId: null` or `isActive: false` or unknown ID | `400` (missing/inactive) or `404` (unknown); UI refuses to load Stripe and shows `role="alert"` | Charging deposit for discontinued service | High | Sad |
| PAY-005 | Guest cannot create intent | Unauthenticated `POST /api/payments/create-intent` | `401 Unauthorized`; UI hides "Proceed to Payment" for guests | Unauthenticated Stripe API quota abuse | High | Security |
| PAY-006 | Stripe provider outage | Stripe SDK throws `StripeException` | `502 Bad Gateway` with sanitized message `"The payment provider is unavailable. Please try again."` | Leaking Stripe account/key internals | High | Sad |
| PAY-007 | Service change invalidates cached intent | Member opens Step 5 for Service A, goes back 4 steps, selects Service B | `useBookingStore.setSelectedService` clears `clientSecret` & `depositAmount`; Step 5 creates fresh intent for Service B | Charging Service A's deposit for Service B | High | Edge |
| PAY-008 | Duplicate intent prevention on StrictMode | Double-invoked `useEffect` in React 19 dev mode | `requestedFor` ref prevents second `POST /payments/create-intent` for same `serviceId` | Orphaned duplicate PaymentIntents in Stripe | Medium | Edge |
| PAY-009 | PaymentIntent linked to booking | Member completes Stripe deposit in `PaymentStep` | `onPaymentSuccess(paymentIntent.id)` passes `paymentIntentId` into `POST /api/bookings` (stored in `bookings.payment_intent_id`) | Unlinked charge with no booking trace | High | Business Logic |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Client-Side Price Tampering / `NaN` Deposit | Frontend previously parsed `"RM 25"` and sent/used fallback `serviceId=1` | Inspect Step 5 network payload | Charging wrong amount or `NaN` | High | **Fixed** (`PaymentController` reads authoritative DB `priceMyr`; `PaymentStep` requires resolved `serviceId` and displays server `depositAmount`). |
| V-02 | Deposit Truncation (25.55 → 1277 sen) | Integer truncation dropped fractional half-sen | Book RM 25.55 service | Accounting discrepancy | Low | **Fixed** (`RoundingMode.HALF_UP` → `1278` sen, verified by `PaymentControllerTest`). |
| V-03 | Stripe Raw Exception Leakage | `StripeException.getMessage()` returned directly to browser | Trigger Stripe error | Leaks internal Stripe keys/config hints | Medium | **Fixed** (Sanitized `502` response message; unexpected failures return generic `500`). |
| V-04 | No Server-Side Webhook / Post-Charge Booking Failure | Network drops after `stripe.confirmPayment()` succeeds before `POST /api/bookings` | Kill network between Stripe confirm and `/bookings` POST | Member charged without confirmed booking | Medium | **Mitigated / Open v2** (`payment_intent_id` is now recorded on `bookings` for reconciliation; adding a Stripe webhook + automatic refund on failed booking is tracked for v2 deposit rollout per PRD D-06). |
