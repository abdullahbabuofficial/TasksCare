import { getSupabaseBrowserClient } from "./supabaseClient";

export async function submitBlogSubscriptionRemote(email: string): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("submit_blog_subscription", {
    p_email: normalizedEmail,
  });

  if (error) {
    const message = (error.message ?? "").toLowerCase();
    if (message.includes("invalid_email")) {
      throw new Error("Please enter a valid email address.");
    }
    if (message.includes("subscription_rate_limited")) {
      throw new Error("Too many subscription attempts. Please try again in a few minutes.");
    }
    throw new Error(error.message);
  }

  if (typeof data !== "string") {
    throw new Error("Subscription could not be saved.");
  }
  return data;
}
