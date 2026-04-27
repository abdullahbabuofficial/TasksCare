import type { Task, User } from "@/app/lib/mockData";
import { getSupabaseBrowserClient } from "./supabaseClient";
import { useSupabaseRemoteData } from "../supabase/config";
import { mapProfileToUser, mapTaskRow, type ProfileRow, type TaskRow } from "./mappers";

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
