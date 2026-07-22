import { useState, useMemo } from "react";
import {
  Activity, AlertTriangle, CheckCircle, Info, Shield, User, DollarSign,
  Briefcase, Search, Download, RefreshCw, Clock, Lock, Globe,
  Trash2, ChevronDown, ChevronUp, XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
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
  success:  { icon: CheckCircle,   label: "Success",  color: "text-success",     bg: "bg-success/10",     badgeClass: "text-success border-success/30" },
  info:     { icon: Info,          label: "Info",     color: "text-info",        bg: "bg-info/10",        badgeClass: "text-info border-info/30" },
  warning:  { icon: AlertTriangle, label: "Warning",  color: "text-warning",     bg: "bg-warning/10",     badgeClass: "text-warning border-warning/30" },
  error:    { icon: XCircle,       label: "Error",    color: "text-destructive", bg: "bg-destructive/10", badgeClass: "text-destructive border-destructive/30" },
  security: { icon: Lock,          label: "Security", color: "text-secondary",   bg: "bg-secondary/10",   badgeClass: "text-secondary border-secondary/30" },
};

const categoryConfig: Record<LogCategory, { icon: LucideIcon; color: string }> = {
  auth:        { icon: Lock,       color: "text-primary" },
  transaction: { icon: DollarSign, color: "text-success" },
  task:        { icon: Briefcase,  color: "text-info" },
  user:        { icon: User,       color: "text-warning" },
  system:      { icon: Activity,   color: "text-muted-foreground" },
  security:    { icon: Shield,     color: "text-destructive" },
};

const roleColors: Record<string, string> = {
  user:   "bg-primary/10 text-primary",
  agent:  "bg-secondary/10 text-secondary",
  admin:  "bg-destructive/10 text-destructive",
  system: "bg-muted text-muted-foreground",
};

// ─── Log Row ──────────────────────────────────────────────────────────────────

function LogRow({ log }: { log: SystemLog }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = levelConfig[log.level];
  const catCfg = categoryConfig[log.category];
  const LevelIcon = cfg.icon;
  const CatIcon = catCfg.icon;

  return (
    <div className={`border-b last:border-0 transition-colors hover:bg-muted/30 ${log.level === "error" ? "bg-destructive/5" : log.level === "security" ? "bg-secondary/5" : ""}`}>
      <button
        className="flex w-full items-start gap-3 p-4 text-left"
        onClick={() => setExpanded(!expanded)}
      >
        <div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${cfg.bg}`}>
          <LevelIcon className={`size-4 ${cfg.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{log.action}</p>
            <Badge variant="outline" className={`text-xs capitalize ${cfg.badgeClass}`}>{cfg.label}</Badge>
            <Badge variant="outline" className={`text-xs capitalize ${roleColors[log.actorRole]}`}>{log.actorRole}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">{log.details}</p>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <User className="size-3" />{log.actor}
            </span>
            <span className="flex items-center gap-1">
              <Globe className="size-3" />{log.ip}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3" />{log.timestamp}
            </span>
            <div className={`flex items-center gap-1 capitalize ${catCfg.color}`}>
              <CatIcon className="size-3" />{log.category}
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries(log.metadata).map(([key, val]) => (
              <div key={key} className="rounded-md bg-background p-2">
                <p className="text-xs text-muted-foreground capitalize">{key.replace(/([A-Z])/g, " $1")}</p>
                <p className="text-xs font-mono font-medium">{String(val)}</p>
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
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-slate-800 to-primary p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Activity className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">System Activity Logs</h2>
                <p className="text-sm opacity-90">Real-time platform audit trail and event history</p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full bg-success/20 px-3 py-1.5">
                <div className="size-2 rounded-full bg-success animate-pulse" />
                <span className="text-xs">Live</span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-5">
            {Object.entries(counts).filter(([k]) => k !== "all").map(([level, count]) => {
              return (
                <div key={level} className="text-center">
                  <p className="text-lg font-semibold">{count}</p>
                  <p className="text-xs opacity-80 capitalize">{level}</p>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Stats Row */}
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard icon={Activity} label="Total Events" value={counts.all.toString()} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={AlertTriangle} label="Warnings" value={counts.warning.toString()} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={XCircle} label="Errors" value={counts.error.toString()} iconColor="text-destructive" iconBgColor="bg-destructive/10" />
        <StatCard icon={Shield} label="Security Events" value={counts.security.toString()} iconColor="text-secondary" iconBgColor="bg-secondary/10" />
      </div>

      {/* Level Tabs */}
      <Tabs value={levelFilter} onValueChange={(v) => { setLevelFilter(v); setPage(1); }}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <TabsList className="flex-wrap">
            <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
            <TabsTrigger value="security">🔒 Security ({counts.security})</TabsTrigger>
            <TabsTrigger value="error">❌ Errors ({counts.error})</TabsTrigger>
            <TabsTrigger value="warning">⚠️ Warnings ({counts.warning})</TabsTrigger>
            <TabsTrigger value="success">✅ Success ({counts.success})</TabsTrigger>
            <TabsTrigger value="info">ℹ️ Info ({counts.info})</TabsTrigger>
          </TabsList>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleRefresh}>
              <RefreshCw className="size-3.5" />Refresh
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleExport}>
              <Download className="size-3.5" />Export
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPage(1); }}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Category" /></SelectTrigger>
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
            <SelectTrigger className="w-32"><SelectValue placeholder="Actor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actors</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="agent">Agent</SelectItem>
              <SelectItem value="user">User</SelectItem>
              <SelectItem value="system">System</SelectItem>
            </SelectContent>
          </Select>
          {(searchQuery || levelFilter !== "all" || categoryFilter !== "all" || actorFilter !== "all") && (
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={handleClearFilters}>
              <Trash2 className="size-3.5" />Clear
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
              <div className="flex items-center justify-between border-t px-4 py-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => (
                    <button
                      key={`page-${i + 1}`}
                      onClick={() => setPage(i + 1)}
                      className={`flex size-8 items-center justify-center rounded-lg text-sm transition-colors ${page === i + 1 ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Live event indicator */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-success/10">
              <Activity className="size-5 text-success" />
            </div>
            <div>
              <p className="font-medium">Real-time Monitoring Active</p>
              <p className="text-sm text-muted-foreground">Last sync: {new Date().toLocaleTimeString()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs text-success">
              <div className="size-1.5 rounded-full bg-success animate-pulse" />
              Monitoring
            </div>
            <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-1.5">
              <RefreshCw className="size-3.5" />Sync
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
