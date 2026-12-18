package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.model.*;
import com.hyecuts.loyalty.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReviewServiceTest {

    @Mock private ReviewRepository reviewRepository;
    @Mock private BookingRepository bookingRepository;
    @Mock private UserRepository userRepository;
    @Mock private LoyaltyService loyaltyService;
    @Mock private GlobalSettingsService globalSettingsService;
    @Mock private ActivityLogRepository activityLogRepository;

    private ReviewService reviewService;
    private UUID userId;
    private User user;

    @BeforeEach
    void setUp() {
        reviewService = new ReviewService(
                reviewRepository, bookingRepository, userRepository,
                loyaltyService, globalSettingsService, activityLogRepository,
                Clock.fixed(Instant.parse("2026-10-26T04:00:00Z"), ZoneOffset.UTC));
        userId = UUID.randomUUID();
        user = new User();
        user.setId(userId);
        user.setEmail("member@example.com");
    }

    @Test
    void submitReview_savesPendingForCompletedOwnedBooking() {
        UUID bookingId = UUID.randomUUID();
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setUser(user);
        booking.setStatus(Booking.BookingStatus.COMPLETED);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));
        when(reviewRepository.existsByBooking_Id(bookingId)).thenReturn(false);
        when(reviewRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Review saved = reviewService.submitReview(userId, bookingId, 5, "  Great cut!  ");
        assertEquals(Review.ReviewStatus.PENDING, saved.getStatus());
        assertEquals("Great cut!", saved.getComment());
        assertEquals(5, saved.getRating());
    }

    @Test
    void submitReview_rejectsInvalidRatingUnownedAndPendingBooking() {
        assertThrows(InvalidRequestException.class, () -> reviewService.submitReview(userId, null, 6, "Too high"));
        assertThrows(InvalidRequestException.class, () -> reviewService.submitReview(userId, null, 4, "   "));

        UUID bookingId = UUID.randomUUID();
        Booking other = new Booking();
        User stranger = new User();
        stranger.setId(UUID.randomUUID());
        other.setUser(stranger);
        other.setStatus(Booking.BookingStatus.COMPLETED);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(other));
        assertThrows(AccessDeniedException.class, () -> reviewService.submitReview(userId, bookingId, 5, "Nice"));

        other.setUser(user);
        other.setStatus(Booking.BookingStatus.PENDING);
        assertThrows(InvalidRequestException.class, () -> reviewService.submitReview(userId, bookingId, 5, "Nice"));
    }

    @Test
    void approveReview_awardsBonusPointsAndLogsActivity() {
        UUID reviewId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        Review review = new Review();
        review.setId(reviewId);
        review.setUser(user);
        review.setStatus(Review.ReviewStatus.PENDING);

        when(reviewRepository.findById(reviewId)).thenReturn(Optional.of(review));
        when(globalSettingsService.getReviewBonusPoints()).thenReturn(25);
        when(loyaltyService.calculateCreditedPoints(user, 25)).thenReturn(25);
        when(reviewRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Review approved = reviewService.approveReview(reviewId, adminId);
        assertEquals(Review.ReviewStatus.APPROVED, approved.getStatus());
        assertEquals(adminId, approved.getReviewedById());
        verify(loyaltyService).addPointsToUser(user, 25);
        verify(activityLogRepository).save(argThat(log ->
                log.getActionType() == ActivityLog.TransactionType.REVIEW_BONUS && log.getPointsEarned() == 25));
    }

    @Test
    void rejectReview_marksRejectedWithoutAwardingPoints() {
        UUID reviewId = UUID.randomUUID();
        Review review = new Review();
        review.setId(reviewId);
        review.setUser(user);
        review.setStatus(Review.ReviewStatus.PENDING);

        when(reviewRepository.findById(reviewId)).thenReturn(Optional.of(review));
        when(reviewRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Review rejected = reviewService.rejectReview(reviewId, UUID.randomUUID());
        assertEquals(Review.ReviewStatus.REJECTED, rejected.getStatus());
        verifyNoInteractions(loyaltyService, activityLogRepository);
    }
}
