package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.model.Booking;
import com.hyecuts.loyalty.model.Voucher;
import com.hyecuts.loyalty.repository.BookingRepository;
import com.hyecuts.loyalty.repository.DailyBookingTotals;
import com.hyecuts.loyalty.repository.ServiceBookingCount;
import com.hyecuts.loyalty.repository.TierCount;
import com.hyecuts.loyalty.repository.UserRepository;
import com.hyecuts.loyalty.repository.VoucherRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    // Appointment times are stored as Kuala Lumpur wall-clock (BK-016), so
    // "today" must be the KL date — the injected clock is UTC, which would put
    // the chart a day behind between midnight and 08:00 local.
    static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");
    static final int DAYS = 30;

    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final VoucherRepository voucherRepository;
    private final Clock clock;

    @Autowired
    public AnalyticsController(BookingRepository bookingRepository,
                               UserRepository userRepository,
                               VoucherRepository voucherRepository,
                               Clock clock) {
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.voucherRepository = voucherRepository;
        this.clock = clock;
    }

    public AnalyticsController(BookingRepository bookingRepository, UserRepository userRepository, Clock clock) {
        this(bookingRepository, userRepository, null, clock);
    }

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getSummary() {
        // Every figure is aggregated in the database (ADM-010); nothing here
        // loads whole tables.
        Map<String, Object> summary = new HashMap<>();

        // 1. Daily revenue & completed appointments, last 30 days including today.
        // Exactly DAYS buckets over a half-open range (ADM-007).
        LocalDate today = LocalDate.ofInstant(clock.instant(), BUSINESS_ZONE);
        LocalDate firstDay = today.minusDays(DAYS - 1);
        Map<LocalDate, DailyBookingTotals> totalsByDay = bookingRepository
                .dailyCompletedTotals(firstDay.atStartOfDay(), today.plusDays(1).atStartOfDay())
                .stream()
                .collect(Collectors.toMap(DailyBookingTotals::day, Function.identity()));

        List<Map<String, Object>> dailyData = new ArrayList<>();
        for (int i = 0; i < DAYS; i++) {
            LocalDate date = firstDay.plusDays(i);
            DailyBookingTotals totals = totalsByDay.get(date);
            Map<String, Object> dayEntry = new HashMap<>();
            dayEntry.put("date", date.toString());
            dayEntry.put("revenue", totals == null ? BigDecimal.ZERO : totals.revenue());
            dayEntry.put("appointments", totals == null ? 0L : totals.appointments());
            dailyData.add(dayEntry);
        }
        summary.put("dailyData", dailyData);

        // 2. Tier Distribution
        Map<String, Long> tierDistribution = userRepository.countByTier().stream()
                .collect(Collectors.toMap(t -> t.tier().name(), TierCount::users));
        summary.put("tierDistribution", tierDistribution);

        // 3. Service Popularity (all bookings, all time)
        Map<String, Long> servicePopularity = bookingRepository.countByServiceName().stream()
                .collect(Collectors.toMap(ServiceBookingCount::serviceName, ServiceBookingCount::bookings));
        summary.put("servicePopularity", servicePopularity);

        // 4. Operational & Economy KPIs (computed from DB counts, never hardcoded)
        long totalRedemptions = voucherRepository != null ? voucherRepository.count() : 0L;
        long fulfilledRedemptions = voucherRepository != null
                ? voucherRepository.countByStatus(Voucher.VoucherStatus.REDEEMED) : 0L;
        long completedBookings = bookingRepository.countByStatus(Booking.BookingStatus.COMPLETED);
        long cancelledBookings = bookingRepository.countByStatus(Booking.BookingStatus.CANCELLED);
        long noShowBookings = bookingRepository.countByStatus(Booking.BookingStatus.NO_SHOW);
        long totalMembers = tierDistribution.values().stream().mapToLong(Long::longValue).sum();

        BigDecimal economyVelocity = totalMembers > 0
                ? BigDecimal.valueOf(completedBookings + totalRedemptions)
                    .divide(BigDecimal.valueOf(totalMembers), 1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);

        summary.put("totalRedemptions", totalRedemptions);
        summary.put("fulfilledRedemptions", fulfilledRedemptions);
        summary.put("completedBookings", completedBookings);
        summary.put("cancelledBookings", cancelledBookings);
        summary.put("noShowBookings", noShowBookings);
        summary.put("totalMembers", totalMembers);
        summary.put("economyVelocity", economyVelocity.toPlainString() + "x");

        return ResponseEntity.ok(summary);
    }
}
