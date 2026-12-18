package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.*;
import com.hyecuts.loyalty.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@Service
public class RewardService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final RewardRepository rewardRepository;
    private final VoucherRepository voucherRepository;
    private final LoyaltyService loyaltyService;
    private final ActivityLogRepository activityLogRepository;
    private final UserRepository userRepository;
    private final VoucherQrService voucherQrService;
    private final Clock clock;

    @Autowired
    public RewardService(RewardRepository rewardRepository,
                         VoucherRepository voucherRepository,
                         LoyaltyService loyaltyService,
                         ActivityLogRepository activityLogRepository,
                         UserRepository userRepository,
                         VoucherQrService voucherQrService,
                         Clock clock) {
        this.rewardRepository = rewardRepository;
        this.voucherRepository = voucherRepository;
        this.loyaltyService = loyaltyService;
        this.activityLogRepository = activityLogRepository;
        this.userRepository = userRepository;
        this.voucherQrService = voucherQrService;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public RewardService(RewardRepository rewardRepository,
                         VoucherRepository voucherRepository,
                         LoyaltyService loyaltyService,
                         ActivityLogRepository activityLogRepository,
                         UserRepository userRepository) {
        this(rewardRepository, voucherRepository, loyaltyService, activityLogRepository,
                userRepository, null, Clock.systemUTC());
    }

    public List<Reward> getAllRewards() {
        return rewardRepository.findAll();
    }

    // RW-030: this used to save the request body as-is. A negative cost, a
    // missing title or a nonsense tier went straight in, and a body carrying
    // an existing reward's id overwrote that reward instead of creating one.
    public Reward createReward(Reward reward) {
        if (reward.getTitle() == null || reward.getTitle().isBlank()) {
            throw new InvalidRequestException("Reward title is required.");
        }
        if (reward.getPointsCost() == null || reward.getPointsCost() < 0) {
            throw new InvalidRequestException("Points cost must be zero or more.");
        }
        if (reward.getStockCount() != null && reward.getStockCount() < 0) {
            throw new InvalidRequestException("Stock count must be zero or more, or left empty for unlimited.");
        }
        if (reward.getMinTier() != null && !reward.getMinTier().isBlank()) {
            try {
                reward.setMinTier(Tier.valueOf(reward.getMinTier().trim().toUpperCase()).name());
            } catch (IllegalArgumentException e) {
                throw new InvalidRequestException("Unknown tier: " + reward.getMinTier());
            }
        }
        reward.setId(null);
        reward.setTitle(reward.getTitle().trim());
        reward.setSystemOnly(false);
        if (reward.getIsActive() == null) {
            reward.setIsActive(true);
        }
        return rewardRepository.save(reward);
    }

    @Transactional
    public Reward updateReward(UUID id, Reward updates) {
        Reward existing = rewardRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Reward not found"));
        if (updates.getTitle() != null) {
            if (updates.getTitle().isBlank()) {
                throw new InvalidRequestException("Reward title is required.");
            }
            existing.setTitle(updates.getTitle().trim());
        }
        if (updates.getDescription() != null) {
            existing.setDescription(updates.getDescription());
        }
        if (updates.getPointsCost() != null) {
            if (updates.getPointsCost() < 0) {
                throw new InvalidRequestException("Points cost must be zero or more.");
            }
            existing.setPointsCost(updates.getPointsCost());
        }
        if (updates.getStockCount() != null && updates.getStockCount() < 0) {
            throw new InvalidRequestException("Stock count must be zero or more, or left empty for unlimited.");
        }
        existing.setStockCount(updates.getStockCount());
        if (updates.getMinTier() != null) {
            if (updates.getMinTier().isBlank()) {
                existing.setMinTier(null);
            } else {
                try {
                    existing.setMinTier(Tier.valueOf(updates.getMinTier().trim().toUpperCase()).name());
                } catch (IllegalArgumentException e) {
                    throw new InvalidRequestException("Unknown tier: " + updates.getMinTier());
                }
            }
        }
        if (updates.getIsActive() != null) {
            existing.setIsActive(updates.getIsActive());
        }
        return rewardRepository.save(existing);
    }

    @Transactional
    public Reward deactivateReward(UUID id) {
        Reward existing = rewardRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Reward not found"));
        existing.setIsActive(false);
        return rewardRepository.save(existing);
    }

    @Transactional
    public String redeemReward(UUID userId, UUID rewardId) {
        Reward reward = rewardRepository.findById(rewardId)
                .orElseThrow(() -> new ResourceNotFoundException("Reward not found"));

        if (!Boolean.TRUE.equals(reward.getIsActive())) {
            throw new InvalidRequestException("This reward is no longer available.");
        }

        if (Boolean.TRUE.equals(reward.getSystemOnly())) {
            throw new InvalidRequestException("This reward is issued automatically and cannot be redeemed directly.");
        }

        User user = loyaltyService.getUser(userId);

        if (reward.getMinTier() != null && !reward.getMinTier().isBlank()) {
            Tier requiredTier;
            try {
                requiredTier = Tier.valueOf(reward.getMinTier().toUpperCase());
            } catch (IllegalArgumentException e) {
                // Unrecognised tier name on the reward — fail closed rather than
                // silently letting everyone redeem it.
                requiredTier = Tier.PATRON;
            }
            if (user.getTier() == null || user.getTier().ordinal() < requiredTier.ordinal()) {
                throw new InvalidRequestException("Your tier does not qualify for this reward.");
            }
        }

        // Claim stock atomically, before touching points: if two requests race for
        // the last unit, the DB-level conditional UPDATE lets only one succeed.
        if (reward.getStockCount() != null) {
            int updated = rewardRepository.decrementStockIfAvailable(rewardId);
            if (updated == 0) {
                throw new InvalidRequestException("Out of stock");
            }
        }

        // Deduct points. If this fails, the @Transactional rollback also undoes
        // the stock decrement above.
        boolean isRedeemed = loyaltyService.redeemPoints(userId, reward.getPointsCost());
        if (!isRedeemed) {
            throw new InvalidRequestException("Insufficient points");
        }

        // Create Voucher
        Voucher voucher = new Voucher();
        voucher.setId(generateUniqueVoucherId("V-"));
        voucher.setUser(user);
        voucher.setReward(reward);
        voucher.setStatus(Voucher.VoucherStatus.ACTIVE);
        voucherRepository.save(voucher);

        // Log Activity
        ActivityLog log = new ActivityLog();
        log.setUser(user);
        log.setActionType(ActivityLog.TransactionType.REWARD_REDEMPTION);
        log.setDescription("Redeemed: " + reward.getTitle());
        log.setPointsEarned(-reward.getPointsCost());
        activityLogRepository.save(log);

        return "SUCCESS";
    }

    public List<Voucher> getUserVouchers(UUID userId) {
        return voucherRepository.findByUser_Id(userId);
    }

    // Was an unbounded findAll() with lazy user/reward triggering an N+1 on
    // serialization.
    public List<Voucher> getAllVouchers(Pageable pageable) {
        return voucherRepository.findAllByOrderByIssuedAtDesc(pageable).getContent();
    }

    @Transactional
    public Voucher fulfillVoucher(String voucherId) {
        // Rule failures are InvalidRequestException (400 with the message) and a
        // missing voucher is a 404. These were plain RuntimeExceptions, which the
        // admin endpoint let through to the generic 500 handler, so staff saw
        // "unexpected error" instead of "already redeemed".
        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new ResourceNotFoundException("Voucher not found"));

        int updated = voucherRepository.fulfillIfActive(voucherId, LocalDateTime.now(clock.withZone(BUSINESS_ZONE)));
        if (updated == 0) {
            if (voucher.getStatus() == Voucher.VoucherStatus.REDEEMED) {
                throw new InvalidRequestException("Voucher has already been redeemed.");
            }
            throw new InvalidRequestException("Voucher is expired or no longer active.");
        }

        return voucherRepository.findById(voucherId)
                .orElseThrow(() -> new ResourceNotFoundException("Voucher not found"));
    }

    public VoucherQrService.QrPayload generateVoucherQr(UUID userId, String voucherId) {
        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new ResourceNotFoundException("Voucher not found"));
        if (!voucher.getUser().getId().equals(userId)) {
            throw new org.springframework.security.access.AccessDeniedException("Access denied");
        }
        if (voucher.getStatus() != Voucher.VoucherStatus.ACTIVE) {
            throw new InvalidRequestException("QR code can only be generated for an active voucher.");
        }
        if (voucherQrService == null) {
            throw new IllegalStateException("VoucherQrService is not configured.");
        }
        return voucherQrService.generateToken(voucher.getId());
    }

    @Transactional
    public Voucher validateAndFulfillCode(String rawCode) {
        String voucherId = voucherQrService != null
                ? voucherQrService.resolveAndVerifyCode(rawCode)
                : (rawCode == null ? "" : rawCode.trim().toUpperCase());
        return fulfillVoucher(voucherId);
    }

    // RW-015: the id column is capped at 12 chars ("V-"/"Q-" + 10 hex chars),
    // so collisions, while unlikely, aren't impossible — check-before-insert
    // rather than let a duplicate PK blow up mid-transaction.
    private String generateUniqueVoucherId(String prefix) {
        for (int attempt = 0; attempt < 5; attempt++) {
            String hex = UUID.randomUUID().toString().replace("-", "");
            String candidate = prefix + hex.substring(0, 10).toUpperCase();
            if (!voucherRepository.existsById(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not generate a unique voucher ID.");
    }
}
