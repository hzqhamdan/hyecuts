package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.ActivityLog;
import com.hyecuts.loyalty.model.Reward;
import com.hyecuts.loyalty.model.Tier;
import com.hyecuts.loyalty.model.User;
import com.hyecuts.loyalty.model.Voucher;
import com.hyecuts.loyalty.repository.ActivityLogRepository;
import com.hyecuts.loyalty.repository.RewardRepository;
import com.hyecuts.loyalty.repository.UserRepository;
import com.hyecuts.loyalty.repository.VoucherRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class BenefitsService {

    static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final UserRepository userRepository;
    private final GlobalSettingsService globalSettingsService;
    private final VoucherRepository voucherRepository;
    private final RewardRepository rewardRepository;
    private final ActivityLogRepository activityLogRepository;
    private final Clock clock;

    @Autowired
    public BenefitsService(UserRepository userRepository,
                           GlobalSettingsService globalSettingsService,
                           VoucherRepository voucherRepository,
                           RewardRepository rewardRepository,
                           ActivityLogRepository activityLogRepository,
                           Clock clock) {
        this.userRepository = userRepository;
        this.globalSettingsService = globalSettingsService;
        this.voucherRepository = voucherRepository;
        this.rewardRepository = rewardRepository;
        this.activityLogRepository = activityLogRepository;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public BenefitsService(UserRepository userRepository,
                           GlobalSettingsService globalSettingsService,
                           VoucherRepository voucherRepository,
                           RewardRepository rewardRepository) {
        this(userRepository, globalSettingsService, voucherRepository, rewardRepository, null, Clock.systemUTC());
    }

    private LocalDate todayKl() {
        return LocalDate.now(clock.withZone(BUSINESS_ZONE));
    }

    public boolean canRedeemBeardTrim(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.getTier() != Tier.ARTISAN && user.getTier() != Tier.CONNOISSEUR
                && user.getTier() != Tier.PATRON) {
            return false;
        }

        if (user.getLastBeardTrimRedeemed() == null) {
            return true;
        }

        LocalDate lastRedeemed = user.getLastBeardTrimRedeemed();
        LocalDate now = todayKl();
        return lastRedeemed.getMonth() != now.getMonth() || lastRedeemed.getYear() != now.getYear();
    }

    @Transactional
    public void redeemBeardTrim(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (!canRedeemBeardTrim(userId)) {
            throw new InvalidRequestException("Beard trim benefit is not available or already redeemed this month.");
        }

        user.setLastBeardTrimRedeemed(todayKl());
        userRepository.save(user);

        if (activityLogRepository != null) {
            ActivityLog log = new ActivityLog();
            log.setUser(user);
            log.setActionType(ActivityLog.TransactionType.REWARD_REDEMPTION);
            log.setPointsEarned(0);
            log.setDescription("Claimed monthly complimentary beard trim benefit");
            activityLogRepository.save(log);
        }
    }

    public boolean canRedeemBirthdayBonus(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.getTier() != Tier.CONNOISSEUR && user.getTier() != Tier.PATRON) {
            return false;
        }

        if (user.getBirthMonth() == null) {
            return false;
        }

        LocalDate today = todayKl();
        if (user.getBirthMonth() != today.getMonthValue()) {
            return false;
        }

        if (user.getBirthdayBonusYear() != null && user.getBirthdayBonusYear() == today.getYear()) {
            return false;
        }

        return true;
    }

    @Transactional
    public int awardBirthdayBonus(UUID userId) {
        if (!canRedeemBirthdayBonus(userId)) {
            throw new InvalidRequestException("Birthday bonus not available");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        int bonusPoints = globalSettingsService.getBirthdayBonusPoints();
        user.setCurrentPoints(user.getCurrentPoints() + bonusPoints);
        user.setLifetimePoints(user.getLifetimePoints() + bonusPoints);
        user.setBirthdayBonusYear(todayKl().getYear());

        // Promote-only, like LoyaltyService#addPointsToUser (LOY-014): this
        // used to assign the tier straight from lifetimePoints, which demoted
        // a member an admin had placed above what their points justify.
        Tier naturalTier = Tier.forLifetimePoints(user.getLifetimePoints());
        if (user.getTier() == null || naturalTier.ordinal() > user.getTier().ordinal()) {
            user.setTier(naturalTier);
        }

        userRepository.save(user);

        if (activityLogRepository != null) {
            ActivityLog log = new ActivityLog();
            log.setUser(user);
            log.setActionType(ActivityLog.TransactionType.BIRTHDAY_BONUS);
            log.setPointsEarned(bonusPoints);
            log.setDescription("Birthday month bonus points");
            activityLogRepository.save(log);
        }

        return bonusPoints;
    }

    public boolean canRedeemQuarterlyService(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.getTier() != Tier.PATRON) {
            return false;
        }

        Reward quarterlyReward = rewardRepository.findFirstByTitle("Quarterly Complimentary Service")
                .orElse(null);
        if (quarterlyReward == null) {
            return false;
        }

        List<Voucher> activeVouchers = voucherRepository.findByUser_Id(userId).stream()
                .filter(v -> v.getReward().getId().equals(quarterlyReward.getId()))
                .filter(v -> v.getStatus() == Voucher.VoucherStatus.ACTIVE)
                .toList();

        return !activeVouchers.isEmpty();
    }

    public boolean hasPriorityBooking(Tier tier) {
        return tier == Tier.CONNOISSEUR || tier == Tier.PATRON;
    }

    public Map<String, Object> getBenefitsSummary(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Tier tier = user.getTier() != null ? user.getTier() : Tier.MEMBER;
        int insiderBonusPercent = (tier == Tier.INSIDER || tier == Tier.ARTISAN
                || tier == Tier.CONNOISSEUR || tier == Tier.PATRON)
                ? globalSettingsService.getInsiderBonusPercent() : 0;

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("tier", tier.name());
        summary.put("insiderBonusPercent", insiderBonusPercent);
        summary.put("canRedeemBeardTrim", canRedeemBeardTrim(userId));
        summary.put("lastBeardTrimRedeemed", user.getLastBeardTrimRedeemed());
        summary.put("canRedeemBirthdayBonus", canRedeemBirthdayBonus(userId));
        summary.put("birthdayBonusPoints", globalSettingsService.getBirthdayBonusPoints());
        summary.put("birthMonth", user.getBirthMonth());
        summary.put("canRedeemQuarterlyService", canRedeemQuarterlyService(userId));
        summary.put("hasPriorityBooking", hasPriorityBooking(tier));
        return summary;
    }
}
