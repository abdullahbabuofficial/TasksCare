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

export async function createTaskRemote(payload: CreateTaskPayload): Promise<Task> {
  const sb = getSupabaseBrowserClient();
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
  if (!["agent", "admin", "super_admin"].includes(String(profile.role))) {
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
