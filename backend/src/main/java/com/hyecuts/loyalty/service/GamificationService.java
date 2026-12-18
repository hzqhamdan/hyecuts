package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.model.ActivityLog;
import com.hyecuts.loyalty.model.Badge;
import com.hyecuts.loyalty.model.Booking;
import com.hyecuts.loyalty.model.Tier;
import com.hyecuts.loyalty.model.User;
import com.hyecuts.loyalty.model.UserBadge;
import com.hyecuts.loyalty.model.Mission;
import com.hyecuts.loyalty.model.UserMissionProgress;
import com.hyecuts.loyalty.repository.ActivityLogRepository;
import com.hyecuts.loyalty.repository.BadgeRepository;
import com.hyecuts.loyalty.repository.BookingRepository;
import com.hyecuts.loyalty.repository.UserBadgeRepository;
import com.hyecuts.loyalty.repository.MissionRepository;
import com.hyecuts.loyalty.repository.UserMissionProgressRepository;
import com.hyecuts.loyalty.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class GamificationService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final MissionRepository missionRepository;
    private final UserMissionProgressRepository userMissionProgressRepository;
    private final ActivityLogRepository activityLogRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final LoyaltyService loyaltyService;
    private final Clock clock;

    @Autowired
    public GamificationService(BadgeRepository badgeRepository,
                               UserBadgeRepository userBadgeRepository,
                               MissionRepository missionRepository,
                               UserMissionProgressRepository userMissionProgressRepository,
                               ActivityLogRepository activityLogRepository,
                               BookingRepository bookingRepository,
                               UserRepository userRepository,
                               LoyaltyService loyaltyService,
                               Clock clock) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.missionRepository = missionRepository;
        this.userMissionProgressRepository = userMissionProgressRepository;
        this.activityLogRepository = activityLogRepository;
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.loyaltyService = loyaltyService;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public GamificationService(BadgeRepository badgeRepository,
                               UserBadgeRepository userBadgeRepository,
                               MissionRepository missionRepository,
                               UserMissionProgressRepository userMissionProgressRepository,
                               ActivityLogRepository activityLogRepository) {
        this(badgeRepository, userBadgeRepository, missionRepository, userMissionProgressRepository,
                activityLogRepository, null, null, null, Clock.systemUTC());
    }

    public List<Badge> getAllBadges() {
        return badgeRepository.findAll();
    }
    
    public List<UserBadge> getUserBadges(UUID userId) {
        return userBadgeRepository.findByUser_Id(userId);
    }
    
    public List<Mission> getMissionsByType(String type) {
        return missionRepository.findByType(type);
    }

    public List<UserMissionProgress> getUserMissions(UUID userId) {
        return userMissionProgressRepository.findByUser_Id(userId);
    }

    public List<ActivityLog> getUserActivity(UUID userId) {
        return activityLogRepository.findByUser_IdOrderByTimestampDesc(userId);
    }

    // Was an unbounded findAll() over the entire activity-log table.
    public List<ActivityLog> getAllActivityLogs(Pageable pageable) {
        return activityLogRepository.findAll(pageable).getContent();
    }

    // The mission types the app understands; the lounge lists DAILY and WEEKLY.
    private static final Set<String> MISSION_TYPES = Set.of("DAILY", "WEEKLY", "QUEST");

    // GAM-001: badges and missions used to be saved as-is — a nameless or
    // duplicate badge, a mission with a typo'd type (never shown anywhere),
    // negative reward points or a zero required count all went straight in.
    public Badge createBadge(Badge badge) {
        if (badge.getName() == null || badge.getName().isBlank()) {
            throw new InvalidRequestException("Badge name is required.");
        }
        String name = badge.getName().trim();
        if (badgeRepository.existsByNameIgnoreCase(name)) {
            throw new InvalidRequestException("A badge named \"" + name + "\" already exists.");
        }
        badge.setName(name);
        return badgeRepository.save(badge);
    }

    public Mission createMission(Mission mission) {
        if (mission.getTitle() == null || mission.getTitle().isBlank()) {
            throw new InvalidRequestException("Mission title is required.");
        }
        String type = mission.getType() == null ? "" : mission.getType().trim().toUpperCase(Locale.ROOT);
        if (!MISSION_TYPES.contains(type)) {
            throw new InvalidRequestException("Mission type must be one of DAILY, WEEKLY or QUEST.");
        }
        if (mission.getRewardPoints() == null || mission.getRewardPoints() < 0) {
            throw new InvalidRequestException("Reward points must be zero or more.");
        }
        if (mission.getRequiredCount() == null || mission.getRequiredCount() < 1) {
            throw new InvalidRequestException("Required count must be at least 1.");
        }
        mission.setTitle(mission.getTitle().trim());
        mission.setType(type);
        return missionRepository.save(mission);
    }

    /**
     * Advances streaks, milestone badges, and active BOOKING missions whenever
     * a member completes an appointment.
     */
    @Transactional
    public void recordCompletedBooking(User user, Booking booking) {
        if (user == null || user.getId() == null) {
            return;
        }
        LocalDateTime now = LocalDateTime.now(clock.withZone(BUSINESS_ZONE));

        // 1. Update consecutive-week visit streak
        LocalDateTime lastVisit = user.getLastCompletedBookingAt();
        int currentStreak = user.getStreakWeeks() == null ? 0 : user.getStreakWeeks();
        if (lastVisit == null) {
            user.setStreakWeeks(1);
        } else {
            long daysBetween = ChronoUnit.DAYS.between(lastVisit.toLocalDate(), now.toLocalDate());
            if (daysBetween >= 7 && daysBetween <= 14) {
                user.setStreakWeeks(currentStreak + 1);
            } else if (daysBetween > 14) {
                user.setStreakWeeks(1);
            } else if (currentStreak == 0) {
                user.setStreakWeeks(1);
            }
        }
        user.setLastCompletedBookingAt(now);
        if (userRepository != null) {
            userRepository.save(user);
        }

        // 2. Evaluate milestone badges
        long completedCount = bookingRepository != null
                ? bookingRepository.countByUserIdAndStatus(user.getId(), Booking.BookingStatus.COMPLETED)
                : 1;
        Set<Long> ownedBadgeIds = userBadgeRepository.findByUser_Id(user.getId()).stream()
                .map(ub -> ub.getBadge().getId())
                .collect(Collectors.toSet());

        for (Badge badge : badgeRepository.findAll()) {
            if (ownedBadgeIds.contains(badge.getId())) {
                continue;
            }
            String nameLower = badge.getName() == null ? "" : badge.getName().toLowerCase(Locale.ROOT);
            boolean qualifies =
                    (completedCount >= 1 && (nameLower.contains("first") || nameLower.contains("blood")))
                    || (completedCount >= 5 && nameLower.contains("regular"))
                    || (completedCount >= 10 && nameLower.contains("devoted"))
                    || (completedCount >= 25 && (nameLower.contains("loyal") || nameLower.contains("icon")))
                    || (user.getTier() == Tier.PATRON && nameLower.contains("patron"))
                    || (user.getStreakWeeks() != null && user.getStreakWeeks() >= 4 && nameLower.contains("streak"));
            if (qualifies) {
                UserBadge ub = new UserBadge();
                ub.setUser(user);
                ub.setBadge(badge);
                ub.setEarnedAt(now);
                userBadgeRepository.save(ub);
                ownedBadgeIds.add(badge.getId());
            }
        }

        // 3. Advance active BOOKING missions
        List<Mission> allMissions = missionRepository.findAll();
        Map<Long, UserMissionProgress> progressByMission = userMissionProgressRepository.findByUser_Id(user.getId())
                .stream()
                .collect(Collectors.toMap(p -> p.getMission().getId(), Function.identity(), (a, b) -> a));

        for (Mission mission : allMissions) {
            if (mission.getTargetAction() == null
                    || !"BOOKING".equalsIgnoreCase(mission.getTargetAction())) {
                continue;
            }
            // If mission description specifically names Cut & Shave, match service name
            if (mission.getDescription() != null
                    && mission.getDescription().toLowerCase(Locale.ROOT).contains("cut & shave")
                    && (booking.getService() == null
                        || booking.getService().getName() == null
                        || !booking.getService().getName().toLowerCase(Locale.ROOT).contains("cut & shave"))) {
                continue;
            }

            UserMissionProgress progress = progressByMission.get(mission.getId());
            if (progress == null) {
                progress = new UserMissionProgress();
                progress.setUser(user);
                progress.setMission(mission);
                progress.setCurrentProgress(0);
                progress.setIsCompleted(false);
                progress.setStartedAt(now);
            }
            if (Boolean.TRUE.equals(progress.getIsCompleted())) {
                continue;
            }
            int required = mission.getRequiredCount() == null || mission.getRequiredCount() < 1
                    ? 1 : mission.getRequiredCount();
            int nextProgress = (progress.getCurrentProgress() == null ? 0 : progress.getCurrentProgress()) + 1;
            progress.setCurrentProgress(nextProgress);
            if (nextProgress >= required) {
                progress.setIsCompleted(true);
                progress.setCompletedAt(now);
                int rewardPts = mission.getRewardPoints() == null ? 0 : mission.getRewardPoints();
                if (rewardPts > 0 && loyaltyService != null) {
                    int credited = loyaltyService.calculateCreditedPoints(user, rewardPts);
                    loyaltyService.addPointsToUser(user, rewardPts);
                    ActivityLog log = new ActivityLog();
                    log.setUser(user);
                    log.setActionType(ActivityLog.TransactionType.MISSION_COMPLETED);
                    log.setPointsEarned(credited);
                    log.setDescription("Completed mission: " + mission.getTitle());
                    activityLogRepository.save(log);
                }
            }
            userMissionProgressRepository.save(progress);
        }
    }
}
