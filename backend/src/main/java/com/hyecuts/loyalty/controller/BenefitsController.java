package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.security.AuthorizationUtil;
import com.hyecuts.loyalty.security.CustomUserDetails;
import com.hyecuts.loyalty.service.BenefitsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/benefits")
public class BenefitsController {

    private final BenefitsService benefitsService;

    public BenefitsController(BenefitsService benefitsService) {
        this.benefitsService = benefitsService;
    }

    @GetMapping("/{userId}")
    public ResponseEntity<Map<String, Object>> getBenefits(
            @PathVariable UUID userId,
            @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        return ResponseEntity.ok(benefitsService.getBenefitsSummary(userId));
    }

    @PostMapping("/{userId}/beard-trim")
    public ResponseEntity<Map<String, Object>> redeemBeardTrim(
            @PathVariable UUID userId,
            @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        benefitsService.redeemBeardTrim(userId);
        return ResponseEntity.ok(Map.of(
                "status", "REDEEMED",
                "message", "Monthly complimentary beard trim claimed."
        ));
    }

    @PostMapping("/{userId}/birthday-bonus")
    public ResponseEntity<Map<String, Object>> claimBirthdayBonus(
            @PathVariable UUID userId,
            @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        int pointsAwarded = benefitsService.awardBirthdayBonus(userId);
        return ResponseEntity.ok(Map.of(
                "status", "AWARDED",
                "pointsAwarded", pointsAwarded
        ));
    }
}
