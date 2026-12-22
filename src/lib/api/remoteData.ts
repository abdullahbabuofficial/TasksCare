import type { Announcement, EventClaim, EventClaimStatus, LeaderboardData, PrizeEvent, ReferralNode, Submission, Task, Transaction, User } from "@/lib/models";
import { getSupabaseBrowserClient } from "./supabaseClient";
import { useSupabaseRemoteData } from "../supabase/config";
import {
  mapAnnouncementRow,
  mapLeaderboardRows,
  mapProfileToUser,
  mapReferralNodeRow,
  mapSubmissionRow,
  mapTaskRow,
  mapTransactionRow,
  type AnnouncementRow,
  type LeaderboardRow,
  type ProfileRow,
  type ReferralNodeRow,
  type SubmissionRow,
  type TaskRow,
  type TransactionRow,
} from "./mappers";
import { attachReviewSubmitters, signTaskProofSubmissionRows } from "./mutationApi";

// Local type matching AppNotification shape (avoids circular import with AppContext)
type AppNotification = {
  id: string;
  type: "task" | "earning" | "referral" | "system" | "withdrawal" | "announcement" | "promotion";
  title: string;
  message: string;
  time: string;
  timeAgo: string;
  read: boolean;
  date: string;
  amount?: number;
  actionLabel?: string;
  actionTab?: string;
};

function formatTimeAgo(date: Date): string {
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

async function getSessionUserId() {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  return session.session?.user?.id ?? null;
}

type TaskAvailabilityInput = Pick<
  Task,
  "status" | "slotsAvailable" | "expiresAt" | "createdAt"
>;

export function getTaskSubmitAvailability(task: TaskAvailabilityInput): {
  isOpen: boolean;
  reason: string | null;
} {
  if (task.status !== "available") {
    return {
      isOpen: false,
      reason: "This task is not accepting submissions right now.",
    };
  }

  if (task.slotsAvailable <= 0) {
    return {
      isOpen: false,
      reason: "This task is full.",
    };
  }

  const expiresAt = task.expiresAt?.trim();
  const hasExplicitExpiry = expiresAt && expiresAt !== task.createdAt;
  const expiresAtMs = hasExplicitExpiry ? Date.parse(expiresAt) : Number.NaN;
  if (Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now()) {
    return {
      isOpen: false,
      reason: "This task has expired.",
    };
  }

  return { isOpen: true, reason: null };
}

export function isTaskOpenForSubmission(task: TaskAvailabilityInput): boolean {
  return getTaskSubmitAvailability(task).isOpen;
}

/**
 * Fetches the logged-in user profile. Returns null if no session, error, or flag off.
 */
export async function fetchSessionProfile(): Promise<User | null> {
  if (!useSupabaseRemoteData) {
    return null;
  }
  const sb = getSupabaseBrowserClient();
  const { data: sessionData } = await sb.auth.getSession();
  if (!sessionData.session?.user) {
    return null;
  }
  const { data, error } = await sb.from("profiles").select("*").eq("id", sessionData.session.user.id).single();
  if (error || !data) {
    console.warn("[remoteData] profile fetch:", error?.message);
    return null;
  }
  return mapProfileToUser(data as ProfileRow);
}

/**
 * Lists tasks from Supabase. The filtering is role-aware:
 *
 * - Workers (role='user') only see `available` tasks they have not already
 *   submitted on (regardless of pending vs. approved). This prevents the
 *   "task still showing for users who already completed it" bug and hides
 *   `pending_review` campaigns waiting on admin moderation.
 * - Agents see every task they created (any status) plus `available` platform
 *   tasks — they need to manage their own pipeline including drafts.
 * - Admins see everything.
 */
export async function listTasksRemote(): Promise<Task[] | null> {
  if (!useSupabaseRemoteData) {
    return null;
  }
  const sb = getSupabaseBrowserClient();

  const { data: sessionData } = await sb.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) {
    return [];
  }

  // Resolve the caller's role once so we can apply the right filter.
  const { data: profile } = await sb
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  const role = (profile?.role as "user" | "agent" | "admin" | null) ?? "user";
  const nowIso = new Date().toISOString();

  if (role === "admin") {
    const { data, error } = await sb
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      console.warn("[remoteData] tasks fetch (admin):", error.message);
      return null;
    }
    return (data as TaskRow[] | null)?.map(mapTaskRow) ?? [];
  }

  if (role === "agent") {
    const { data: ownTasks, error: ownError } = await sb
      .from("tasks")
      .select("*")
      .eq("created_by", userId)
      .order("created_at", { ascending: false })
      .limit(300);
    if (ownError) {
      console.warn("[remoteData] tasks fetch (agent owned):", ownError.message);
      return null;
    }

    const { data: openTasks, error: openError } = await sb
      .from("tasks")
      .select("*")
      .eq("status", "available")
      .gt("slots_available", 0)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .neq("created_by", userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (openError) {
      console.warn("[remoteData] tasks fetch (agent open):", openError.message);
      return null;
    }

    const byId = new Map<string, TaskRow>();
    for (const row of ([...(ownTasks ?? []), ...(openTasks ?? [])] as TaskRow[])) {
      byId.set(row.id, row);
    }

    return [...byId.values()]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map(mapTaskRow);
  }

  // Worker: server-side RPC avoids building huge `.not("id", "in", ...)` URLs (HTTP 414).
  const { data, error } = await sb.rpc("list_available_tasks_for_worker", {
    p_limit: 300,
  });
  if (error) {
    console.warn("[remoteData] list_available_tasks_for_worker:", error.message);
    return null;
  }
  return ((data as TaskRow[] | null)?.map(mapTaskRow) ?? []).filter(isTaskOpenForSubmission);
}

