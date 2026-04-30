import { useState, useEffect } from "react";
import {
  ClipboardList, X, CheckCircle2, Circle, ChevronDown, ChevronRight,
  RotateCcw, Trophy, Bug, Zap, Database, Layout, Sparkles, Shield, Layers,
} from "lucide-react";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { ScrollArea } from "./ui/scroll-area";
import { cn } from "@/lib/utils";

type Severity = "critical" | "high" | "medium" | "low";
type Phase = 1 | 2 | 3 | 4 | 5 | 6 | 7;
type FilterType = "all" | "todo" | "done";

interface AuditTodo {
  id: number;
  phase: Phase;
  severity: Severity;
  file: string;
  desc: string;
  category: string;
}

const PHASE_META: Record<Phase, { label: string; icon: React.ReactNode; color: string; bg: string }> = {
  1: { label: "Critical Bugs", icon: <Bug className="size-3.5" />, color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800" },
  2: { label: "Non-functional Buttons", icon: <Zap className="size-3.5" />, color: "text-orange-600 dark:text-orange-400", bg: "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800" },
  3: { label: "Hardcoded Data", icon: <Database className="size-3.5" />, color: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-50 dark:bg-yellow-950/40 border-yellow-200 dark:border-yellow-800" },
  4: { label: "Missing Features", icon: <Layout className="size-3.5" />, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800" },
  5: { label: "UX & Code Quality", icon: <Sparkles className="size-3.5" />, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800" },
  6: { label: "Code Health (Round 2)", icon: <Shield className="size-3.5" />, color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800" },
  7: { label: "Design & Features (Round 3)", icon: <Layers className="size-3.5" />, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800" },
};

const SEVERITY_DOT: Record<Severity, string> = {
  critical: "bg-red-500",
  high: "bg-orange-500",
  medium: "bg-yellow-500",
  low: "bg-emerald-500",
};

const SEVERITY_BADGE: Record<Severity, string> = {
  critical: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 border-red-200 dark:border-red-800",
  high: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300 border-orange-200 dark:border-orange-800",
  medium: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800",
  low: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
};

const TODOS: AuditTodo[] = [
  // ─── Phase 1: Critical Bugs ───
  { id: 1,  phase: 1, severity: "critical", file: "AdminSubmissions.tsx",      desc: "Pending tab shows ALL submissions — missing status==='pending' filter",           category: "Bug" },
  { id: 2,  phase: 1, severity: "critical", file: "AdminDeposits.tsx",          desc: "Pending tab shows ALL deposits — missing status==='pending' filter",              category: "Bug" },
  { id: 3,  phase: 1, severity: "critical", file: "AdminTasks.tsx",             desc: "searchQuery state defined but never applied to filter tasks list",                category: "Bug" },
  { id: 4,  phase: 1, severity: "critical", file: "AgentTaskList.tsx",          desc: "Shows ALL tasks instead of agent's own — missing t.createdBy === user.id filter", category: "Bug" },
  { id: 5,  phase: 1, severity: "critical", file: "TaskDetails.tsx",            desc: "taskId prop ignored — always shows hardcoded task regardless of which was clicked", category: "Bug" },
  { id: 6,  phase: 1, severity: "critical", file: "AdminRoleAccess.tsx",        desc: "React Fragment in categories.map() has no key prop — React reconciliation error",  category: "Bug" },
  // ─── Phase 2: Non-functional Buttons ───
  { id: 7,  phase: 2, severity: "high",     file: "AdminUsers.tsx",             desc: "Suspend User uses window.confirm() → replace with AlertDialog",                 category: "UX"  },
  { id: 8,  phase: 2, severity: "high",     file: "AdminAgents.tsx",            desc: "Suspend Agent uses window.confirm() → replace with AlertDialog",                category: "UX"  },
  { id: 9,  phase: 2, severity: "high",     file: "AdminTasks.tsx",             desc: "Reject Task uses window.confirm() → replace with AlertDialog",                  category: "UX"  },
  { id: 10, phase: 2, severity: "high",     file: "AdminSubmissions.tsx",       desc: "Bulk Reject uses window.confirm() → replace with AlertDialog",                  category: "UX"  },
  { id: 11, phase: 2, severity: "high",     file: "AdminReferrals.tsx",         desc: "Reset commissions uses window.confirm() → replace with AlertDialog",            category: "UX"  },
  { id: 12, phase: 2, severity: "high",     file: "AgentTaskList.tsx",          desc: "Delete Task uses window.confirm() → replace with AlertDialog",                  category: "UX"  },
  { id: 13, phase: 2, severity: "high",     file: "UserNotifications.tsx",      desc: "Clear All notifications uses window.confirm() → replace with AlertDialog",      category: "UX"  },
  { id: 14, phase: 2, severity: "high",     file: "AgentTaskList.tsx",          desc: "Active tab dropdown View Details / Edit have no onClick handlers — dead buttons", category: "Bug" },
  { id: 15, phase: 2, severity: "high",     file: "AgentWallet.tsx",            desc: "Export button has no onClick handler — completely non-functional",               category: "Bug" },
  { id: 16, phase: 2, severity: "high",     file: "AgentReports.tsx",           desc: "Calendar filter & Export buttons have no onClick handlers",                     category: "Bug" },
  { id: 17, phase: 2, severity: "high",     file: "AdminFraud.tsx",             desc: "Investigate and Ban Users buttons are non-functional (no state / no handlers)", category: "Bug" },
  { id: 18, phase: 2, severity: "high",     file: "AdminCurrency.tsx",          desc: "EUR/GBP currency Switches have no onChange — toggling them does nothing",        category: "Bug" },
  // ─── Phase 3: Hardcoded Data ───
  { id: 19, phase: 3, severity: "medium",   file: "AdminAgents.tsx",            desc: "'8 active' task count hardcoded for ALL agents — must calculate from mockTasks", category: "Data" },
  { id: 20, phase: 3, severity: "medium",   file: "AdminTransactions.tsx",      desc: "Summary stat cards show static $18,400 / $1,500 etc. — not from mockTransactions", category: "Data" },
  { id: 21, phase: 3, severity: "medium",   file: "AgentWallet.tsx",            desc: "Total Deposits ($1,500) & Task Spending ($245.50) hardcoded strings",           category: "Data" },
  { id: 22, phase: 3, severity: "medium",   file: "AgentDeposit.tsx",           desc: "Recent deposits ignore currency toggle — always shows USD amounts",             category: "Data" },
  { id: 23, phase: 3, severity: "medium",   file: "AgentReports.tsx",           desc: "All StatCard values hardcoded ($245.50, 8, 342, 8) — not computed from data",   category: "Data" },
  { id: 24, phase: 3, severity: "medium",   file: "AdminReferrals.tsx",         desc: "Commission inputs use defaultValue (uncontrolled) — Save ignores current values", category: "Data" },
  { id: 25, phase: 3, severity: "medium",   file: "AdminFraud.tsx",             desc: "Resolved count shows hardcoded 12 but only 1 resolved item in fraudAlerts[]",  category: "Data" },
  { id: 26, phase: 3, severity: "medium",   file: "AdminHome.tsx",              desc: "Platform growth chart data defined + imported but chart NEVER rendered in JSX",  category: "Missing" },
  // ─── Phase 4: Missing Features ───
  { id: 27, phase: 4, severity: "medium",   file: "AppContext + TaskDetails",   desc: "Add selectedTaskId to context so TaskDetails shows the clicked task (not hardcoded)", category: "Feature" },
  { id: 28, phase: 4, severity: "medium",   file: "AgentWallet.tsx",            desc: "Spending tab shows only placeholder text — add task spending transactions",     category: "Feature" },
  { id: 29, phase: 4, severity: "medium",   file: "AdminWithdrawals.tsx",       desc: "Approved/Processing/Completed tabs empty — add mock withdrawal history data",   category: "Feature" },
  { id: 30, phase: 4, severity: "medium",   file: "AgentTaskList.tsx",          desc: "No filter/search capability — add status+type filter drawer like UserTasks",    category: "Feature" },
  { id: 31, phase: 4, severity: "medium",   file: "AdminHome.tsx",              desc: "Recent Activity uses key={idx} (array index) — replace with transaction.id",   category: "Bug" },
  // ─── Phase 5: UX & Polish ───
  { id: 32, phase: 5, severity: "low",      file: "BottomNav.tsx",              desc: "User Earnings page missing from mobile bottom nav — only reachable on desktop sidebar", category: "Nav" },
  { id: 33, phase: 5, severity: "low",      file: "App.tsx",                    desc: "Admin mobile 'Money' tab routes to Deposits only — should include Withdrawals",  category: "Nav" },
  { id: 34, phase: 5, severity: "low",      file: "WalletCard.tsx",             desc: "grid-cols-3 always used — breaks layout when only 1-2 balance types are shown", category: "UX" },
  { id: 35, phase: 5, severity: "low",      file: "Multiple pages",             desc: "Tab counts hardcoded ('Pending (2)') — should compute from filtered data length", category: "Data" },
  { id: 36, phase: 5, severity: "low",      file: "NotificationDropdown.tsx",   desc: "Notifications duplicated — mark-as-read in dropdown doesn't sync to full page", category: "State" },
  { id: 37, phase: 5, severity: "low",      file: "DesktopSidebar + Mobile",    desc: "Nav config arrays duplicated in both sidebar files — extract to shared constant", category: "Code" },
  { id: 38, phase: 5, severity: "low",      file: "AdminSettings + Currency",   desc: "Currency rate settings exist on two pages with no shared state between them",    category: "Data" },
  { id: 39, phase: 5, severity: "low",      file: "CreateTask.tsx",             desc: "Budget preview always shows BDT label regardless of selected display currency",  category: "UX" },
  { id: 40, phase: 5, severity: "low",      file: "AgentDeposit.tsx",           desc: "No minimum deposit validation — should enforce $10 minimum with error message", category: "UX" },
  { id: 41, phase: 5, severity: "low",      file: "AdminAgents.tsx",            desc: "Upgrade request cards show hardcoded names (Nazmul/Arafat) — not real user data", category: "Data" },
  { id: 42, phase: 5, severity: "low",      file: "AgentTaskList.tsx",          desc: "user not destructured from useApp() — needed for createdBy agent filter to work", category: "Bug" },
  { id: 43, phase: 5, severity: "low",      file: "AdminFraud.tsx",             desc: "Investigating tab cases have no Resolve/Dismiss action buttons — incomplete UI", category: "Feature" },
  { id: 44, phase: 5, severity: "low",      file: "AdminSettings.tsx",          desc: "All setting inputs uncontrolled (defaultValue) — Reset/Save have no effect",    category: "State" },
  { id: 45, phase: 5, severity: "low",      file: "App.tsx",                    desc: "Auth pages (Login/Register/KYC) exist but are NEVER rendered — no routing",    category: "Feature" },
  // ─── Phase 6: Code Health (Round 2 Audit) ───
  { id: 46, phase: 6, severity: "medium",   file: "AdminDeposits.tsx",          desc: "`.catch(console.error)` in useEffect — swallowed silently; replaced with empty catch", category: "Code" },
  { id: 47, phase: 6, severity: "medium",   file: "AdminWithdrawals.tsx",       desc: "`.catch(console.error)` in useEffect — swallowed silently; replaced with empty catch", category: "Code" },
  { id: 48, phase: 6, severity: "medium",   file: "AdminKYCReview.tsx",         desc: "`.catch(console.error)` in useEffect — swallowed silently; replaced with empty catch", category: "Code" },
  { id: 49, phase: 6, severity: "low",      file: "AdminSubmissions.tsx",       desc: "`_unused = isLoading` workaround suppressing lint — replaced with real loading UI",  category: "Code" },
  { id: 50, phase: 6, severity: "medium",   file: "AdminFraud.tsx",             desc: "Fraud rules list used array index as React key — replaced with rule.rule string",  category: "Code" },
  { id: 51, phase: 6, severity: "medium",   file: "AdminReferrals.tsx",         desc: "Top referrers list used array index as React key — replaced with referrer.name",   category: "Code" },
  { id: 52, phase: 6, severity: "medium",   file: "AdminCurrency.tsx",          desc: "Supported currencies list used array index as React key — replaced with currency.code", category: "Code" },
  { id: 53, phase: 6, severity: "medium",   file: "AdminRoleAccess.tsx",        desc: "Role cards used array index as React key — replaced with role.name",               category: "Code" },
  { id: 54, phase: 6, severity: "high",     file: "NotificationDropdown.tsx",   desc: "Bell icon button missing aria-label — added aria-label='Notifications' for a11y",  category: "A11y" },
  { id: 55, phase: 6, severity: "medium",   file: "NotificationDropdown.tsx",   desc: "typeIconMap typed as `typeof Briefcase` — fixed to use proper `LucideIcon` type",  category: "Types" },
  { id: 56, phase: 6, severity: "high",     file: "mutationApi.ts",             desc: "submitTaskSubmissionRemote had wrong role check (agent-only) and wrong error messages — fixed to allow user/agent/admin", category: "Logic" },
  // ─── Phase 7: Design Audit & Missing Features (Round 3 Audit) ───
  { id: 57, phase: 7, severity: "high",     file: "TransactionItem.tsx",         desc: "Refund type showed as negative (−) — added 'refund' to isPositive condition so it shows as income", category: "Bug" },
  { id: 58, phase: 7, severity: "medium",   file: "OTPVerification.tsx",         desc: "phone undefined in toast: `phone ${phone}` → 'phone undefined'; replaced with safe targetLabel fallback", category: "Bug" },
  { id: 59, phase: 7, severity: "medium",   file: "AdminDeposits.tsx",           desc: "Raw Tailwind colors text-pink-500/orange-500/blue-500 for payment method icons → replaced with design tokens", category: "Design" },
  { id: 60, phase: 7, severity: "high",     file: "AdminUsers.tsx",              desc: "Table tbody and mobile cards showed blank when filter returns 0 users — added empty-state rows", category: "UX" },
  { id: 61, phase: 7, severity: "high",     file: "AdminAgents.tsx",             desc: "Table tbody and mobile cards showed blank when filter returns 0 agents — added empty-state rows", category: "UX" },
  { id: 62, phase: 7, severity: "low",      file: "AdminBlogPosts.tsx",          desc: "Blog post title had no line-clamp — overflows card on long titles; added line-clamp-2", category: "Design" },
  { id: 63, phase: 7, severity: "medium",   file: "AdminReferrals.tsx",          desc: "Top Referrers section showed nothing when list is empty — added 'No referrers yet' empty state", category: "UX" },
  // ─── Phase 7: Remaining Design Issues (tracked, not yet fixed) ───
  { id: 64, phase: 7, severity: "medium",   file: "UserTasks.tsx",               desc: "Shows plain 'Loading…' text while filtering — should use LoadingSkeletons component", category: "UX" },
  { id: 65, phase: 7, severity: "medium",   file: "UserEarnings.tsx",            desc: "Empty state uses raw <p> text — should use EmptyState component for consistency", category: "UX" },
  { id: 66, phase: 7, severity: "medium",   file: "AdminKYCReview.tsx",          desc: "No loading skeleton while fetching KYC applications — page appears blank during load", category: "UX" },
  { id: 67, phase: 7, severity: "medium",   file: "AdminFraud.tsx",              desc: "No loading skeleton while fetching flagged submissions — page appears blank during load", category: "UX" },
  { id: 68, phase: 7, severity: "medium",   file: "AdminSettings.tsx",           desc: "No loading skeleton while loading platform settings", category: "UX" },
  { id: 69, phase: 7, severity: "medium",   file: "AgentReviews.tsx",            desc: "Submissions fetch has no loading skeleton — page appears blank until data loads", category: "UX" },
  { id: 70, phase: 7, severity: "low",      file: "AgentHome.tsx",               desc: "Stats grid missing md:grid-cols-2 — jumps from 1-col to 4-col without tablet step", category: "Design" },
  { id: 71, phase: 7, severity: "low",      file: "AgentTaskList.tsx",           desc: "Card flex items missing min-w-0 — long task titles can overflow card on small screens", category: "Design" },
  { id: 72, phase: 7, severity: "medium",   file: "LoadingSkeletons.tsx",        desc: "Only 5 skeleton types — missing: Leaderboard row, Notification item, Blog card, User profile", category: "Code" },
  { id: 73, phase: 7, severity: "medium",   file: "TopBar.tsx",                  desc: "Search button calls onSearchClick but no search UI is rendered inside — button is decorative", category: "Feature" },
  { id: 74, phase: 7, severity: "low",      file: "UploadProof.tsx",             desc: "Hard-coded 'Upload Screenshot' title used for KYC documents — should accept a title prop", category: "UX" },
  { id: 75, phase: 7, severity: "low",      file: "AnnouncementBanner.tsx",      desc: "No role-based filtering — agent/admin-targeted announcements show to all users", category: "Feature" },
  { id: 76, phase: 7, severity: "low",      file: "navSections.ts",              desc: "User 'profile' in desktop nav but missing from BottomNav.userNavItems — mobile/desktop diverge", category: "Nav" },
  // ─── Phase 7: Missing Pages / Features (tracked for future work) ───
  { id: 77, phase: 7, severity: "high",     file: "App.tsx + AdminUsers/AgentsTasks", desc: "No pagination on admin list pages — all rows shown; will lag/crash with real data at scale", category: "Feature" },
  { id: 78, phase: 7, severity: "medium",   file: "TaskDetails.tsx",             desc: "No submission receipt/confirmation page after user submits task proof — only toast shown", category: "Feature" },
  { id: 79, phase: 7, severity: "medium",   file: "UserActivity.tsx",            desc: "Task submission status changes not reflected in activity feed", category: "Feature" },
  { id: 80, phase: 7, severity: "low",      file: "Missing page",                desc: "No Agent Public Profile page — users can't evaluate agent quality before accepting tasks", category: "Feature" },
  { id: 81, phase: 7, severity: "low",      file: "Missing page",                desc: "No Withdrawal Success Confirmation page — user gets toast only; no receipt with TX ID", category: "Feature" },
  { id: 82, phase: 7, severity: "low",      file: "OTPVerification.tsx",         desc: "No UI to change email/phone if user entered wrong address during registration", category: "UX" },
];

const PHASES: Phase[] = [1, 2, 3, 4, 5, 6, 7];

const STORAGE_KEY = "earntask_audit_done";

export function AuditTracker() {
  const [open, setOpen] = useState(false);
  const [doneIds, setDoneIds] = useState<Set<number>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? new Set<number>(JSON.parse(stored)) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });
  const [filter, setFilter] = useState<FilterType>("all");
  const [collapsedPhases, setCollapsedPhases] = useState<Set<Phase>>(new Set());
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...doneIds]));
  }, [doneIds]);

  const toggleDone = (id: number) => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePhase = (phase: Phase) => {
    setCollapsedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phase)) next.delete(phase);
      else next.add(phase);
      return next;
    });
  };

  const resetAll = () => {
    setDoneIds(new Set());
    localStorage.removeItem(STORAGE_KEY);
  };

  const getFiltered = (phase: Phase) => {
    return TODOS.filter((t) => {
      if (t.phase !== phase) return false;
      if (severityFilter !== "all" && t.severity !== severityFilter) return false;
      if (filter === "done" && !doneIds.has(t.id)) return false;
      if (filter === "todo" && doneIds.has(t.id)) return false;
      return true;
    });
  };

  const totalDone = doneIds.size;
  const totalAll = TODOS.length;
  const pct = Math.round((totalDone / totalAll) * 100);

  const isAllDone = totalDone === totalAll;

  return (
    <>
      {/* Floating Toggle Button */}
      <button
        onClick={() => setOpen((p) => !p)}
        className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border bg-card px-3 py-2 shadow-lg transition-all hover:shadow-xl md:bottom-4"
        title="Open Audit Tracker"
      >
        <ClipboardList className="size-4 text-primary" />
        <span className="text-xs font-medium">
          {totalDone}/{totalAll}
        </span>
        <div className="size-2 rounded-full bg-muted overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all", isAllDone ? "bg-success" : "bg-primary")}
            style={{ width: `${pct}%` }}
          />
        </div>
      </button>

      {/* Panel Overlay */}
      {open && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div className="flex-1" onClick={() => setOpen(false)} />

          {/* Panel */}
          <div className="flex h-full w-full max-w-md flex-col border-l bg-card shadow-2xl">
            {/* Header */}
            <div className="flex-shrink-0 border-b bg-gradient-to-r from-primary/10 to-secondary/10 px-4 pt-4 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <ClipboardList className="size-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-sm leading-tight">Audit Tracker</h2>
                    <p className="text-xs text-muted-foreground">TasksCare — 45 Issues</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={resetAll}
                    className="flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted transition-colors"
                    title="Reset all checkboxes"
                  >
                    <RotateCcw className="size-3" />
                    Reset
                  </button>
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => setOpen(false)}>
                    <X className="size-4" />
                  </Button>
                </div>
              </div>

              {/* Overall Progress */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-muted-foreground">Overall Progress</span>
                  <span className={cn("font-semibold", isAllDone ? "text-success" : "text-primary")}>
                    {totalDone}/{totalAll} — {pct}%
                  </span>
                </div>
                <Progress value={pct} className="h-2" />
                {isAllDone && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-success">
                    <Trophy className="size-3.5" />
                    All 45 issues resolved! 🎉
                  </div>
                )}
              </div>

              {/* Filters */}
              <div className="mt-3 flex items-center gap-2">
                <div className="flex rounded-lg border bg-muted/50 p-0.5">
                  {(["all", "todo", "done"] as FilterType[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={cn(
                        "rounded px-2.5 py-1 text-xs font-medium capitalize transition-all",
                        filter === f
                          ? "bg-card shadow text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {f === "all" ? `All (${TODOS.length})` : f === "done" ? `Done (${totalDone})` : `Todo (${totalAll - totalDone})`}
                    </button>
                  ))}
                </div>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as Severity | "all")}
                  className="rounded-lg border bg-muted/50 px-2 py-1 text-xs text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="all">All severity</option>
                  <option value="critical">🔴 Critical</option>
                  <option value="high">🟠 High</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="low">🟢 Low</option>
                </select>
              </div>
            </div>

            {/* Body */}
            <ScrollArea className="flex-1">
              <div className="space-y-1 p-3">
                {PHASES.map((phase) => {
                  const meta = PHASE_META[phase];
                  const allPhaseItems = TODOS.filter((t) => t.phase === phase);
                  const filteredItems = getFiltered(phase);
                  const phaseDone = allPhaseItems.filter((t) => doneIds.has(t.id)).length;
                  const phasePct = Math.round((phaseDone / allPhaseItems.length) * 100);
                  const isCollapsed = collapsedPhases.has(phase);

                  if (filteredItems.length === 0 && filter !== "all") return null;

                  return (
                    <div key={phase} className={cn("rounded-xl border mb-2", meta.bg)}>
                      {/* Phase Header */}
                      <button
                        onClick={() => togglePhase(phase)}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5"
                      >
                        <div className={cn("flex items-center gap-1.5 font-medium text-xs", meta.color)}>
                          {meta.icon}
                          Phase {phase} — {meta.label}
                        </div>
                        <div className="flex-1" />
                        <span className="text-xs text-muted-foreground mr-1">
                          {phaseDone}/{allPhaseItems.length}
                        </span>
                        <div className="w-12">
                          <Progress value={phasePct} className="h-1" />
                        </div>
                        {isCollapsed ? (
                          <ChevronRight className="size-3.5 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-3.5 text-muted-foreground" />
                        )}
                      </button>

                      {/* Phase Items */}
                      {!isCollapsed && filteredItems.length > 0 && (
                        <div className="border-t px-2 pb-2 pt-1 space-y-1">
                          {filteredItems.map((todo) => {
                            const done = doneIds.has(todo.id);
                            return (
                              <div
                                key={todo.id}
                                onClick={() => toggleDone(todo.id)}
                                className={cn(
                                  "flex items-start gap-2.5 rounded-lg px-2 py-2 cursor-pointer transition-all",
                                  done
                                    ? "opacity-50 bg-black/5 dark:bg-white/5"
                                    : "hover:bg-black/5 dark:hover:bg-white/5"
                                )}
                              >
                                {/* Checkbox */}
                                <div className="mt-0.5 flex-shrink-0">
                                  {done ? (
                                    <CheckCircle2 className="size-4 text-success" />
                                  ) : (
                                    <Circle className="size-4 text-muted-foreground" />
                                  )}
                                </div>

                                {/* Content */}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                                    <span className="text-[10px] font-mono bg-muted rounded px-1 py-0.5 text-muted-foreground border leading-tight truncate max-w-[140px]">
                                      {todo.file}
                                    </span>
                                    <span className={cn("text-[10px] rounded px-1.5 py-0.5 border font-medium leading-tight", SEVERITY_BADGE[todo.severity])}>
                                      {todo.severity}
                                    </span>
                                  </div>
                                  <p className={cn("text-xs leading-relaxed", done ? "line-through text-muted-foreground" : "text-foreground")}>
                                    <span className="font-medium text-muted-foreground mr-1">#{todo.id}</span>
                                    {todo.desc}
                                  </p>
                                </div>

                                {/* Severity dot */}
                                <div className={cn("size-1.5 rounded-full flex-shrink-0 mt-1.5", SEVERITY_DOT[todo.severity])} />
                              </div>
                            );
                          })}
                          {filteredItems.length === 0 && (
                            <p className="py-2 text-center text-xs text-muted-foreground">
                              No items match current filter
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mx-3 mb-4 rounded-xl border bg-muted/30 p-3">
                <p className="text-xs font-medium mb-2 text-muted-foreground">Severity Legend</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["critical", "high", "medium", "low"] as Severity[]).map((s) => (
                    <div key={s} className="flex items-center gap-1.5">
                      <div className={cn("size-2 rounded-full", SEVERITY_DOT[s])} />
                      <span className="text-xs text-muted-foreground capitalize">{s}</span>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollArea>
          </div>
        </div>
      )}
    </>
  );
}
