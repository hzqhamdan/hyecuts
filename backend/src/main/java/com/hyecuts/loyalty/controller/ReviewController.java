package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.model.Review;
import com.hyecuts.loyalty.security.AuthorizationUtil;
import com.hyecuts.loyalty.security.CustomUserDetails;
import com.hyecuts.loyalty.service.ReviewService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    public record SubmitReviewRequest(UUID bookingId, Integer rating, String comment) {}

    @PostMapping
    public ResponseEntity<Review> submitReview(
            @RequestBody SubmitReviewRequest request,
            @AuthenticationPrincipal CustomUserDetails principal) {
        return ResponseEntity.ok(reviewService.submitReview(
                principal.getId(),
                request.bookingId(),
                request.rating(),
                request.comment()));
    }

    @GetMapping("/pending")
    public ResponseEntity<List<Review>> getPendingReviews() {
        return ResponseEntity.ok(reviewService.getPendingReviews());
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<List<Review>> getUserReviews(
            @PathVariable UUID userId,
            @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        return ResponseEntity.ok(reviewService.getUserReviews(userId));
    }

    @PutMapping("/{id}/approve")
    public ResponseEntity<Review> approveReview(
            @PathVariable UUID id,
            @AuthenticationPrincipal CustomUserDetails principal) {
        return ResponseEntity.ok(reviewService.approveReview(id, principal.getId()));
    }

    @PutMapping("/{id}/reject")
    public ResponseEntity<Review> rejectReview(
            @PathVariable UUID id,
            @AuthenticationPrincipal CustomUserDetails principal) {
        return ResponseEntity.ok(reviewService.rejectReview(id, principal.getId()));
    }
}
