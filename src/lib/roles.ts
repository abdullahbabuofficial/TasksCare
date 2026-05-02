/**
 * Role helpers — single source of truth for how the three TasksCare DB roles
 * (`user`, `agent`, `admin`) are displayed in the UI.
 *
 * Background: the database column is `profiles.role text check (role in
 * ('user','agent','admin'))`, but the product calls a `role='user'` account a
 * "Worker". Several UI surfaces (header profile dropdown, sidebars) used to
 * render the raw DB string, which surfaced as the literal word "user" and
 * confused real users — particularly because the rest of the app (register
 * flow, marketing copy) consistently says "Worker". Centralising the mapping
 * here keeps every surface consistent.
 */

export type AppRole = "user" | "agent" | "admin";

const ROLE_LABELS: Record<AppRole, string> = {
  user: "Worker",
  agent: "Agent",
  admin: "Admin",
};

/** Friendly title-cased label for a role (e.g. "Worker", "Agent", "Admin"). */
export function roleLabel(role: AppRole | string | undefined | null): string {
  if (!role) return "Worker";
  return ROLE_LABELS[role as AppRole] ?? "Worker";
}
