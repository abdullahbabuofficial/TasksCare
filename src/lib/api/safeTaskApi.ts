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
 * and writes an audit log row in one transaction.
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

  if (rpcError) throw new Error(rpcError.message);
  throw new Error("Task creation did not return an id.");
}