/**
 * Sums the user's wallet from profile row (same as user object); placeholder for future ledger-based totals.
 */
export async function fetchWalletFromProfile(): Promise<{ usd: number; bdt: number } | null> {
  const p = await fetchSessionProfile();
  if (!p) {
    return null;
  }
  return { usd: p.walletUSD, bdt: p.walletBDT };
}

export { useSupabaseRemoteData };

/** Fetches notifications for the current user */
export async function fetchNotificationsRemote(): Promise<AppNotification[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  if (!session.session?.user) return null;

  const { data, error } = await sb
    .from("notifications")
    .select("*")
    .eq("user_id", session.session.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) { console.warn("[remoteData] notifications:", error.message); return null; }
  return (data ?? []).map((n: Record<string, unknown>) => ({
    id: n.id as string,
    type: n.n_type as AppNotification["type"],
    title: n.title as string,
    message: n.body as string,
    time: new Date(n.created_at as string).toLocaleString(),
    timeAgo: formatTimeAgo(new Date(n.created_at as string)),
    read: n.read as boolean,
    date: (n.created_at as string).split("T")[0],
    amount: (n.data as Record<string, unknown> | null)?.amount as number | undefined,
    actionLabel: (n.data as Record<string, unknown> | null)?.actionLabel as string | undefined,
    actionTab: (n.data as Record<string, unknown> | null)?.actionTab as string | undefined,
  }));
}

/** Fetches transactions for the current user */
export async function fetchTransactionsRemote(): Promise<Transaction[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;

  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) { console.warn("[remoteData] transactions:", error.message); return null; }
  return (data as TransactionRow[] | null)?.map(mapTransactionRow) ?? [];
}

export async function fetchScopedTransactionsRemote(
  scope: "user" | "agent" | "admin",
): Promise<Transaction[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;

  const query = sb.from("transactions").select("*").order("created_at", { ascending: false }).limit(250);
  const { data, error } =
    scope === "admin" ? await query : await query.eq("user_id", userId);

  if (error) {
    console.warn("[remoteData] scoped transactions:", error.message);
    return null;
  }

  return (data as TransactionRow[] | null)?.map(mapTransactionRow) ?? [];
}

/** Fetches referrals for the current user */
export async function fetchReferralsRemote(): Promise<ReferralNode[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;

  const { data, error } = await sb.rpc("referral_network", { root_referrer: userId });

  if (error) { console.warn("[remoteData] referrals:", error.message); return null; }
  return (data as ReferralNodeRow[] | null)?.map(mapReferralNodeRow) ?? [];
}

