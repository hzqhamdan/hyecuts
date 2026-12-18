export interface User {
  id: string;
  email: string;
  username?: string;
  fullName: string;
  currentPoints: number;
  lifetimePoints: number;
  pointsBalance?: number; 
  currentStreak?: number;
  lastBookingDate?: string;
  dob?: string;
  phone?: string;
  hairType?: string;
  hairLength?: string;
  hairScalp?: string;
  avatar?: string | null;
  tier: string;
}

// A row of GET /admin/users: the backend's AdminUserSummary record.
export interface AdminMember {
  id: string;
  email: string;
  username: string | null;
  // users.full_name allows NULL, e.g. for an account created without a name.
  fullName: string | null;
  role: string;
  tier: string;
  currentPoints: number;
  lifetimePoints: number;
}

export interface LoyaltyProfile {
  userId: string;
  email: string;
  username: string;
  fullName: string;
  pointsBalance: number;
  lifetimePoints: number;
  streakWeeks?: number;
  currentTier: string;
  dob: string;
  phone: string;
  hairType: string;
  hairLength: string;
  hairScalp: string;
  avatar: string | null;
}

// Mirrors the backend Reward entity's JSON. The field names used to be
// minimumTierRequired/stockAvailable, which the API never sends, so tier and
// stock were silently missing everywhere they were read or written.
export interface Reward {
  id: string;
  title: string;
  description: string | null;
  pointsCost: number;
  minTier: string | null;
  stockCount: number | null; // null = unlimited
  isActive: boolean;
  systemOnly?: boolean;
}

export interface Voucher {
  id: string;
  reward: Reward;
  status: 'ACTIVE' | 'REDEEMED' | 'EXPIRED';
  issuedAt: string;
  redeemedAt?: string | null;
  expiresAt?: string | null;
}

export interface BenefitsSummary {
  tier: string;
  insiderBonusPercent: number;
  canRedeemBeardTrim: boolean;
  lastBeardTrimRedeemed: string | null;
  canRedeemBirthdayBonus: boolean;
  birthdayBonusPoints: number;
  birthMonth: number | null;
  canRedeemQuarterlyService: boolean;
  hasPriorityBooking: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  scheduleJson: string | null;
  isActive: boolean;
}

export interface ReviewItem {
  id: string;
  user: {
    id?: string;
    fullName: string | null;
    email: string;
  };
  booking?: {
    id: string;
    appointmentTime: string;
    service?: {
      name: string;
    };
  } | null;
  rating: number;
  comment: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export interface ActivityLog {
  id: number;
  actionType: string;
  description: string;
  pointsEarned: number;
  timestamp: string;
}

export interface Badge {
  id: number;
  name: string;
  description: string;
  category: string;
}

export interface UserBadge {
  id: number;
  badgeId: number;
  earnedAt: string;
}

export interface Mission {
  id: number;
  title: string;
  description: string;
  type: string;
  // Both columns allow NULL in the database.
  rewardPoints: number | null;
  targetAction: string;
  requiredCount: number | null;
}

export interface UserMissionProgress {
  id: number;
  missionId: number;
  // user_mission_progress.current_progress has a default but no NOT NULL (V1 migration).
  currentProgress: number | null;
  completed: boolean;
}

export interface Booking {
  id: string;
  // Null for a guest booking, which has no account: the guest's own details
  // are in guestName and guestEmail instead.
  user: {
    email: string;
    // users.full_name allows NULL.
    fullName: string | null;
  } | null;
  guestName?: string | null;
  guestEmail?: string | null;
  staffName?: string | null;
  appointmentTime: string;
  service: {
    name: string;
  };
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  totalPriceMyr: number;
  pointsAwarded?: number | null;
  adminNotes?: string | null;
  createdAt?: string;
}
