package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.model.Booking;
import com.hyecuts.loyalty.model.BarberService;
import com.hyecuts.loyalty.model.User;
import com.hyecuts.loyalty.repository.UserRepository;
import com.hyecuts.loyalty.security.AuthorizationUtil;
import com.hyecuts.loyalty.security.CustomUserDetails;
import com.hyecuts.loyalty.security.RateLimitGuard;
import com.hyecuts.loyalty.service.BarberServiceService;
import com.hyecuts.loyalty.service.BookingRestrictedException;
import com.hyecuts.loyalty.service.BookingRuleException;
import com.hyecuts.loyalty.service.BookingService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;
    private final UserRepository userRepository;
    private final BarberServiceService barberServiceService;
    private final RateLimitGuard rateLimitGuard;

    public BookingController(BookingService bookingService,
                             UserRepository userRepository,
                             BarberServiceService barberServiceService,
                             RateLimitGuard rateLimitGuard) {
        this.bookingService = bookingService;
        this.userRepository = userRepository;
        this.barberServiceService = barberServiceService;
        this.rateLimitGuard = rateLimitGuard;
    }

    public static class CreateBookingRequest {
        public UUID userId;
        public Long serviceId;
        public String appointmentTime; // ISO 8601 string
        // Only used — and required — when the caller isn't authenticated
        // (BK-002: a real guest booking, not the fabricated-confirmation
        // no-op this used to be).
        public String guestName;
        public String guestEmail;
        public String guestPhone;
        public String staffName;
        public String paymentIntentId;
        public Boolean cancellationPolicyAccepted;
    }

    // User endpoint — also reachable by guests (see SecurityConfig: POST
    // /api/bookings is the one unauthenticated write in this controller).
    @PostMapping
    public ResponseEntity<?> createBooking(@RequestBody CreateBookingRequest request,
                                           @AuthenticationPrincipal CustomUserDetails principal,
                                           HttpServletRequest httpRequest) {
        Booking newBooking = new Booking();

        if (principal != null) {
            // The booking always belongs to the caller, regardless of what userId the client sent.
            User user = userRepository.findById(principal.getId()).orElse(null);
            if (user == null) {
                return ResponseEntity.badRequest().body("User not found");
            }
            newBooking.setUser(user);
        } else {
            // Guests only. An authenticated caller is accountable and traceable,
            // so their bookings are not limited. Using the resolved principal
            // rather than the presence of an Authorization header matters: a
            // request carrying a garbage token arrives here with principal ==
            // null, and must be limited exactly like any other guest.
            rateLimitGuard.checkAndConsumeGuestBooking(httpRequest.getRemoteAddr());

            if (isBlank(request.guestName) || isBlank(request.guestEmail) || isBlank(request.guestPhone)) {
                return ResponseEntity.badRequest().body("Guest bookings require a name, email, and phone number.");
            }
            newBooking.setGuestName(request.guestName.trim());
            newBooking.setGuestEmail(request.guestEmail.trim());
            newBooking.setGuestPhone(request.guestPhone.trim());
        }

        BarberService service = barberServiceService.getServiceById(request.serviceId).orElse(null);
        if (service == null) {
            return ResponseEntity.badRequest().body("Service not found");
        }

        newBooking.setService(service);
        newBooking.setTotalPriceMyr(service.getPriceMyr());
        newBooking.setStatus(Booking.BookingStatus.PENDING);
        if (!isBlank(request.staffName)) {
            newBooking.setStaffName(request.staffName.trim());
        }
        if (!isBlank(request.paymentIntentId)) {
            newBooking.setPaymentIntentId(request.paymentIntentId.trim());
        }
        if (Boolean.TRUE.equals(request.cancellationPolicyAccepted)) {
            newBooking.setCancellationPolicyAccepted(true);
        }

        if (isBlank(request.appointmentTime)) {
            return ResponseEntity.badRequest().body(MALFORMED_TIME);
        }
        try {
            // Strip trailing Z/z consistently with rescheduleBooking so ISO-8601 local wall-clock parses cleanly.
            String normalizedTime = request.appointmentTime.replace("Z", "").replace("z", "");
            newBooking.setAppointmentTime(java.time.LocalDateTime.parse(normalizedTime));
            Booking saved = bookingService.createBooking(newBooking);
            return ResponseEntity.ok(saved);
        } catch (BookingRestrictedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.getMessage());
        } catch (DateTimeParseException e) {
            return ResponseEntity.badRequest().body(MALFORMED_TIME);
        } catch (DataIntegrityViolationException e) {
            return slotTaken();
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // User endpoint
    @GetMapping("/user/{userId}")
    public ResponseEntity<List<Booking>> getUserBookings(@PathVariable UUID userId, @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        return ResponseEntity.ok(bookingService.getUserBookings(userId));
    }

    // Admin endpoint. Bounded to avoid loading (and returning) the entire
    // bookings table in one response — the frontend doesn't send page/size
    // today, so this defaults to the 100 most recent bookings rather than
    // silently truncating what used to be an unbounded list.
    @GetMapping("/all")
    public ResponseEntity<List<Booking>> getAllBookings(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        Pageable pageable = PageRequest.of(page, Math.min(size, 200), Sort.by(Sort.Direction.DESC, "appointmentTime"));
        return ResponseEntity.ok(bookingService.getAllBookings(pageable));
    }

    // Admin endpoint (SecurityConfig). Whole bookings, including the customer's
    // name, email and phone. It used to be open to any signed-in member, who
    // could list every other customer's details for any day.
    @GetMapping("/date/{date}")
    public ResponseEntity<?> getBookingsByDate(@PathVariable String date) {
        java.time.LocalDate localDate;
        try {
            localDate = java.time.LocalDate.parse(date);
        } catch (java.time.format.DateTimeParseException e) {
            return ResponseEntity.badRequest().body(MALFORMED_DATE);
        }
        java.time.LocalDateTime start = localDate.atStartOfDay();
        java.time.LocalDateTime end = localDate.atTime(java.time.LocalTime.MAX);
        return ResponseEntity.ok(bookingService.getBookingsByDateRange(start, end));
    }

    // Public endpoint (SecurityConfig): guests pick a slot before signing in, if
    // they sign in at all. Only the taken times, never who holds them (E2E-003:
    // the booking screen used to make availability up).
    @GetMapping("/availability/{date}")
    public ResponseEntity<?> getTakenTimes(@PathVariable String date) {
        java.time.LocalDate localDate;
        try {
            localDate = java.time.LocalDate.parse(date);
        } catch (java.time.format.DateTimeParseException e) {
            return ResponseEntity.badRequest().body(MALFORMED_DATE);
        }
        return ResponseEntity.ok(bookingService.getTakenTimes(localDate));
    }

    // Admin endpoint
    @PutMapping("/{bookingId}/confirm")
    public ResponseEntity<?> confirmBooking(@PathVariable UUID bookingId) {
        try {
            Booking confirmed = bookingService.confirmBooking(bookingId);
            return ResponseEntity.ok(confirmed);
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    public static class AdminNotesRequest {
        public String notes;
    }

    // Admin endpoint
    @PutMapping("/{bookingId}/notes")
    public ResponseEntity<?> updateAdminNotes(@PathVariable UUID bookingId, @RequestBody AdminNotesRequest request) {
        try {
            Booking updated = bookingService.updateAdminNotes(bookingId, request == null ? null : request.notes);
            return ResponseEntity.ok(updated);
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // Admin endpoint
    @PutMapping("/{bookingId}/complete")
    public ResponseEntity<?> completeBooking(@PathVariable UUID bookingId) {
        try {
            Booking completed = bookingService.completeBooking(bookingId);
            return ResponseEntity.ok(completed);
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // Admin endpoint. There's no scheduler to detect missed appointments
    // automatically, so staff mark a no-show explicitly; this applies the
    // points penalty and booking restriction from cancellation-policy.md.
    @PutMapping("/{bookingId}/no-show")
    public ResponseEntity<?> markNoShow(@PathVariable UUID bookingId) {
        try {
            Booking updated = bookingService.markNoShow(bookingId);
            return ResponseEntity.ok(updated);
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    public static class RescheduleRequest {
        public String newAppointmentTime;
    }

    @PutMapping("/{bookingId}/reschedule")
    public ResponseEntity<?> rescheduleBooking(@PathVariable UUID bookingId, @RequestBody RescheduleRequest request, @AuthenticationPrincipal CustomUserDetails principal) {
        try {
            requireOwnsBooking(bookingId, principal);
            if (request == null || isBlank(request.newAppointmentTime)) {
                return ResponseEntity.badRequest().body(MALFORMED_TIME);
            }
            java.time.LocalDateTime newTime = java.time.LocalDateTime.parse(
                request.newAppointmentTime.replace("Z", "").replace("z", "")
            );
            Booking rescheduled = bookingService.rescheduleBooking(bookingId, newTime);
            return ResponseEntity.ok(rescheduled);
        } catch (DateTimeParseException e) {
            return ResponseEntity.badRequest().body(MALFORMED_TIME);
        } catch (DataIntegrityViolationException e) {
            return slotTaken();
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // Admin/User endpoint
    @PutMapping("/{bookingId}/cancel")
    public ResponseEntity<?> cancelBooking(@PathVariable UUID bookingId, @AuthenticationPrincipal CustomUserDetails principal) {
        try {
            requireOwnsBooking(bookingId, principal);
            Booking cancelled = bookingService.cancelBooking(bookingId);
            return ResponseEntity.ok(cancelled);
        } catch (BookingRuleException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    private void requireOwnsBooking(UUID bookingId, CustomUserDetails principal) {
        Booking booking = bookingService.getBookingById(bookingId)
                .orElseThrow(() -> new BookingRuleException("Booking not found"));
        if (booking.getUser() == null) {
            // Guest booking — there's no "self" to match against, so only an
            // admin (e.g. a call-in cancellation handled by staff) can act on it.
            if (!AuthorizationUtil.isAdmin(principal)) {
                throw new AccessDeniedException("Guest bookings can only be managed by an admin.");
            }
            return;
        }
        AuthorizationUtil.requireSelfOrAdmin(principal, booking.getUser().getId());
    }

    private static final String MALFORMED_TIME = "Appointment time is missing or malformed; expected YYYY-MM-DDTHH:mm:ss.";
    private static final String MALFORMED_DATE = "Malformed date, expected YYYY-MM-DD";

    // The unique index on active appointment times (V5) fires at commit when
    // two requests race for one slot, after BookingService's own check passed.
    private static ResponseEntity<String> slotTaken() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body("This time slot is already booked.");
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
