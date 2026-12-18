package com.hyecuts.loyalty.repository;

import com.hyecuts.loyalty.model.Review;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ReviewRepository extends JpaRepository<Review, UUID> {
    @EntityGraph(attributePaths = {"user", "booking", "booking.service"})
    List<Review> findByStatusOrderByCreatedAtDesc(Review.ReviewStatus status);

    @EntityGraph(attributePaths = {"user", "booking", "booking.service"})
    List<Review> findByUser_IdOrderByCreatedAtDesc(UUID userId);

    boolean existsByBooking_Id(UUID bookingId);
}