/** Fetches active announcements for the shell banner */
export async function fetchAnnouncementsRemote(): Promise<Announcement[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("announcements")
    .select("id, title, body, type, created_at, data, views, dismissals")
    .eq("active", true)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    console.warn("[remoteData] announcements:", error.message);
    return null;
  }

  return (data as AnnouncementRow[] | null)?.map(mapAnnouncementRow) ?? [];
}

export async function fetchProfilesRemote(scope: "user" | "agent" | "admin"): Promise<User[] | null> {
  if (!useSupabaseRemoteData || scope !== "admin") {
    return null;
  }

  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) {
    console.warn("[remoteData] profiles:", error.message);
    return null;
  }

  const users = (data as ProfileRow[] | null)?.map(mapProfileToUser) ?? [];
  const byId = new Map(users.map((user) => [user.id, user]));
  const referralCounts = new Map<string, number>();
  for (const candidate of users) {
    if (candidate.referredBy) {
      referralCounts.set(
        candidate.referredBy,
        (referralCounts.get(candidate.referredBy) ?? 0) + 1,
      );
    }
  }
  return users.map((user) => {
    const referrer = user.referredBy ? byId.get(user.referredBy) : undefined;
    return {
      ...user,
      referredByName: referrer?.name,
      referredByEmail: referrer?.email,
      totalReferrals: referralCounts.get(user.id) ?? 0,
    };
  });
}

/** Fetches public leaderboard data via a security-definer RPC */
export async function fetchLeaderboardRemote(): Promise<LeaderboardData | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;

  const { data, error } = await sb.rpc("public_leaderboard", { limit_count: 10 });
  if (error) {
    console.warn("[remoteData] leaderboard:", error.message);
    return null;
  }

  return mapLeaderboardRows((data as LeaderboardRow[] | null) ?? []);
}

export async function fetchSubmissionsRemote(
  scope: "user" | "agent" | "admin",
  userId?: string,
): Promise<Submission[] | null> {
  if (!useSupabaseRemoteData) return null;

  const sb = getSupabaseBrowserClient();

  // User scope: return only that user's own submissions
  if (scope === "user") {
    if (!userId) return null;
    const { data, error } = await sb
      .from("task_submissions")
      .select(`
        id,
        task_id,
        user_id,
        proof_url,
        note,
        status,
        reward_usd,
        submitted_at,
        rejection_reason,
        task:tasks(title, created_by)
      `)
      .eq("user_id", userId)
      .order("submitted_at", { ascending: false })
      .limit(250);
    if (error) {
      console.warn("[remoteData] submissions:", error.message);
      return null;
    }
    const signedRows = await signTaskProofSubmissionRows(sb, (data as SubmissionRow[] | null) ?? []);
    return signedRows.map(mapSubmissionRow);
  }

  // Agent scope: submissions on tasks created by this agent, using the
  // PII-safe `task_review_submitters` view instead of direct `profiles` join.
  if (scope === "agent") {
    if (!userId) return null;
    const { data, error } = await sb
      .from("task_submissions")
      .select(`
        id,
        task_id,
        user_id,
        proof_url,
        note,
        status,
        reward_usd,
        submitted_at,
        rejection_reason,
        tasks!inner(title, created_by)
      `)
      .eq("tasks.created_by", userId)
      .order("submitted_at", { ascending: false })
      .limit(250);

    if (error) {
      console.warn("[remoteData] agent submissions:", error.message);
      return null;
    }
    const withSubmitters = await attachReviewSubmitters(sb, (data as SubmissionRow[] | null) ?? []);
    const signedRows = await signTaskProofSubmissionRows(sb, withSubmitters);
    return signedRows.map(mapSubmissionRow);
  }

  // Admin scope: full listing with joins + batched signed proof URLs
  const { data, error } = await sb
    .from("task_submissions")
    .select(`
      id,
      task_id,
      user_id,
      proof_url,
      note,
      status,
      reward_usd,
      submitted_at,
      rejection_reason,
      task:tasks(title, created_by),
      user:profiles!task_submissions_user_id_fkey(full_name, avatar_url)
    `)
    .order("submitted_at", { ascending: false })
    .limit(250);

  if (error) {
    console.warn("[remoteData] submissions:", error.message);
    return null;
  }

  const signedRows = await signTaskProofSubmissionRows(sb, (data as SubmissionRow[] | null) ?? []);
  return signedRows.map(mapSubmissionRow);
}

