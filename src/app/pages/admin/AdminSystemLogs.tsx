import { useState, useMemo } from "react";
import {
  Activity, AlertTriangle, CheckCircle, CheckCircle2, Info, Shield, User, DollarSign,
  Briefcase, Search, Download, RefreshCw, Clock, Lock, Globe,
  X, ChevronDown, ChevronUp, XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { StatCard } from "../../components/StatCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import type { AuditLogEntry } from "@/lib/api/remoteData";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import { logAdminExportRemote } from "@/lib/api/mutationApi";

// ─── Types ────────────────────────────────────────────────────────────────────

type LogLevel = "info" | "warning" | "error" | "success" | "security";
type LogCategory = "auth" | "transaction" | "task" | "user" | "system" | "security";

interface SystemLog {
  id: string;
  level: LogLevel;
  category: LogCategory;
  actor: string;
  actorRole: "user" | "agent" | "admin" | "system";
  action: string;
  details: string;
  ip: string;
  timestamp: string;
  metadata?: Record<string, string | number>;
}

// ─── Map audit log entries to the SystemLog shape ─────────────────────────────

function mapAuditToSystemLog(entry: AuditLogEntry): SystemLog {
  const details = entry.details as Record<string, unknown>;
  const level = (["info", "warning", "error", "success", "security"].includes(String(details.level))
    ? String(details.level)
    : "info") as LogLevel;
  const category = (["auth", "transaction", "task", "user", "system", "security"].includes(String(details.category))
    ? String(details.category)
    : "system") as LogCategory;
  const actorRole = (["user", "agent", "admin"].includes(entry.actorRole)
    ? entry.actorRole
    : "system") as SystemLog["actorRole"];
  const rawMeta = details.metadata as Record<string, unknown> | undefined;
  const metadata: Record<string, string | number> | undefined = rawMeta
    ? Object.fromEntries(
        Object.entries(rawMeta).map(([k, v]) => [k, typeof v === "number" ? v : String(v)])
      )
    : undefined;
  return {
    id: entry.id,
    level,
    category,
    actor: entry.actorName,
    actorRole,
    action: entry.action,
    details: typeof details.message === "string" ? details.message : entry.action,
    ip: typeof details.ip === "string" ? details.ip : "—",
    timestamp: new Date(entry.createdAt).toLocaleString(),
    metadata,
  };
}

// ─── Empty fallback (used when there are no audit-log entries yet) ────────────

const EMPTY_LOGS: SystemLog[] = [];

// ─── Config ───────────────────────────────────────────────────────────────────

const levelConfig: Record<LogLevel, { icon: LucideIcon; label: string; color: string; bg: string; badgeClass: string }> = {
  success:  { icon: CheckCircle,   label: "Success",  color: "text-success-text",     bg: "bg-success/10",     badgeClass: "text-success-text border-success/30" },
  info:     { icon: Info,          label: "Info",     color: "text-info",             bg: "bg-info/10",        badgeClass: "text-info border-info/30" },
  warning:  { icon: AlertTriangle, label: "Warning",  color: "text-warning-text",     bg: "bg-warning/10",     badgeClass: "text-warning-text border-warning/30" },
  error:    { icon: XCircle,       label: "Error",    color: "text-destructive-text", bg: "bg-destructive/10", badgeClass: "text-destructive-text border-destructive/30" },
  security: { icon: Lock,          label: "Security", color: "text-destructive-text", bg: "bg-destructive/10", badgeClass: "text-destructive-text border-destructive/30" },
};

const categoryConfig: Record<LogCategory, { icon: LucideIcon; color: string }> = {
  auth:        { icon: Lock,       color: "text-primary" },
  transaction: { icon: DollarSign, color: "text-success-text" },
  task:        { icon: Briefcase,  color: "text-info" },
  user:        { icon: User,       color: "text-warning-text" },
  system:      { icon: Activity,   color: "text-muted-foreground" },
  security:    { icon: Shield,     color: "text-destructive-text" },
};

const roleColors: Record<string, string> = {
  user:   "bg-primary/10 text-primary",
  agent:  "bg-success/10 text-success-text",
  admin:  "bg-destructive/10 text-destructive-text",
  system: "bg-muted text-muted-foreground",
};

function getPaginationItems(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, total]);
  for (let p = Math.max(1, current - 1); p <= Math.min(total, current + 1); p++) {
    pages.add(p);
  }
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const items: Array<number | "ellipsis"> = [];
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (i > 0 && p - sorted[i - 1] > 1) {
      items.push("ellipsis");
    }
    items.push(p);
  }
  return items;
}

// ─── Log Row ──────────────────────────────────────────────────────────────────

