import { getSupabaseBrowserClient } from "./supabaseClient";

const GENERIC_NEWSLETTER_ERROR =
  "Could not subscribe right now. Please try again shortly.";

export async function submitBlogSubscriptionRemote(email: string): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("submit_blog_subscription", {
    p_email: normalizedEmail,
  });

  if (error) {
    const message = (error.message ?? "").toLowerCase();
    const pgCode = (error as { code?: string }).code ?? "";
    if (
      message.includes("invalid_email") ||
      message.includes("blog_subscribers_email_check") ||
      pgCode === "23514" ||
      pgCode === "22001"
    ) {
      throw new Error("Please enter a valid email address.");
    }
    if (message.includes("subscription_rate_limited")) {
      throw new Error("Too many subscription attempts. Please try again in a few minutes.");
    }
    console.error("[newsletterApi] submit_blog_subscription failed:", error);
    throw new Error(GENERIC_NEWSLETTER_ERROR);
  }

  if (typeof data !== "string") {
    console.error("[newsletterApi] submit_blog_subscription returned unexpected payload:", data);
    throw new Error(GENERIC_NEWSLETTER_ERROR);
  }
  return data;
}
