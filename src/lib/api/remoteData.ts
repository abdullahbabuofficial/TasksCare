import type { Announcement, LeaderboardData, ReferralNode, Submission, Task, Transaction, User } from "@/lib/models";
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

/** Lists tasks from Supabase (open listing). */
export async function listTasksRemote(): Promise<Task[] | null> {
  if (!useSupabaseRemoteData) {
    return null;
  }
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.from("tasks").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) {
    console.warn("[remoteData] tasks fetch:", error.message);
    return null;
  }
  if (!data?.length) {
    return [];
  }
  return (data as TaskRow[]).map(mapTaskRow);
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
    .select("id, title, body, type, created_at, data")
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

  return (data as ProfileRow[] | null)?.map(mapProfileToUser) ?? [];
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
): Promise<Submission[] | null> {
  if (!useSupabaseRemoteData || scope === "user") {
    return null;
  }

  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select(`
      id,
      task_id,
      proof_url,
      note,
      status,
      reward_usd,
      submitted_at,
      rejection_reason,
      task:tasks(title, created_by),
      user:profiles(full_name, avatar_url)
    `)
    .order("submitted_at", { ascending: false })
    .limit(250);

  if (error) {
    console.warn("[remoteData] submissions:", error.message);
    return null;
  }

  return (data as SubmissionRow[] | null)?.map(mapSubmissionRow) ?? [];
}
