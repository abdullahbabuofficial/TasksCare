import { getSupabaseBrowserClient } from "./supabaseClient";

const GENERIC_CONTACT_ERROR =
  "Could not send your message right now. Please try again shortly.";

/**
 * Submits a public contact-form message via the security-definer RPC
 * `submit_contact_message`. The server validates name/email/length and
 * rate-limits per IP (1/min, 5/hour). Translates well-known error codes into
 * user-friendly messages so the form can render them inline.
 */
export async function submitContactMessageRemote(input: {
  name: string;
  email: string;
  message: string;
}): Promise<string> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const message = input.message.trim();

  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("submit_contact_message", {
    p_name: name,
    p_email: email,
    p_message: message,
  });

  if (error) {
    const code = (error.message ?? "").toLowerCase();
    const pgCode = (error as { code?: string }).code ?? "";
    if (code.includes("rate_limited_minute")) {
      throw new Error("Please wait a minute before sending another message.");
    }
    if (code.includes("rate_limited_hour")) {
      throw new Error("Too many messages from this network. Try again in an hour.");
    }
    if (code.includes("invalid_name") || code.includes("contact_messages_name_check")) {
      throw new Error("Please enter your full name (2–120 characters).");
    }
    if (code.includes("invalid_email") || code.includes("contact_messages_email_check")) {
      throw new Error("Please enter a valid email address.");
    }
    if (code.includes("invalid_message")) {
      throw new Error("Your message is too short — please add a few more details.");
    }
    if (code.includes("message_too_long")) {
      throw new Error("Message is too long. Please keep it under 4000 characters.");
    }
    if (code.includes("contact_messages_message_check")) {
      throw new Error("Please enter a message between 10 and 4000 characters.");
    }
    if (pgCode === "23514" || pgCode === "22001") {
      throw new Error("Please check your name, email, and message length and try again.");
    }
    console.error("[contactApi] submit_contact_message failed:", error);
    throw new Error(GENERIC_CONTACT_ERROR);
  }

  if (typeof data !== "string") {
    console.error("[contactApi] submit_contact_message returned unexpected payload:", data);
    throw new Error(GENERIC_CONTACT_ERROR);
  }

  return data;
}
