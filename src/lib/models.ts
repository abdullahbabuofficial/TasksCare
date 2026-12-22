import type { Currency } from "@/app/components/CurrencyToggle";
import type { TaskStatus, TransactionStatus } from "@/app/components/StatusBadge";
import type { TaskType } from "@/app/components/TaskCard";
import type { TransactionType } from "@/app/components/TransactionItem";

export type AppCurrency = Currency;

export interface User {
  id: string;
  name: string;
  email: string;
  role: "user" | "agent" | "admin";
  isConsultant?: boolean;
  avatar?: string;
  walletUSD: number;
  walletBDT: number;
  kycStatus: "pending" | "approved" | "rejected";
  status: "active" | "suspended";
  withdrawalsDisabled?: boolean;
  tasksDisabled?: boolean;
  accessRestrictionNote?: string;
  accessRestrictedAt?: string;
  accessRestrictedBy?: string;
  joinedDate: string;
  referredBy?: string;
  referredByName?: string;
  referredByEmail?: string;
  referralCode?: string;
  totalEarnings?: number;
  totalReferrals?: number;
  completedTasks?: number;
  level?: number;
  phone?: string;
  website?: string;
  address?: string;
  description?: string;
  kycNidUrl?: string;
  kycSelfieUrl?: string;
  kycRejectionReason?: string;
  paymentMethods?: {
    bkash?: string;
    nagad?: string;
    rocket?: string;
    upay?: string;
    bank?: { bankName: string; accountNumber: string; accountName: string; branchName?: string };
    usdt_trc20?: string;
    usdt_erc20?: string;
  };
  /** Persisted notification preferences (subset of `profiles.platform_settings`). */
  notificationPrefs?: {
    push?: boolean;
    tasks?: boolean;
    earnings?: boolean;
    withdrawals?: boolean;
    referrals?: boolean;
    promotions?: boolean;
    email?: boolean;
  };
  /** Persisted privacy toggles (subset of `profiles.platform_settings`). */
  privacyPrefs?: {
    showOnLeaderboard?: boolean;
    allowAnalytics?: boolean;
  };
  platformSettings?: AgentCapabilitySettings;
}

export interface AgentCapabilitySettings {
  customCommissionPct?: number;
  externalSalaryNote?: string;
  rewardPolicyNote?: string;
  campaignBudgetLimitUsd?: number;
}

export interface Task {
  id: string;
  title: string;
  type: TaskType;
  description: string;
  rewardUSD: number;
  status: TaskStatus;
  difficulty: "easy" | "medium" | "hard";
  slotsAvailable: number;
  totalSlots: number;
  timeLeft: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  requirements?: string[];
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amountUSD: number;
  status: TransactionStatus;
  description: string;
  date: string;
  /** Raw ISO timestamp (`created_at`) for reliable date math/sorting. `date` is display-only. */
  createdAt: string;
  meta?: Record<string, unknown>;
  reviewedAt?: string;
  rejectionReason?: string;
}

export interface Submission {
  id: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userName: string;
  userAvatar: string;
  agentName: string;
  rewardUSD: number;
  submittedAt: string;
  /** Raw ISO timestamp (`submitted_at`) for reliable date math/sorting. */
  submittedAtIso?: string;
  proof: string;
  note: string;
  status: "pending" | "approved" | "rejected" | "flagged";
  fraudRisk: "low" | "medium" | "high";
  rejectionReason?: string;
}

export interface ReferralNode {
  id: string;
  userId: string;
  userName: string;
  referrerId: string;
  level: number;
  joinedDate: string;
  earningsFromUser: number;
  commissionsEarned: number;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "promotion";
  date: string;
  isRead: boolean;
  actionLabel?: string;
  actionTab?: string;
  views?: number;
  dismissals?: number;
}

export interface LeaderboardEntry extends User {
  rank: number;
}

export interface LeaderboardData {
  topEarners: LeaderboardEntry[];
  topReferrers: LeaderboardEntry[];
  topCompleters: LeaderboardEntry[];
}

export interface PrizeEvent {
  id: string;
  title: string;
  prizeName: string;
  prizeImageUrl: string | null;
  prizeValueUsd: number;
  description: string | null;
  thresholdTasks: number;
  active: boolean;
  sortOrder: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EventClaimStatus = "pending" | "approved" | "rejected" | "shipped";

export interface EventClaim {
  id: string;
  eventId: string;
  userId: string;
  status: EventClaimStatus;
  shippingName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingCountry: string | null;
  shippingNotes: string | null;
  rejectionReason: string | null;
  trackingId: string | null;
  claimedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  /** Optional joined fields when the admin queue fetches them. */
  prizeName?: string;
  thresholdTasks?: number;
  prizeImageUrl?: string | null;
  workerName?: string;
  workerEmail?: string;
}
