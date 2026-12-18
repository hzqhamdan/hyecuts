package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.model.Reward;
import com.hyecuts.loyalty.model.Voucher;
import com.hyecuts.loyalty.security.AuthorizationUtil;
import com.hyecuts.loyalty.security.CustomUserDetails;
import com.hyecuts.loyalty.service.RewardService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/rewards")
public class RewardController {

    private final RewardService rewardService;

    public RewardController(RewardService rewardService) {
        this.rewardService = rewardService;
    }

    @GetMapping
    public ResponseEntity<List<Reward>> getAllRewards() {
        return ResponseEntity.ok(rewardService.getAllRewards());
    }

    @PostMapping
    public ResponseEntity<Reward> createReward(@RequestBody Reward reward) {
        return ResponseEntity.ok(rewardService.createReward(reward));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Reward> updateReward(@PathVariable UUID id, @RequestBody Reward updates) {
        return ResponseEntity.ok(rewardService.updateReward(id, updates));
    }

    @PutMapping("/{id}/deactivate")
    public ResponseEntity<Reward> deactivateReward(@PathVariable UUID id) {
        return ResponseEntity.ok(rewardService.deactivateReward(id));
    }

    @PostMapping("/redeem/{userId}/{rewardId}")
    public ResponseEntity<String> redeemReward(@PathVariable UUID userId, @PathVariable UUID rewardId, @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        // No catch-all here: it used to return every exception's message as a
        // 400, leaking internals. Rule failures (InvalidRequestException) come
        // back as 400 with their message, a missing reward or user as 404, a
        // lost @Version race as 409, and anything else as a generic 500.
        rewardService.redeemReward(userId, rewardId);
        return ResponseEntity.ok("Reward redeemed successfully");
    }

    @GetMapping("/vouchers/{userId}")
    public ResponseEntity<List<Voucher>> getUserVouchers(@PathVariable UUID userId, @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        return ResponseEntity.ok(rewardService.getUserVouchers(userId));
    }

    @GetMapping("/vouchers/{userId}/{voucherId}/qr")
    public ResponseEntity<?> getVoucherQr(
            @PathVariable UUID userId,
            @PathVariable String voucherId,
            @AuthenticationPrincipal CustomUserDetails principal) {
        AuthorizationUtil.requireSelfOrAdmin(principal, userId);
        return ResponseEntity.ok(rewardService.generateVoucherQr(userId, voucherId));
    }
}