function LogRow({ log }: { log: SystemLog }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = levelConfig[log.level];
  const catCfg = categoryConfig[log.category];
  const LevelIcon = cfg.icon;
  const CatIcon = catCfg.icon;

  return (
    <div className={`border-b last:border-0 transition-colors hover:bg-muted/30 ${log.level === "error" || log.level === "security" ? "bg-destructive/5" : ""}`}>
      <button
        type="button"
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
        onClick={() => setExpanded(!expanded)}
      >
        <div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${cfg.bg}`}>
          <LevelIcon className={`size-4 ${cfg.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words text-sm font-medium">{log.action}</p>
            <Badge variant="outline" className={`text-xs capitalize ${cfg.badgeClass}`}>{cfg.label}</Badge>
            <Badge variant="outline" className={`text-xs capitalize ${roleColors[log.actorRole]}`}>{log.actorRole}</Badge>
          </div>
          <p className="mt-0.5 break-words text-xs text-muted-foreground line-clamp-2">{log.details}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1 break-all">
              <User className="size-3 shrink-0" />{log.actor}
            </span>
            <span className="flex items-center gap-1 break-all font-mono">
              <Globe className="size-3 shrink-0" />{log.ip}
            </span>
            <span className="flex items-center gap-1 tabular-nums">
              <Clock className="size-3 shrink-0" />{log.timestamp}
            </span>
            <div className={`flex items-center gap-1 capitalize ${catCfg.color}`}>
              <CatIcon className="size-3 shrink-0" />{log.category}
            </div>
          </div>
        </div>
        <div className="ml-2 shrink-0 text-muted-foreground">
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </div>
      </button>

      {expanded && log.metadata && (
        <div className="mx-4 mb-4 rounded-lg border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Metadata</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(log.metadata).map(([key, val]) => (
              <div key={key} className="min-w-0 rounded-md bg-background p-2">
                <p className="text-xs text-muted-foreground capitalize">{key.replace(/([A-Z])/g, " $1")}</p>
                <p className="break-all font-mono text-xs font-medium">{String(val)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function AdminSystemLogs() {
  const { auditLogs, refreshData } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  // Convert audit log entries to SystemLog shape; fall back to empty EMPTY_LOGS when no remote data
  const allLogs: SystemLog[] = useMemo(
    () => (auditLogs.length > 0 ? auditLogs.map(mapAuditToSystemLog) : EMPTY_LOGS),
    [auditLogs],
  );

  const filteredLogs = useMemo(() => {
    return allLogs.filter((log) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch = !q || log.action.toLowerCase().includes(q) || log.details.toLowerCase().includes(q) || log.actor.toLowerCase().includes(q) || log.ip.includes(q);
      const matchesLevel = levelFilter === "all" || log.level === levelFilter;
      const matchesCat = categoryFilter === "all" || log.category === categoryFilter;
      const matchesActor = actorFilter === "all" || log.actorRole === actorFilter;
      return matchesSearch && matchesLevel && matchesCat && matchesActor;
    });
  }, [allLogs, searchQuery, levelFilter, categoryFilter, actorFilter]);

  const totalPages = Math.ceil(filteredLogs.length / PAGE_SIZE);
  const pagedLogs = filteredLogs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const counts = {
    all: allLogs.length,
    success: allLogs.filter((l) => l.level === "success").length,
    info: allLogs.filter((l) => l.level === "info").length,
    warning: allLogs.filter((l) => l.level === "warning").length,
    error: allLogs.filter((l) => l.level === "error").length,
    security: allLogs.filter((l) => l.level === "security").length,
  };

  const handleExport = () => {
    downloadCsv(
      datedCsvName("admin_system_logs"),
      filteredLogs.map((log) => ({
        id: log.id,
        level: log.level,
        category: log.category,
        actor: log.actor,
        actorRole: log.actorRole,
        action: log.action,
        details: log.details,
        ip: log.ip,
        timestamp: log.timestamp,
        metadata: log.metadata ? JSON.stringify(log.metadata) : "",
      })),
    );
    void logAdminExportRemote("admin_system_logs", filteredLogs.length, {
      levelFilter,
      categoryFilter,
      actorFilter,
    });
    toast.success(`Exported ${filteredLogs.length} system log${filteredLogs.length === 1 ? "" : "s"}`);
  };
  const handleRefresh = () => {
    refreshData();
    toast.success("Refreshing logs…");
  };
  const handleClearFilters = () => {
    setSearchQuery("");
    setLevelFilter("all");
    setCategoryFilter("all");
    setActorFilter("all");
    setPage(1);
    toast.info("Filters cleared");
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Activity}
        title="System Activity Logs"
        description="Real-time platform audit trail and event history."
        action={
          <div className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-medium text-success-text">
            <span className="size-2 rounded-full bg-success animate-pulse" aria-hidden="true" />
            Live
          </div>
        }
      />

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Activity} label="Total Events" value={counts.all.toString()} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={AlertTriangle} label="Warnings" value={counts.warning.toString()} iconColor="text-warning-text" iconBgColor="bg-warning/10" />
        <StatCard icon={XCircle} label="Errors" value={counts.error.toString()} iconColor="text-destructive-text" iconBgColor="bg-destructive/10" />
        <StatCard icon={Shield} label="Security Events" value={counts.security.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
      </div>

      {/* Level Tabs */}
      <Tabs value={levelFilter} onValueChange={(v) => { setLevelFilter(v); setPage(1); }}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList variant="scrollable" className="lg:w-auto">
            <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
            <TabsTrigger value="security"><Lock className="size-3.5" aria-hidden="true" />Security ({counts.security})</TabsTrigger>
            <TabsTrigger value="error"><XCircle className="size-3.5" aria-hidden="true" />Errors ({counts.error})</TabsTrigger>
            <TabsTrigger value="warning"><AlertTriangle className="size-3.5" aria-hidden="true" />Warnings ({counts.warning})</TabsTrigger>
            <TabsTrigger value="success"><CheckCircle2 className="size-3.5" aria-hidden="true" />Success ({counts.success})</TabsTrigger>
            <TabsTrigger value="info"><Info className="size-3.5" aria-hidden="true" />Info ({counts.info})</TabsTrigger>
          </TabsList>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleRefresh}>
              <RefreshCw className="size-3.5" />Refresh
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleExport}>
              <Download className="size-3.5" />Export
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
          <div className="relative sm:col-span-2 lg:min-w-48 lg:flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPage(1); }}>
            <SelectTrigger aria-label="Filter logs by category" className="w-full lg:w-40"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="auth">Auth</SelectItem>
              <SelectItem value="transaction">Transaction</SelectItem>
              <SelectItem value="task">Task</SelectItem>
              <SelectItem value="user">User</SelectItem>
              <SelectItem value="system">System</SelectItem>
              <SelectItem value="security">Security</SelectItem>
            </SelectContent>
          </Select>
          <Select value={actorFilter} onValueChange={(v) => { setActorFilter(v); setPage(1); }}>
            <SelectTrigger aria-label="Filter logs by actor role" className="w-full lg:w-36"><SelectValue placeholder="Actor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actors</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="agent">Agent</SelectItem>
              <SelectItem value="user">User</SelectItem>
              <SelectItem value="system">System</SelectItem>
            </SelectContent>
          </Select>
          {(searchQuery || levelFilter !== "all" || categoryFilter !== "all" || actorFilter !== "all") && (
            <Button variant="ghost" size="sm" className="gap-1.5 sm:col-span-2 lg:col-span-1" onClick={handleClearFilters}>
              <X className="size-3.5" />Clear
            </Button>
          )}
        </div>

        {/* Log entries */}
        <TabsContent value={levelFilter} className="mt-4" forceMount>
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <p className="text-sm text-muted-foreground">
                Showing {pagedLogs.length} of {filteredLogs.length} events
              </p>
              <Badge variant="outline" className="text-xs">
                Page {page}/{Math.max(1, totalPages)}
              </Badge>
            </div>

            {pagedLogs.length === 0 ? (
              <div className="py-16 text-center">
                <Activity className="mx-auto size-12 text-muted-foreground/30" />
                <p className="mt-4 font-medium">No matching logs found</p>
                <p className="mt-1 text-sm text-muted-foreground">Try adjusting your search or filters</p>
                <Button variant="outline" className="mt-4" onClick={handleClearFilters}>Clear Filters</Button>
              </div>
            ) : (
              <div>
                {pagedLogs.map((log) => (
                  <LogRow key={log.id} log={log} />
                ))}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="border-t px-4 py-3">
                {/* Mobile compact pagination */}
                <div className="flex items-center justify-between gap-2 sm:hidden">
                  <Button
                    variant="outline"
                    className="min-h-11 px-3"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Prev
                  </Button>
                  <span className="text-sm font-medium tabular-nums text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    className="min-h-11 px-3"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>

                {/* Tablet & desktop numbered pagination */}
                <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <nav aria-label="Pagination" className="flex items-center gap-1">
                    {getPaginationItems(page, totalPages).map((item, idx) =>
                      item === "ellipsis" ? (
                        <span
                          key={`ellipsis-${idx}`}
                          aria-hidden="true"
                          className="px-1 text-sm text-muted-foreground"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={`page-${item}`}
                          type="button"
                          aria-label={`Page ${item}`}
                          aria-current={page === item ? "page" : undefined}
                          onClick={() => setPage(item)}
                          className={`flex size-10 items-center justify-center rounded-lg text-sm tabular-nums transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-8 ${page === item ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                        >
                          {item}
                        </button>
                      ),
                    )}
                  </nav>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Live event indicator */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/10">
              <Activity className="size-5 text-success-text" />
            </div>
            <div>
              <p className="font-medium">Real-time Monitoring Active</p>
              <p className="text-sm text-muted-foreground">Last sync: {new Date().toLocaleTimeString()}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs text-success-text">
              <div className="size-1.5 rounded-full bg-success animate-pulse" />
              Monitoring
            </div>
            <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-1.5">
              <RefreshCw className="size-3.5" />Sync
            </Button>
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
