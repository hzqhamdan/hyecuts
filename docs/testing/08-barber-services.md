# Module 08: Barber Services — QA Test Matrix & Vulnerability Report

> Last updated: December 2026 · Covers `BarberServiceService`, `BarberServiceController`, `BookingFlow` service catalog resolution, `src/data/hyecuts.ts`.

---

## QA Test Matrix

| ID | Feature | Input | Expected Result | Actual Risk | Priority | Test Type |
|---|---|---|---|---|---|---|
| SVC-001 | List active services (public) | `GET /api/services/active` without token | `200 OK` returning only `isActive=true` services | Inactive services exposed to booking | Medium | Happy |
| SVC-002 | List all services (admin) | `GET /api/services/all` as `ROLE_USER` vs `ROLE_ADMIN` | `403` for member; `200` (active + inactive) for admin | Leaking internal/draft services | Low | Security |
| SVC-003 | Create service validation | Blank name, negative price, `>2` decimals (`10.999`), `durationMinutes <= 0`, `basePoints < 0` | `400 Bad Request` (`InvalidRequestException`) | Negative price manipulation or zero-duration slot | High | Sad |
| SVC-004 | Duplicate service name (CI) | Create `"adult hair cut"` when `"Adult Hair Cut"` exists | `400 Bad Request` (`existsByNameIgnoreCase`) | Raw SQL 500 constraint violation | Medium | Edge |
| SVC-005 | ID overwrite protection on create | `POST /api/services` with `{ id: 1, priceMyr: 0 }` | `id` forced to `null` before save (cannot overwrite existing service) | Mass-assignment overwrite of service price | High | Security |
| SVC-006 | Update service (admin) | `PUT /api/services/{id}` with updated price/duration/active flag | `200 OK` updated; `404` if missing; `400` on invalid values | No edit capability without raw SQL | Medium | Happy |
| SVC-007 | Soft-deactivate service | `PUT /api/services/{id}/deactivate` | Sets `isActive=false`; existing bookings retain FK integrity; UI marks service `Unavailable` (BK-019) | Hard delete breaking historical bookings | High | Business Logic |
| SVC-008 | Missing DB service in BookingFlow | Service exists in static UI list but not in `/services/active` | Marked `aria-disabled="true"` with `Unavailable` badge; never falls back to `serviceId=1` (BK-019) | Booking wrong service/price silently | High | Edge |
| SVC-009 | `/services/active` load failure | `GET /services/active` returns `500` | Error banner with `Retry` shown immediately on Step 1; all services disabled (BK-020) | Silent fallback to id 1 | High | Sad |
| SVC-010 | Business hours parity | Compare `src/data/hyecuts.ts` vs `BusinessHours.java` | Exact parity across all 7 days (`BusinessHoursParityTest`) | Frontend/backend hours drift | High | Edge |

---

## Vulnerability & Risk Report

| ID | Title | Attack Scenario | Steps to Reproduce | Impact | Severity | Status & Remediation |
|---|---|---|---|---|---|---|
| V-01 | Service Overwrite via `id` in `POST /api/services` | Admin payload carrying existing `id` overwrites a service record | `POST /api/services` with `{ id: 1, ... }` | Accidental/malicious overwrite | Medium | **Fixed** (`BarberServiceService.saveService` sets `service.setId(null)`). |
| V-02 | Silent Fallback to `serviceId=1` on Name Mismatch | Admin renames/deactivates a service; frontend booked id 1 at wrong price | Deactivate service, complete booking wizard | Financial mismatch & wrong appointment | High | **Fixed** (`BookingFlow` resolves IDs from `/services/active` and refuses unresolvable selections; `BookingService` rejects inactive services). |
| V-03 | Unauthenticated Service Mutations | Non-admin calls `POST /api/services` or `PUT /api/services/{id}/deactivate` | Send request with `ROLE_USER` JWT | Catalog tampering | High | **Fixed** (`SecurityConfig` restricts `POST`/`PUT` and `GET /all` to `ROLE_ADMIN`). |
