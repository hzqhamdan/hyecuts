import { useState, useEffect, useCallback } from 'react';
import { api, ApiError } from '../api/client';
import { useTranslation } from 'react-i18next';
import type {
  LoyaltyProfile,
  Reward,
  ActivityLog,
  Badge,
  UserBadge,
  Mission,
  UserMissionProgress,
  Voucher,
  BenefitsSummary,
} from '../types/loyalty';
import { getTierProgress } from './useTierProgress';
import { firstNonEmpty } from '../utils/text';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  time: string;
}

// GET /loyalty/profile/{id} returns the backend User entity. Columns that allow NULL
// come back as null, and test fixtures leave them out, so they are optional here.
interface ProfileResponse {
  id: string;
  email: string;
  currentPoints: number;
  lifetimePoints?: number;
  streakWeeks?: number;
  tier: string;
  username?: string | null;
  fullName?: string | null;
  dob?: string | null;
  phone?: string | null;
  hairType?: string | null;
  hairLength?: string | null;
  hairScalp?: string | null;
  avatar?: string | null;
}

function toLoyaltyProfile(data: ProfileResponse): LoyaltyProfile {
  return {
    userId: data.id,
    email: data.email,
    username: firstNonEmpty(data.username) ?? data.email,
    fullName: data.fullName ?? '',
    pointsBalance: data.currentPoints,
    lifetimePoints: data.lifetimePoints ?? data.currentPoints,
    streakWeeks: data.streakWeeks ?? 0,
    currentTier: data.tier,
    dob: firstNonEmpty(data.dob) ?? '1990-01-01',
    phone: data.phone ?? '',
    hairType: firstNonEmpty(data.hairType) ?? 'straight',
    hairLength: firstNonEmpty(data.hairLength) ?? 'short',
    hairScalp: firstNonEmpty(data.hairScalp) ?? 'normal',
    avatar: firstNonEmpty(data.avatar) ?? null,
  };
}

function parseApiError(err: unknown): string | null {
  if (err instanceof ApiError) {
    try {
      const parsed = JSON.parse(err.message) as { message?: unknown } | null;
      if (typeof parsed?.message === 'string' && parsed.message.trim() !== '') {
        return parsed.message;
      }
    } catch {
      if (err.message.trim() !== '') return err.message;
    }
  }
  return null;
}

