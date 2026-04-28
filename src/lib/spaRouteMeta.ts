import type { AuthStep } from "@/app/contexts/AppContext";
import type { UserRole } from "@/app/components/BottomNav";

/** Shown in the browser tab — never include emails, IDs, or tokens */
export const SITE_BRAND = "TaskCare";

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
  };
  return map[tab] ?? map.home;
}

function adminTabMeta(tab: string): { title: string; path: string } {
  const map: Record<string, { title: string; path: string }> = {
    home: { title: brandTitle("Admin"), path: "/admin" },
    users: { title: brandTitle("Users"), path: "/admin/users" },
    agents: { title: brandTitle("Agents"), path: "/admin/agents" },
    tasks: { title: brandTitle("Tasks"), path: "/admin/tasks" },
    submissions: { title: brandTitle("Submissions"), path: "/admin/submissions" },
    deposits: { title: brandTitle("Deposits"), path: "/admin/deposits" },
    withdrawals: { title: brandTitle("Withdrawals"), path: "/admin/withdrawals" },
    transactions: { title: brandTitle("Transactions"), path: "/admin/transactions" },
    referrals: { title: brandTitle("Referrals"), path: "/admin/referrals" },
    fraud: { title: brandTitle("Fraud"), path: "/admin/fraud" },
    currency: { title: brandTitle("Currency"), path: "/admin/currency" },
    settings: { title: brandTitle("Settings"), path: "/admin/settings" },
    "role-access": { title: brandTitle("Role access"), path: "/admin/access" },
    money: { title: brandTitle("Finance"), path: "/admin/finance" },
    more: { title: brandTitle("More"), path: "/admin/more" },
    announcements: { title: brandTitle("Announcements"), path: "/admin/announcements" },
    "wallet-adjust": { title: brandTitle("Wallet adjust"), path: "/admin/wallets" },
    "kyc-review": { title: brandTitle("KYC review"), path: "/admin/kyc" },
    broadcast: { title: brandTitle("Broadcast"), path: "/admin/broadcast" },
    reports: { title: brandTitle("Reports"), path: "/admin/reports" },
    "system-logs": { title: brandTitle("System logs"), path: "/admin/logs" },
    "supabase-todo": { title: brandTitle("Checklist"), path: "/admin/checklist" },
  };
  return map[tab] ?? map.home;
}

export function resolveSpaRouteMeta(
  authStep: AuthStep,
  role: UserRole,
  activeTab: string,
): { title: string; path: string; description: string } {
  if (authStep !== "app") {
    const m = AUTH_META[authStep];
    return {
      ...m,
      description: "Earn rewards with TaskCare — tasks, wallet, and referrals.",
    };
  }

  let inner: { title: string; path: string };
  if (role === "user") inner = userTabMeta(activeTab);
  else if (role === "agent") inner = agentTabMeta(activeTab);
  else inner = adminTabMeta(activeTab);

  return {
    ...inner,
    description: "TaskCare — micro-task earning platform.",
  };
}
