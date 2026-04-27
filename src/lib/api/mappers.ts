import type { User } from "@/app/lib/mockData";
import type { Task } from "@/app/lib/mockData";
import type { TaskType } from "@/app/components/TaskCard";
import type { TaskStatus } from "@/app/components/StatusBadge";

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
  created_at?: string;
};

export function mapProfileToUser(row: ProfileRow): User {
  return {
    id: row.id,
    name: row.full_name || "User",
    email: row.email || "",
    role: (row.role === "agent" || row.role === "admin" ? row.role : "user") as User["role"],
    walletUSD: Number(row.wallet_usd),
    walletBDT: Number(row.wallet_bdt),
    kycStatus: (row.kyc_status === "approved" || row.kyc_status === "rejected" ? row.kyc_status : "pending") as User["kycStatus"],
    status: (row.status === "suspended" ? "suspended" : "active") as User["status"],
    joinedDate: row.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    referredBy: row.referred_by || undefined,
    level: row.level ?? 1,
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
];

const STATUSES: TaskStatus[] = [
  "available",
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
