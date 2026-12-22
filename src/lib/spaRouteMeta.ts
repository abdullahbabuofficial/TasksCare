import type { AuthStep } from "@/app/contexts/AppContext";
import type { UserRole } from "@/app/components/BottomNav";
import { stripBasePath } from "./siteConfig";

/** Optional non-`AuthStep` view overrides for page metadata. */
export type SpaAuthView = "forgot-password" | "not-found";

/** Shown in the browser tab — never include emails, IDs, or tokens */
export const SITE_BRAND = "TasksCare";

function brandTitle(page: string): string {
  return `${page} · ${SITE_BRAND}`;
}

/** Full pathname including Vite `BASE_URL` (e.g. GitLab Pages `/taskscare/`). */
export function buildFullPath(routePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const route = routePath.startsWith("/") ? routePath : `/${routePath}`;
  if (!cleanBase || cleanBase === "") return route || "/";
  return `${cleanBase}${route}` || "/";
}

const AUTH_META: Record<
  Exclude<AuthStep, "app">,
  { title: string; path: string }
> = {
  splash: { title: brandTitle("Welcome"), path: "/" },
  login: { title: brandTitle("Sign in"), path: "/sign-in" },
  register: { title: brandTitle("Create account"), path: "/sign-up" },
  otp: { title: brandTitle("Verify email"), path: "/verify" },
  "role-select": { title: brandTitle("Choose role"), path: "/choose-role" },
  kyc: { title: brandTitle("Complete profile"), path: "/onboarding" },
};

function userTabMeta(tab: string): { title: string; path: string } {
  const map: Record<string, { title: string; path: string }> = {
    home: { title: brandTitle("Home"), path: "/home" },
    tasks: { title: brandTitle("Tasks"), path: "/tasks" },
    "task-details": { title: brandTitle("Task"), path: "/tasks/view" },
    earnings: { title: brandTitle("Earnings"), path: "/earnings" },
    wallet: { title: brandTitle("Wallet"), path: "/wallet" },
    withdraw: { title: brandTitle("Withdraw"), path: "/withdraw" },
    referral: { title: brandTitle("Referrals"), path: "/referrals" },
    profile: { title: brandTitle("Profile"), path: "/profile" },
    notifications: { title: brandTitle("Notifications"), path: "/notifications" },
    "agent-upgrade": { title: brandTitle("Become an agent"), path: "/upgrade" },
    leaderboard: { title: brandTitle("Leaderboard"), path: "/leaderboard" },
    help: { title: brandTitle("Help"), path: "/help" },
    activity: { title: brandTitle("Activity"), path: "/activity" },
    blogs: { title: brandTitle("Blog"), path: "/blogs" },
    events: { title: brandTitle("Events"), path: "/events" },
    settings: { title: brandTitle("Settings"), path: "/settings" },
  };
  return map[tab] ?? map.home;
}

function agentTabMeta(tab: string): { title: string; path: string } {
  const map: Record<string, { title: string; path: string }> = {
    home: { title: brandTitle("Dashboard"), path: "/home" },
    deposit: { title: brandTitle("Deposit"), path: "/deposit" },
    tasks: { title: brandTitle("Tasks"), path: "/tasks" },
    "create-task": { title: brandTitle("Create task"), path: "/tasks/new" },
    reviews: { title: brandTitle("Reviews"), path: "/reviews" },
    wallet: { title: brandTitle("Wallet"), path: "/wallet" },
    reports: { title: brandTitle("Reports"), path: "/reports" },
    settings: { title: brandTitle("Settings"), path: "/settings" },
    profile: { title: brandTitle("Profile"), path: "/profile" },
    blogs: { title: brandTitle("Blog"), path: "/blogs" },
    events: { title: brandTitle("Events"), path: "/events" },
  };
  return map[tab] ?? map.home;
}

function adminTabMeta(tab: string): { title: string; path: string } {
  const map: Record<string, { title: string; path: string }> = {
    home: { title: brandTitle("Admin"), path: "/" },
    users: { title: brandTitle("Users"), path: "/users" },
    agents: { title: brandTitle("Agents"), path: "/agents" },
    tasks: { title: brandTitle("Tasks"), path: "/tasks" },
    submissions: { title: brandTitle("Submissions"), path: "/submissions" },
    deposits: { title: brandTitle("Deposits"), path: "/deposits" },
    withdrawals: { title: brandTitle("Withdrawals"), path: "/withdrawals" },
    transactions: { title: brandTitle("Transactions"), path: "/transactions" },
    referrals: { title: brandTitle("Referrals"), path: "/referrals" },
    fraud: { title: brandTitle("Fraud"), path: "/fraud" },
    currency: { title: brandTitle("Currency"), path: "/currency" },
    settings: { title: brandTitle("Settings"), path: "/settings" },
    "role-access": { title: brandTitle("Role access"), path: "/permissions" },
    money: { title: brandTitle("Finance"), path: "/finance" },
    more: { title: brandTitle("More"), path: "/more" },
    announcements: { title: brandTitle("Announcements"), path: "/announcements" },
    "wallet-adjust": { title: brandTitle("Wallet adjust"), path: "/wallet-adjust" },
    "kyc-review": { title: brandTitle("KYC review"), path: "/kyc-review" },
    broadcast: { title: brandTitle("Broadcast"), path: "/broadcast" },
    reports: { title: brandTitle("Reports"), path: "/reports" },
    "system-logs": { title: brandTitle("System logs"), path: "/system-logs" },
    post: { title: brandTitle("Blog Posts"), path: "/post" },
    events: { title: brandTitle("Events"), path: "/events" },
    support: { title: brandTitle("Support desk"), path: "/support" },
    mailbox: { title: brandTitle("Mailbox"), path: "/mailbox" },
    "create-task": { title: brandTitle("Create task"), path: "/tasks/new" },
  };
  return map[tab] ?? map.home;
}

export function resolveSpaRouteMeta(
  authStep: AuthStep,
  role: UserRole,
  activeTab: string,
  authView?: SpaAuthView,
): { title: string; path: string; description: string } {
  if (authView === "forgot-password") {
    return {
      title: brandTitle("Reset password"),
      path: "/forgot-password",
      description: "Reset your TasksCare account password securely.",
    };
  }

  if (authView === "not-found") {
    return {
      title: brandTitle("Page not found"),
      path: typeof window !== "undefined" ? stripBasePath(window.location.pathname) : "/404",
      description: "The requested TasksCare page could not be found.",
    };
  }

  if (authStep !== "app") {
    const m = AUTH_META[authStep];
    return {
      ...m,
      description: "Earn rewards with TasksCare — tasks, wallet, and referrals.",
    };
  }

  let inner: { title: string; path: string };
  if (role === "user") inner = userTabMeta(activeTab);
  else if (role === "agent") inner = agentTabMeta(activeTab);
  else inner = adminTabMeta(activeTab);

  return {
    title: inner.title,
    path: inner.path,
    description: "TasksCare — microtask earning platform.",
  };
}
