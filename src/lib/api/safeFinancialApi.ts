import { getSupabaseBrowserClient } from "./supabaseClient";
import type { Transaction } from "@/lib/models";
import { mapTransactionRow, type TransactionRow } from "./mappers";

export interface WithdrawalPayload {
  amount_usd: number;
  method: string;
  account_number: string;
  account_name: string;
  note?: string;
}

/**
 * Production-safe withdrawal request.
 * Balance reservation is performed by `request_withdrawal_atomic` in the database.
 */
export async function submitWithdrawalRemote(payload: WithdrawalPayload): Promise<Transaction> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data: profile, error: profileError } = await sb
    .from("profiles")
    .select("status, withdrawals_disabled")
    .eq("id", userId)
    .single();

  if (profileError) throw new Error(profileError.message);
  if (profile?.status === "suspended") throw new Error("Your account is suspended.");
  if (profile?.withdrawals_disabled) throw new Error("Withdrawals are disabled for this account.");

  const { data: txId, error: rpcError } = await sb.rpc("request_withdrawal_atomic", {
    p_user: userId,
    p_amount: payload.amount_usd,
    p_method: payload.method,
    p_account_number: payload.account_number,
    p_account_name: payload.account_name,
    p_note: payload.note ?? null,
  });

  if (rpcError) throw new Error(rpcError.message);

  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("id", txId as string)
    .single();

  if (error) throw new Error(error.message);
  return mapTransactionRow(data as TransactionRow);
}

/**
 * Production-safe deposit approval.
 * Wallet credit and transaction approval are atomic in the database.
 */
export async function approveDepositRemote(
  transactionId: string,
  _userId?: string,
  _amountUsd?: number,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_deposit_atomic", { p_tx: transactionId });
  if (error) throw new Error(error.message);
}

export async function approveWithdrawalRemote(transactionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_withdrawal_atomic", { p_tx: transactionId });
  if (error) throw new Error(error.message);
}

export async function rejectWithdrawalRemote(transactionId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("reject_withdrawal_atomic", {
    p_tx: transactionId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}
