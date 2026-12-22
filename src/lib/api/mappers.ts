import type {
  Announcement,
  LeaderboardData,
  LeaderboardEntry,
  ReferralNode,
  Submission,
  Task,
  Transaction,
  User,
} from "@/lib/models";
import type { TaskType } from "@/app/components/TaskCard";
import type { TaskStatus, TransactionStatus } from "@/app/components/StatusBadge";
import type { TransactionType } from "@/app/components/TransactionItem";

export type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  kyc_status: string;
  status: string;
  wallet_usd: number;
  wallet_bdt: number;
  level?: number | null;
  referred_by?: string | null;
  referral_code?: string | null;
  created_at?: string;
  avatar_url?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  description?: string | null;
  kyc_nid_url?: string | null;
  kyc_selfie_url?: string | null;
  kyc_rejection_reason?: string | null;
  withdrawals_disabled?: boolean | null;
  tasks_disabled?: boolean | null;
  access_restriction_note?: string | null;
  access_restricted_at?: string | null;
  access_restricted_by?: string | null;
  platform_settings?: Record<string, unknown> | null;
};

export function mapProfileToUser(row: ProfileRow): User {
  const settings = (row.platform_settings ?? {}) as Record<string, unknown>;
  const str = (k: string): string | undefined => {
    const v = settings[k];
    return typeof v === "string" && v.trim() ? v : undefined;
  };
  const bool = (k: string, fallback: boolean): boolean => {
    const v = settings[k];
    return typeof v === "boolean" ? v : fallback;
  };

  // Saved payment methods are persisted as flat keys on platform_settings so
  // they survive partial updates (see updateProfileRemote merge logic).
  const bankName = str("payment_bank_name");
  const bankAcct = str("payment_bank_account_number");
  const bankHolder = str("payment_bank_account_name");
  const paymentMethods: User["paymentMethods"] = {
    bkash: str("payment_bkash") ?? str("bkash"),
    nagad: str("payment_nagad"),
    rocket: str("payment_rocket"),
    upay: str("payment_upay"),
    usdt_trc20: str("payment_usdt_trc20"),
    usdt_erc20: str("payment_usdt_erc20"),
    ...(bankName && bankAcct && bankHolder
      ? {
          bank: {
            bankName,
            accountNumber: bankAcct,
            accountName: bankHolder,
            branchName: str("payment_bank_branch"),
          },
        }
      : {}),
  };
  const hasAnyPaymentMethod = Object.values(paymentMethods).some((v) => v != null);

  return {
    id: row.id,
    name: row.full_name || "User",
    email: row.email || "",
    role: (row.role === "agent" || row.role === "admin" ? row.role : "user") as User["role"],
    isConsultant: row.role === "consultant",
    avatar: row.avatar_url || undefined,
    walletUSD: Number(row.wallet_usd),
    walletBDT: Number(row.wallet_bdt),
    kycStatus: (row.kyc_status === "approved" || row.kyc_status === "rejected" ? row.kyc_status : "pending") as User["kycStatus"],
    status: (row.status === "suspended" ? "suspended" : "active") as User["status"],
    joinedDate: row.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    referredBy: row.referred_by || undefined,
    referralCode: row.referral_code || undefined,
    level: row.level ?? 1,
    phone: row.phone || undefined,
    website: row.website || undefined,
    address: row.address || undefined,
    description: row.description || undefined,
    kycNidUrl: row.kyc_nid_url || undefined,
    kycSelfieUrl: row.kyc_selfie_url || undefined,
    kycRejectionReason: row.kyc_rejection_reason || undefined,
    withdrawalsDisabled: Boolean(row.withdrawals_disabled),
    tasksDisabled: Boolean(row.tasks_disabled),
    accessRestrictionNote: row.access_restriction_note || undefined,
    accessRestrictedAt: row.access_restricted_at || undefined,
    accessRestrictedBy: row.access_restricted_by || undefined,
    paymentMethods: hasAnyPaymentMethod ? paymentMethods : undefined,
    notificationPrefs: {
      push: bool("notif_push", true),
      tasks: bool("notif_tasks", true),
      earnings: bool("notif_earnings", true),
      withdrawals: bool("notif_withdrawals", true),
      referrals: bool("notif_referrals", true),
      promotions: bool("notif_promotions", false),
      email: bool("notif_email", false),
    },
    privacyPrefs: {
      showOnLeaderboard: bool("privacy_leaderboard", true),
      allowAnalytics: bool("privacy_analytics", true),
    },
    platformSettings: row.platform_settings || undefined,
  };
}