export function useLoungeData(userId: string, token?: string | null) {
  const { i18n } = useTranslation();
  const authToken = token ?? undefined;

  const [profile, setProfile] = useState<LoyaltyProfile | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [benefits, setBenefits] = useState<BenefitsSummary | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [userBadges, setUserBadges] = useState<UserBadge[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [missionProgress, setMissionProgress] = useState<UserMissionProgress[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedVoucher, setSelectedVoucher] = useState<Reward | null>(null);
  const [redemptionStatus, setRedemptionStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [redemptionError, setRedemptionError] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsRead, setNotificationsRead] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const notifications: NotificationItem[] = [
    ...vouchers
      .filter((v) => v.status === 'ACTIVE')
      .slice(0, 3)
      .map((v) => ({
        id: `voucher-${v.id}`,
        title: 'Active Voucher Ready',
        message: `${v.reward.title} (${v.id})`,
        isRead: notificationsRead,
        time: new Date(v.issuedAt).toLocaleDateString(),
      })),
    ...activities.slice(0, 3).map((a) => ({
      id: `act-${String(a.id)}`,
      title: a.actionType.replace(/_/g, ' '),
      message: a.description,
      isRead: true,
      time: new Date(a.timestamp).toLocaleDateString(),
    })),
  ];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ms' : 'en';
    void i18n.changeLanguage(newLang);
  };

  const fetchProfile = useCallback(async () => {
    try {
      const profileData = await api.get<ProfileResponse>(`/loyalty/profile/${userId}`, { token: authToken });
      setProfile(toLoyaltyProfile(profileData));
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  }, [userId, authToken]);

  const fetchBenefitsAndVouchers = useCallback(async () => {
    const [vouchersRes, benefitsRes] = await Promise.allSettled([
      api.get<Voucher[]>(`/rewards/vouchers/${userId}`, { token: authToken }),
      api.get<BenefitsSummary>(`/benefits/${userId}`, { token: authToken }),
    ]);
    if (vouchersRes.status === 'fulfilled' && Array.isArray(vouchersRes.value)) {
      setVouchers(vouchersRes.value);
    }
    if (
      benefitsRes.status === 'fulfilled' &&
      !Array.isArray(benefitsRes.value) &&
      typeof benefitsRes.value.tier === 'string'
    ) {
      setBenefits(benefitsRes.value);
    }
  }, [userId, authToken]);

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        setIsLoading(true);
        await fetchProfile();

        const [
          rewardsData,
          activitiesData,
          badgesData,
          userBadgesData,
          mDaily,
          mWeekly,
          mQuest,
          umpData,
        ] = await Promise.all([
          api.get<Reward[]>('/rewards', { token: authToken }),
          api.get<ActivityLog[]>(`/gamification/activity/${userId}`, { token: authToken }),
          api.get<Badge[]>('/gamification/badges', { token: authToken }),
          api.get<UserBadge[]>(`/gamification/badges/${userId}`, { token: authToken }),
          api.get<Mission[]>('/gamification/missions/type/DAILY', { token: authToken }),
          api.get<Mission[]>('/gamification/missions/type/WEEKLY', { token: authToken }),
          api.get<Mission[]>('/gamification/missions/type/QUEST', { token: authToken }),
          api.get<UserMissionProgress[]>(`/gamification/missions/${userId}`, { token: authToken }),
        ]);

        if (cancelled) return;
        // Exclude inactive and system-only (auto-issued quarterly) rewards from member catalog.
        setRewards(rewardsData.filter((reward) => reward.isActive && !reward.systemOnly));
        setActivities(activitiesData);
        setBadges(badgesData);
        setUserBadges(userBadgesData);
        setMissions([...mDaily, ...mWeekly, ...mQuest]);
        setMissionProgress(umpData);

        await fetchBenefitsAndVouchers();
      } catch (error) {
        console.error('Error fetching loyalty data:', error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchData();
    return () => { cancelled = true; };
  }, [userId, authToken, fetchProfile, fetchBenefitsAndVouchers]);

  const handleRedeem = async (rewardId: string) => {
    setRedemptionStatus('loading');
    setRedemptionError(null);
    try {
      await api.post(`/rewards/redeem/${userId}/${rewardId}`, { token: authToken });
      setRedemptionStatus('success');
      const [profileData, rewardsData, activitiesData] = await Promise.all([
        api.get<ProfileResponse>(`/loyalty/profile/${userId}`, { token: authToken }),
        api.get<Reward[]>('/rewards', { token: authToken }),
        api.get<ActivityLog[]>(`/gamification/activity/${userId}`, { token: authToken }),
      ]);
      setProfile(toLoyaltyProfile(profileData));
      setRewards(rewardsData.filter((reward) => reward.isActive && !reward.systemOnly));
      setActivities(activitiesData);
      await fetchBenefitsAndVouchers();
    } catch (err) {
      setRedemptionStatus('error');
      setRedemptionError(parseApiError(err));
    }
  };

  const claimBeardTrim = async () => {
    await api.post(`/benefits/${userId}/beard-trim`, { token: authToken });
    await Promise.all([fetchProfile(), fetchBenefitsAndVouchers()]);
  };

  const claimBirthdayBonus = async () => {
    await api.post(`/benefits/${userId}/birthday-bonus`, { token: authToken });
    await Promise.all([fetchProfile(), fetchBenefitsAndVouchers()]);
  };

  // Tier progression is driven by lifetimePoints (per tier-system.md).
  const progressData = profile
    ? getTierProgress(profile.lifetimePoints, profile.currentTier)
    : { percentage: 0, nextTier: '...' as string | null };

  return {
    profile,
    rewards,
    vouchers,
    benefits,
    activities,
    badges,
    userBadges,
    missions,
    missionProgress,
    isLoading,
    selectedVoucher,
    redemptionStatus,
    redemptionError,
    showSettingsModal,
    showNotifications,
    isMenuOpen,
    notifications,
    unreadCount,
    progressData,
    i18n,
    setSelectedVoucher,
    setRedemptionStatus,
    setShowSettingsModal,
    setShowNotifications: (next: boolean) => {
      setShowNotifications(next);
      if (next) setNotificationsRead(true);
    },
    setIsMenuOpen,
    toggleLanguage,
    handleRedeem,
    claimBeardTrim,
    claimBirthdayBonus,
    refreshProfile: fetchProfile,
  };
}