export type DailyStatRow = {
  stat_date: string;
  new_users: number;
  new_agents: number;
  new_tasks: number;
  submissions: number;
  revenue_usd: number;
  withdrawals_usd: number;
};

export type DailyStat = DailyStatRow;

/** Fetches per-day platform stats for the last N days (admin only) */
export async function fetchAdminDailyStatsRemote(daysBack = 7): Promise<DailyStat[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_daily_stats", { days_back: daysBack });
  if (error) {
    console.warn("[remoteData] admin_daily_stats:", error.message);
    return null;
  }
  return (data as DailyStatRow[] | null)?.map((r) => ({
    stat_date: r.stat_date,
    new_users: Number(r.new_users),
    new_agents: Number(r.new_agents),
    new_tasks: Number(r.new_tasks),
    submissions: Number(r.submissions),
    revenue_usd: Number(r.revenue_usd),
    withdrawals_usd: Number(r.withdrawals_usd),
  })) ?? [];
}

export type AuditLogEntry = {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetTable: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

/** Fetches the most recent audit log entries (admin only) */
export async function fetchAuditLogsRemote(limitCount = 50): Promise<AuditLogEntry[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_audit_logs", { limit_count: limitCount });
  if (error) {
    console.warn("[remoteData] admin_audit_logs:", error.message);
    return null;
  }
  return (data as Array<Record<string, unknown>> | null)?.map((r) => ({
    id: r.id as string,
    actorId: r.actor_id as string | null,
    actorName: r.actor_name as string,
    actorRole: r.actor_role as string,
    action: r.action as string,
    targetTable: r.target_table as string | null,
    targetId: r.target_id as string | null,
    details: (r.details as Record<string, unknown>) ?? {},
    createdAt: r.created_at as string,
  })) ?? [];
}

// ─── Events & Prize Milestones ────────────────────────────────────────────────

type EventRow = {
  id: string;
  title: string;
  prize_name: string;
  prize_image_url: string | null;
  prize_value_usd: number | string;
  description: string | null;
  threshold_tasks: number;
  active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

function mapEventRow(row: EventRow): PrizeEvent {
  return {
    id: row.id,
    title: row.title,
    prizeName: row.prize_name,
    prizeImageUrl: row.prize_image_url,
    prizeValueUsd: Number(row.prize_value_usd ?? 0),
    description: row.description,
    thresholdTasks: Number(row.threshold_tasks),
    active: Boolean(row.active),
    sortOrder: Number(row.sort_order ?? 0),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

type EventClaimRow = {
  id: string;
  event_id: string;
  user_id: string;
  status: EventClaimStatus;
  shipping_name: string | null;
  shipping_phone: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_country: string | null;
  shipping_notes: string | null;
  rejection_reason: string | null;
  tracking_id: string | null;
  claimed_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  events?: { prize_name?: string; threshold_tasks?: number; prize_image_url?: string | null } | null;
  user?: { full_name?: string | null; email?: string | null } | null;
};

function mapEventClaimRow(row: EventClaimRow): EventClaim {
  return {
    id: row.id,
    eventId: row.event_id,
    userId: row.user_id,
    status: row.status,
    shippingName: row.shipping_name,
    shippingPhone: row.shipping_phone,
    shippingAddress: row.shipping_address,
    shippingCity: row.shipping_city,
    shippingCountry: row.shipping_country,
    shippingNotes: row.shipping_notes,
    rejectionReason: row.rejection_reason,
    trackingId: row.tracking_id,
    claimedAt: row.claimed_at,
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
    prizeName: row.events?.prize_name ?? undefined,
    thresholdTasks: row.events?.threshold_tasks != null ? Number(row.events.threshold_tasks) : undefined,
    prizeImageUrl: row.events?.prize_image_url ?? undefined,
    workerName: row.user?.full_name ?? undefined,
    workerEmail: row.user?.email ?? undefined,
  };
}

/**
 * Fetches active prize events (worker-facing) or every event (admin).
 * Anyone authenticated can read active rows via the events_select_active
 * RLS policy; admins additionally see inactive rows via events_admin_all.
 */
export async function fetchEventsRemote(opts?: { includeInactive?: boolean }): Promise<PrizeEvent[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  let query = sb
    .from("events")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("threshold_tasks", { ascending: true });
  if (!opts?.includeInactive) {
    query = query.eq("active", true);
  }
  const { data, error } = await query;
  if (error) {
    console.warn("[remoteData] events fetch:", error.message);
    return null;
  }
  return (data as EventRow[] | null)?.map(mapEventRow) ?? [];
}

/** Fetches the current user's claim history (any status) ordered by most recent. */
export async function fetchMyEventClaimsRemote(): Promise<EventClaim[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;
  const { data, error } = await sb
    .from("event_claims")
    .select("*, events(prize_name, threshold_tasks, prize_image_url)")
    .eq("user_id", userId)
    .order("claimed_at", { ascending: false });
  if (error) {
    console.warn("[remoteData] my event claims:", error.message);
    return null;
  }
  return (data as EventClaimRow[] | null)?.map(mapEventClaimRow) ?? [];
}

/** Admin-only: every claim with the prize + worker join populated. */
export async function fetchAdminEventClaimsRemote(): Promise<EventClaim[] | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("event_claims")
    .select("*, events(prize_name, threshold_tasks, prize_image_url), user:profiles!event_claims_user_id_fkey(full_name, email)")
    .order("claimed_at", { ascending: false })
    .limit(500);
  if (error) {
    console.warn("[remoteData] admin event claims:", error.message);
    throw new Error(error.message);
  }
  return (data as EventClaimRow[] | null)?.map(mapEventClaimRow) ?? [];
}

/** Total count of approved task submissions for the current user — drives the
 *  Earn-and-Win progress bars. */
export async function fetchMyApprovedTaskCountRemote(): Promise<number | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;
  const { count, error } = await sb
    .from("task_submissions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "approved");
  if (error) {
    console.warn("[remoteData] approved task count:", error.message);
    return null;
  }
  return Number(count ?? 0);
}

/** Fetches the current user's activity streak in days */
export async function fetchUserStreakRemote(): Promise<number | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const userId = await getSessionUserId();
  if (!userId) return null;
  const { data, error } = await sb.rpc("user_current_streak", { target_user: userId });
  if (error) {
    console.warn("[remoteData] user_current_streak:", error.message);
    return null;
  }
  return typeof data === "number" ? data : null;
}

// ─── Stream D: Admin overview stats, risk scoring, announcement analytics ─────

export type AdminOverviewStats = {
  totalUsers: number;
  totalAgents: number;
  activeUsers30d: number;
  kycPending: number;
  pendingDeposits: number;
  pendingDepositsUsd: number;
  pendingWithdrawals: number;
  pendingWithdrawalsUsd: number;
  systemBalanceUsd: number;
  lifetimeDepositsUsd: number;
  lifetimeWithdrawalsUsd: number;
  lifetimeEarningsUsd: number;
};

/** Fetches real admin KPI snapshot (admin only). */
export async function fetchAdminOverviewStatsRemote(): Promise<AdminOverviewStats | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_overview_stats");
  if (error) {
    console.warn("[remoteData] admin_overview_stats:", error.message);
    return null;
  }
  const rows = data as Array<Record<string, unknown>> | null;
  const r = rows?.[0];
  if (!r) return null;
  return {
    totalUsers: Number(r.total_users ?? 0),
    totalAgents: Number(r.total_agents ?? 0),
    activeUsers30d: Number(r.active_users_30d ?? 0),
    kycPending: Number(r.kyc_pending ?? 0),
    pendingDeposits: Number(r.pending_deposits ?? 0),
    pendingDepositsUsd: Number(r.pending_deposits_usd ?? 0),
    pendingWithdrawals: Number(r.pending_withdrawals ?? 0),
    pendingWithdrawalsUsd: Number(r.pending_withdrawals_usd ?? 0),
    systemBalanceUsd: Number(r.system_balance_usd ?? 0),
    lifetimeDepositsUsd: Number(r.lifetime_deposits_usd ?? 0),
    lifetimeWithdrawalsUsd: Number(r.lifetime_withdrawals_usd ?? 0),
    lifetimeEarningsUsd: Number(r.lifetime_earnings_usd ?? 0),
  };
}

export type DailyVolumeRow = {
  statDate: string;
  newUsers: number;
  newAgents: number;
  depositVolumeUsd: number;
  withdrawalVolumeUsd: number;
  earningVolumeUsd: number;
  taskSubmissions: number;
};

/** Fetches per-day volume/growth series for the last N days (clamped to 1..365, admin only). */
export async function fetchAdminDailyVolumeRemote(daysBack = 30): Promise<DailyVolumeRow[] | null> {
  if (!useSupabaseRemoteData) return null;
  const clampedDays = Math.min(Math.max(Number.isFinite(daysBack) ? Math.floor(daysBack) : 30, 1), 365);
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("admin_daily_volume", { days_back: clampedDays });
  if (error) {
    console.warn("[remoteData] admin_daily_volume:", error.message);
    return null;
  }
  return (data as Array<Record<string, unknown>> | null)?.map((r) => ({
    statDate: r.stat_date as string,
    newUsers: Number(r.new_users ?? 0),
    newAgents: Number(r.new_agents ?? 0),
    depositVolumeUsd: Number(r.deposit_volume_usd ?? 0),
    withdrawalVolumeUsd: Number(r.withdrawal_volume_usd ?? 0),
    earningVolumeUsd: Number(r.earning_volume_usd ?? 0),
    taskSubmissions: Number(r.task_submissions ?? 0),
  })) ?? [];
}

export type RiskScoreResult = {
  scoreLabel: "low" | "medium" | "high";
  scoreNumeric: number;
  signals: Record<string, unknown>;
  reasons?: string[];
};

export type RiskScore = RiskScoreResult;

const RISK_BATCH_CHUNK_SIZE = 200;

function normalizeRiskLabel(raw: unknown): "low" | "medium" | "high" {
  return raw === "high" || raw === "medium" || raw === "low" ? raw : "low";
}

/** Fetches risk scores for a batch of withdrawal transactions in one RPC per chunk (admin only). */
export async function fetchWithdrawalRiskScoresBatchRemote(
  txIds: string[],
): Promise<Record<string, RiskScore>> {
  if (!useSupabaseRemoteData) return {};
  const uniqueIds = Array.from(new Set(txIds.filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const sb = getSupabaseBrowserClient();
  const out: Record<string, RiskScore> = {};

  for (let i = 0; i < uniqueIds.length; i += RISK_BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + RISK_BATCH_CHUNK_SIZE);
    const { data, error } = await sb.rpc("withdrawal_risk_scores", { p_tx_ids: chunk });
    if (error) {
      console.warn("[remoteData] withdrawal_risk_scores:", error.message);
      continue;
    }
    for (const r of (data as Array<Record<string, unknown>> | null) ?? []) {
      const id = String(r.tx_id ?? "");
      if (!id) continue;
      const reasons = Array.isArray(r.reasons) ? r.reasons.map(String) : [];
      out[id] = {
        scoreLabel: normalizeRiskLabel(r.level),
        scoreNumeric: Number(r.score ?? 0),
        reasons,
        signals: { reasons },
      };
    }
  }
  return out;
}

/** Fetches KYC risk scores for a batch of users in one RPC per chunk (admin only). */
export async function fetchKycRiskScoresBatchRemote(
  userIds: string[],
): Promise<Record<string, RiskScore>> {
  if (!useSupabaseRemoteData) return {};
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const sb = getSupabaseBrowserClient();
  const out: Record<string, RiskScore> = {};

  for (let i = 0; i < uniqueIds.length; i += RISK_BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + RISK_BATCH_CHUNK_SIZE);
    const { data, error } = await sb.rpc("kyc_risk_scores", { p_user_ids: chunk });
    if (error) {
      console.warn("[remoteData] kyc_risk_scores:", error.message);
      continue;
    }
    for (const r of (data as Array<Record<string, unknown>> | null) ?? []) {
      const id = String(r.user_id ?? "");
      if (!id) continue;
      const reasons = Array.isArray(r.reasons) ? r.reasons.map(String) : [];
      out[id] = {
        scoreLabel: normalizeRiskLabel(r.level),
        scoreNumeric: Number(r.score ?? 0),
        reasons,
        signals: { reasons },
      };
    }
  }
  return out;
}

/** Fetches the risk score for a withdrawal transaction (admin only). */
export async function fetchWithdrawalRiskScoreRemote(txId: string): Promise<RiskScoreResult | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("withdrawal_risk_score", { p_tx: txId });
  if (error) {
    console.warn("[remoteData] withdrawal_risk_score:", error.message);
    return null;
  }
  const rows = data as Array<Record<string, unknown>> | null;
  const r = rows?.[0];
  if (!r) return null;
  return {
    scoreLabel: r.score_label as "low" | "medium" | "high",
    scoreNumeric: Number(r.score_numeric ?? 0),
    signals: (r.signals as Record<string, unknown>) ?? {},
  };
}

