import { getSupabaseBrowserClient } from "./supabaseClient";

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
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("submit_contact_message", {
    p_name: input.name,
    p_email: input.email,
    p_message: input.message,
  });

  if (error) {
    const code = (error.message ?? "").toLowerCase();
    if (code.includes("rate_limited_minute"))
      throw new Error("Please wait a minute before sending another message.");
    if (code.includes("rate_limited_hour"))
      throw new Error("Too many messages from this network. Try again in an hour.");
    if (code.includes("invalid_name")) throw new Error("Please enter your full name.");
    if (code.includes("invalid_email")) throw new Error("Please enter a valid email address.");
    if (code.includes("invalid_message"))
      throw new Error("Your message is too short — please add a few more details.");
    if (code.includes("message_too_long"))
      throw new Error("Message is too long. Please keep it under 4000 characters.");
    throw new Error(error.message);
  }

  return data as unknown as string;
}
