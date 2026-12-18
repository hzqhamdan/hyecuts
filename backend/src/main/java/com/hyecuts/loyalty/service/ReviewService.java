package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.ActivityLog;
import com.hyecuts.loyalty.model.Booking;
import com.hyecuts.loyalty.model.Review;
import com.hyecuts.loyalty.model.User;
import com.hyecuts.loyalty.repository.ActivityLogRepository;
import com.hyecuts.loyalty.repository.BookingRepository;
import com.hyecuts.loyalty.repository.ReviewRepository;
import com.hyecuts.loyalty.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@Service
public class ReviewService {

    static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final ReviewRepository reviewRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final LoyaltyService loyaltyService;
    private final GlobalSettingsService globalSettingsService;
    private final ActivityLogRepository activityLogRepository;
    private final Clock clock;

    @Autowired
    public ReviewService(ReviewRepository reviewRepository,
                         BookingRepository bookingRepository,
                         UserRepository userRepository,
                         LoyaltyService loyaltyService,
                         GlobalSettingsService globalSettingsService,
                         ActivityLogRepository activityLogRepository,
                         Clock clock) {
        this.reviewRepository = reviewRepository;
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.loyaltyService = loyaltyService;
        this.globalSettingsService = globalSettingsService;
        this.activityLogRepository = activityLogRepository;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Transactional
    public Review submitReview(UUID userId, UUID bookingId, Integer rating, String comment) {
        if (rating == null || rating < 1 || rating > 5) {
            throw new InvalidRequestException("Rating must be between 1 and 5.");
        }
        if (comment == null || comment.isBlank()) {
            throw new InvalidRequestException("Review comment is required.");
        }
        if (comment.trim().length() > 2000) {
            throw new InvalidRequestException("Review comment must be at most 2000 characters.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Booking booking = null;
        if (bookingId != null) {
            booking = bookingRepository.findById(bookingId)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found"));
            if (booking.getUser() == null || !booking.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("You can only review your own bookings.");
            }
            if (booking.getStatus() != Booking.BookingStatus.COMPLETED) {
                throw new InvalidRequestException("Only completed bookings can be reviewed.");
            }
            if (reviewRepository.existsByBooking_Id(bookingId)) {
                throw new InvalidRequestException("This booking has already been reviewed.");
            }
        }

        Review review = new Review();
        review.setUser(user);
        review.setBooking(booking);
        review.setRating(rating);
        review.setComment(comment.trim());
        review.setStatus(Review.ReviewStatus.PENDING);
        review.setCreatedAt(LocalDateTime.now(clock.withZone(BUSINESS_ZONE)));
        return reviewRepository.save(review);
    }

    public List<Review> getPendingReviews() {
        return reviewRepository.findByStatusOrderByCreatedAtDesc(Review.ReviewStatus.PENDING);
    }

    public List<Review> getUserReviews(UUID userId) {
        return reviewRepository.findByUser_IdOrderByCreatedAtDesc(userId);
    }

    @Transactional
    public Review approveReview(UUID reviewId, UUID adminId) {
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Review not found"));
        if (review.getStatus() != Review.ReviewStatus.PENDING) {
            throw new InvalidRequestException("Review has already been moderated.");
        }
        review.setStatus(Review.ReviewStatus.APPROVED);
        review.setReviewedAt(LocalDateTime.now(clock.withZone(BUSINESS_ZONE)));
        review.setReviewedById(adminId);

        int bonus = globalSettingsService.getReviewBonusPoints();
        if (bonus > 0) {
            User member = review.getUser();
            int credited = loyaltyService.calculateCreditedPoints(member, bonus);
            int recorded = (credited == 0 && bonus > 0) ? bonus : credited;
            loyaltyService.addPointsToUser(member, bonus);

            ActivityLog log = new ActivityLog();
            log.setUser(member);
            log.setActionType(ActivityLog.TransactionType.REVIEW_BONUS);
            log.setPointsEarned(recorded);
            log.setDescription("Approved post-service review bonus");
            activityLogRepository.save(log);
        }

        return reviewRepository.save(review);
    }

    @Transactional
    public Review rejectReview(UUID reviewId, UUID adminId) {
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Review not found"));
        if (review.getStatus() != Review.ReviewStatus.PENDING) {
            throw new InvalidRequestException("Review has already been moderated.");
        }
        review.setStatus(Review.ReviewStatus.REJECTED);
        review.setReviewedAt(LocalDateTime.now(clock.withZone(BUSINESS_ZONE)));
        review.setReviewedById(adminId);
        return reviewRepository.save(review);
    }
}