/** Fetches the KYC risk score for a user (admin only). */
export async function fetchKycRiskScoreRemote(userId: string): Promise<RiskScoreResult | null> {
  if (!useSupabaseRemoteData) return null;
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("kyc_risk_score", { p_user: userId });
  if (error) {
    console.warn("[remoteData] kyc_risk_score:", error.message);
    return null;
  }
  const rows = data as Array<Record<string, unknown>> | null;
  const r = rows?.[0];
  if (!r) return null;
  return {
    scoreLabel: r.score_label as "low" | "medium" | "high",
    scoreNumeric: Number(r.score_numeric ?? 0),
    signals: (r.signals as Record<string, unknown>) ?? {},
  };
}

/** Increments the view counter for an active announcement (authenticated users). */
export async function incrementAnnouncementViewRemote(announcementId: string): Promise<void> {
  if (!useSupabaseRemoteData) return;
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("increment_announcement_view", { p_id: announcementId });
  if (error) {
    console.warn("[remoteData] increment_announcement_view:", error.message);
  }
}

/** Increments the dismissal counter for an announcement (authenticated users). */
export async function incrementAnnouncementDismissalRemote(announcementId: string): Promise<void> {
  if (!useSupabaseRemoteData) return;
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("increment_announcement_dismissal", { p_id: announcementId });
  if (error) {
    console.warn("[remoteData] increment_announcement_dismissal:", error.message);
  }
}

/** Updates the superAdminEmail platform setting (super-admin only). */
export async function adminSetSuperAdminEmailRemote(email: string): Promise<{ error: string | null }> {
  if (!useSupabaseRemoteData) return { error: "Remote data disabled" };
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_set_super_admin_email", { p_email: email });
  if (error) {
    console.warn("[remoteData] admin_set_super_admin_email:", error.message);
    return { error: error.message };
  }
  return { error: null };
}

export type CurrencyRatePoint = {
  rate: number;
  createdAt: string;
};

/**
 * Real USD→BDT rate history (admin only), newest first, capped to `limit`.
 * Backed by the `currency_rate_history` table populated on every exchangeRate
 * change. Returns [] when remote data is disabled or on error.
 */
export async function fetchCurrencyRateHistoryRemote(limit = 30): Promise<CurrencyRatePoint[]> {
  if (!useSupabaseRemoteData) return [];
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("currency_rate_history")
    .select("rate, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) {
    if (error) console.warn("[remoteData] currency_rate_history:", error.message);
    return [];
  }
  return (data as Array<{ rate: number | string; created_at: string }>).map((r) => ({
    rate: Number(r.rate),
    createdAt: r.created_at,
  }));
}