export type TaskRow = {
  id: string;
  created_by: string;
  title: string;
  type: string;
  description: string;
  reward_usd: number;
  status: string;
  difficulty: string;
  slots_available: number;
  total_slots: number;
  time_left_label: string | null;
  created_at: string;
  expires_at: string | null;
  requirements: string[] | null;
};

const TASK_TYPES: TaskType[] = [
  "app_install",
  "website_signup",
  "social_follow",
  "facebook_like",
  "youtube_subscribe",
  "screenshot",
  "survey",
  "review",
  "data_entry",
  "cpa_offer",
  "google_search_visit",
  "website_visit_browse",
  "video_watch_engage",
  "multi_page_tour",
  "brand_engagement",
];

const STATUSES: TaskStatus[] = [
  "available",
  "pending_review",
  "in_progress",
  "submitted",
  "approved",
  "rejected",
  "expired",
  "paused",
];

function normalizeStatus(raw: string): TaskStatus {
  if (STATUSES.includes(raw as TaskStatus)) {
    return raw as TaskStatus;
  }
  if (raw === "open") {
    return "available";
  }
  return "available";
}

export function mapTaskRow(row: TaskRow): Task {
  const type = TASK_TYPES.includes(row.type as TaskType) ? (row.type as TaskType) : "app_install";
  const status = normalizeStatus(row.status);
  const req = row.requirements;
  return {
    id: row.id,
    title: row.title,
    type,
    description: row.description,
    rewardUSD: Number(row.reward_usd),
    status,
    difficulty: (row.difficulty === "hard" || row.difficulty === "medium" || row.difficulty === "easy"
      ? row.difficulty
      : "medium") as Task["difficulty"],
    slotsAvailable: row.slots_available,
    totalSlots: row.total_slots,
    timeLeft: row.time_left_label || "—",
    createdBy: row.created_by,
    createdAt: row.created_at,
    expiresAt: row.expires_at || row.created_at,
    requirements: Array.isArray(req) ? req : undefined,
  };
}

export type TransactionRow = {
  id: string;
  user_id: string;
  type: string;
  amount_usd: number;
  status: string;
  description: string | null;
  created_at: string;
  meta?: Record<string, unknown> | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
};

const TRANSACTION_TYPES: TransactionType[] = [
  "earning",
  "commission",
  "deposit",
  "withdrawal",
  "adjustment",
  "refund",
];

const TRANSACTION_STATUSES: TransactionStatus[] = [
  "pending",
  "approved",
  "rejected",
  "processing",
  "completed",
];

function normalizeTransactionType(raw: string): TransactionType {
  if (TRANSACTION_TYPES.includes(raw as TransactionType)) {
    return raw as TransactionType;
  }
  console.warn("[mappers] Unknown transaction type:", raw);
  return "adjustment";
}

function normalizeTransactionStatus(raw: string): TransactionStatus {
  if (TRANSACTION_STATUSES.includes(raw as TransactionStatus)) {
    return raw as TransactionStatus;
  }
  console.warn("[mappers] Unknown transaction status:", raw);
  return "pending";
}

export function mapTransactionRow(row: TransactionRow): Transaction {
  return {
    id: row.id,
    userId: row.user_id,
    type: normalizeTransactionType(row.type),
    amountUSD: Number(row.amount_usd),
    status: normalizeTransactionStatus(row.status),
    description: row.description ?? "Transaction update",
    date: new Date(row.created_at).toLocaleString(),
    createdAt: row.created_at,
    meta: row.meta ?? undefined,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toLocaleString() : undefined,
    rejectionReason: row.rejection_reason ?? undefined,
  };
}

export type ReferralNodeRow = {
  id: string;
  user_id: string;
  user_name: string;
  referrer_id: string;
  level: number;
  joined_date: string;
  earnings_from_user: number;
  commissions_earned: number;
};

