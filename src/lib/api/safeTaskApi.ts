import { getSupabaseBrowserClient } from "./supabaseClient";
import type { Task } from "@/lib/models";
import { mapTaskRow, type TaskRow } from "./mappers";

export interface CreateTaskPayload {
  title: string;
  type: string;
  description: string;
  reward_usd: number;
  difficulty: string;
  slots_available: number;
  total_slots: number;
  requirements: string[];
  expires_at: string | null;
}

/**
 * Race-safe task creation. Calls the `create_task_atomic` RPC which locks the
 * caller profile, validates role/budget/expiry consistently, inserts the task,
 * and writes an audit log row in one transaction. Falls back to a direct insert
 * with a non-atomic balance check if the RPC is not yet deployed (e.g. while a
 * migration is still pending in production).
 */
export async function createTaskRemote(payload: CreateTaskPayload): Promise<Task> {
  const sb = getSupabaseBrowserClient();

  const { data: rpcId, error: rpcError } = await sb.rpc("create_task_atomic", {
    p_title: payload.title,
    p_type: payload.type,
    p_description: payload.description,
    p_reward_usd: payload.reward_usd,
    p_difficulty: payload.difficulty,
    p_total_slots: payload.total_slots,
    p_requirements: payload.requirements,
    p_expires_at: payload.expires_at,
  });

  if (!rpcError && rpcId) {
    const { data, error } = await sb
      .from("tasks")
      .select("*")
      .eq("id", rpcId as string)
      .single();
    if (error) throw new Error(error.message);
    return mapTaskRow(data as TaskRow);
  }

  // RPC missing (older DB): fall through to legacy non-atomic path.
  if (rpcError && !/function .* does not exist/i.test(rpcError.message)) {
    throw new Error(rpcError.message);
  }

  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data: profile, error: profileError } = await sb
    .from("profiles")
    .select("role, status, tasks_disabled, wallet_usd")
    .eq("id", userId)
    .single();

  if (profileError) throw new Error(profileError.message);
  if (!profile) throw new Error("Profile not found");
  if (profile.status === "suspended") throw new Error("Your account is suspended.");
  if (profile.tasks_disabled) throw new Error("Task creation is disabled for this account.");
  if (!["agent", "admin"].includes(String(profile.role))) {
    throw new Error("Only agents or admins can create tasks.");
  }

  const totalBudget = Number(payload.reward_usd) * Number(payload.total_slots);
  if (String(profile.role) === "agent" && Number(profile.wallet_usd ?? 0) < totalBudget) {
    throw new Error("Insufficient agent balance to fund this task.");
  }

  const { data, error } = await sb
    .from("tasks")
    .insert([{ ...payload, created_by: userId, status: "available" }])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapTaskRow(data as TaskRow);
}