export function mapReferralNodeRow(row: ReferralNodeRow): ReferralNode {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    referrerId: row.referrer_id,
    level: Number(row.level),
    joinedDate: row.joined_date,
    earningsFromUser: Number(row.earnings_from_user ?? 0),
    commissionsEarned: Number(row.commissions_earned ?? 0),
  };
}

export type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  type: string;
  created_at: string;
  data: Record<string, unknown> | null;
  views?: number | null;
  dismissals?: number | null;
};

export function mapAnnouncementRow(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    title: row.title,
    message: row.body,
    type:
      row.type === "warning" || row.type === "success" || row.type === "promotion"
        ? row.type
        : "info",
    date: row.created_at.slice(0, 10),
    isRead: false,
    actionLabel: typeof row.data?.actionLabel === "string" ? row.data.actionLabel : undefined,
    actionTab: typeof row.data?.actionTab === "string" ? row.data.actionTab : undefined,
    views: row.views != null ? Number(row.views) : undefined,
    dismissals: row.dismissals != null ? Number(row.dismissals) : undefined,
  };
}

export type LeaderboardRow = {
  category: string;
  rank: number;
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  level: number | null;
  joined_date: string | null;
  total_earnings: number | null;
  total_referrals: number | null;
  completed_tasks: number | null;
};

function mapLeaderboardEntry(row: LeaderboardRow): LeaderboardEntry {
  return {
    rank: Number(row.rank),
    id: row.user_id,
    name: row.full_name || "User",
    email: row.email || "",
    avatar: row.avatar_url || undefined,
    role: "user",
    walletUSD: 0,
    walletBDT: 0,
    kycStatus: "approved",
    status: "active",
    joinedDate: row.joined_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    totalEarnings: Number(row.total_earnings ?? 0),
    totalReferrals: Number(row.total_referrals ?? 0),
    completedTasks: Number(row.completed_tasks ?? 0),
    level: row.level ?? 1,
  };
}

export function mapLeaderboardRows(rows: LeaderboardRow[]): LeaderboardData {
  return {
    topEarners: rows.filter((row) => row.category === "earners").map(mapLeaderboardEntry),
    topReferrers: rows.filter((row) => row.category === "referrers").map(mapLeaderboardEntry),
    topCompleters: rows.filter((row) => row.category === "completers").map(mapLeaderboardEntry),
  };
}

type SubmissionProfileJoin = {
  full_name?: string | null;
  avatar_url?: string | null;
} | null;

type SubmissionTaskJoin = {
  title?: string | null;
  created_by?: string | null;
  agent?: SubmissionProfileJoin | SubmissionProfileJoin[];
  profiles?: SubmissionProfileJoin | SubmissionProfileJoin[];
} | null;

function firstJoin<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export type SubmissionRow = {
  id: string;
  task_id: string;
  user_id?: string;
  proof_url: string | null;
  note: string | null;
  status: string;
  reward_usd: number;
  submitted_at: string;
  rejection_reason: string | null;
  task?: SubmissionTaskJoin;
  tasks?: SubmissionTaskJoin | SubmissionTaskJoin[];
  user?: SubmissionProfileJoin;
  profiles?: SubmissionProfileJoin | SubmissionProfileJoin[];
};

export function mapSubmissionRow(row: SubmissionRow): Submission {
  const status =
    row.status === "approved" ||
      row.status === "rejected" ||
      row.status === "flagged"
      ? row.status
      : "pending";

  const fraudRisk: Submission["fraudRisk"] =
    status === "flagged" ? "high" : "low";

  const task = firstJoin(row.task ?? row.tasks);
  const user = firstJoin(row.user ?? row.profiles);
  const agent = firstJoin(task?.agent ?? task?.profiles);
  const userName = user?.full_name || "User";

  return {
    id: row.id,
    taskId: row.task_id,
    taskTitle: task?.title || "Task",
    userId: row.user_id || "",
    userName,
    userAvatar: userName.charAt(0).toUpperCase() || "U",
    agentName: agent?.full_name || task?.created_by || "",
    rewardUSD: Number(row.reward_usd ?? 0),
    submittedAt: new Date(row.submitted_at).toLocaleString(),
    submittedAtIso: row.submitted_at,
    proof: row.proof_url || "",
    note: row.note || "",
    status,
    fraudRisk,
    rejectionReason: row.rejection_reason || undefined,
  };
}
