import { useState } from "react";
import {
  ArrowLeft,
  Clock,
  Zap,
  Users,
  Calendar,
  Upload,
  Sparkles,
  Briefcase,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { StatusBadge } from "../../components/StatusBadge";
import { UploadProof } from "../../components/UploadProof";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { formatCurrency } from "../../components/CurrencyToggle";
import { toast } from "sonner";
import { getTaskSubmitAvailability, useSupabaseRemoteData } from "@/lib/api/remoteData";
import { submitTaskProofRemote } from "@/lib/api/mutationApi";
import { cn } from "@/lib/utils";

interface TaskDetailsProps {
  onBack?: () => void;
}

const DEMO_FALLBACK_TASK = {
  id: "t1",
  title: "Install CashFlow App and Sign Up",
  description:
    "Download the CashFlow app from your app store, install it on your device, and complete the full signup process including email verification.",
  rewardUSD: 0.5,
  difficulty: "easy" as const,
  status: "available" as const,
  slotsAvailable: 45,
  totalSlots: 100,
  timeLeft: "2d 5h",
  type: "app_install" as const,
  createdBy: "a1",
  createdAt: "2026-04-24",
  expiresAt: "2026-12-31",
  requirements: [
    "Download CashFlow app from Play Store or App Store",
    "Install the app on your device",
    "Complete signup with your email",
    "Verify your email address",
    "Take a screenshot of the welcome screen",
  ],
};

const DIFFICULTY_TINT: Record<string, string> = {
  easy: "bg-success/10 text-success",
  medium: "bg-warning/10 text-warning",
  hard: "bg-destructive/10 text-destructive",
};

export function TaskDetails({ onBack }: TaskDetailsProps) {
  const { currency, selectedTaskId, tasks, user, refreshSubmissions, refreshTasks, isDataLoading, isDemoMode } = useApp();
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Submit against Supabase for every real (remote-backed) session. Only the
  // explicit demo flow (skip-auth) falls back to local handling.
  const useRemoteSubmit = useSupabaseRemoteData && !isDemoMode;

  const foundTask = selectedTaskId ? tasks.find((task) => task.id === selectedTaskId) : null;
  // The sample task is sample data — show it ONLY in demo mode. Real users get
  // the proper empty/not-found state instead of fabricated, submittable task data.
  const task = foundTask ?? (isDemoMode ? DEMO_FALLBACK_TASK : null);

  const getInstructions = (type: string) => {
    switch (type) {
      case "app_install":
        return "After completing all steps, upload a clear screenshot showing your account dashboard or welcome screen with your username visible.";
      case "youtube_subscribe":
        return "Upload a screenshot showing your subscription confirmation and the video you watched. All channel details must be clearly visible.";
      case "social_follow":
        return "Take a screenshot clearly showing the follow button (showing 'Following') and at least one liked post. Your account username must be visible.";
      case "survey":
        return "Screenshot the completion page showing your name/email and the confirmed submission. Do not submit partial screenshots.";
      case "review":
        return "Screenshot your published review with the platform URL visible. Your username or profile must be included in the screenshot.";
      case "data_entry":
        return "Submit a full screenshot of the completed spreadsheet/form. All 50 entries must be visible. Use multiple screenshots if necessary.";
      case "cpa_offer":
        return "Screenshot the order/signup confirmation page with the referral code EARNTASK clearly visible. Include your profile or account details.";
      default:
        return "Upload a clear, high-resolution screenshot that demonstrates full completion of all required steps. Blurry or cropped proofs will be rejected.";
    }
  };

  if (!task) {
    const loadingSelected = useRemoteSubmit && !!selectedTaskId && isDataLoading;
    return (
      <PageContainer variant="dashboard">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Go back">
            <ArrowLeft className="size-5" />
          </Button>
          <h2 className="text-lg font-semibold">Task</h2>
        </div>
        <Card className="p-8 text-center text-muted-foreground">
          {loadingSelected ? (
            <p className="text-sm">Loading task...</p>
          ) : (
            <>
              <Briefcase className="mx-auto size-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm">Choose a task from the list to view details and submit proof.</p>
              {onBack && (
                <Button variant="outline" className="mt-4" onClick={onBack}>
                  Back to tasks
                </Button>
              )}
            </>
          )}
        </Card>
      </PageContainer>
    );
  }

  const instructions = getInstructions(task.type);
  const denom = Math.max(1, task.totalSlots);
  const completionPercentage = ((task.totalSlots - task.slotsAvailable) / denom) * 100;
  const availability = getTaskSubmitAvailability(task);
  const unavailableReason = user.tasksDisabled
    ? (user.accessRestrictionNote || "Task submissions are disabled for this account.")
    : availability.reason;
  const canSubmitProof = availability.isOpen && !user.tasksDisabled;

  const clearProof = () => {
    setProofFile(null);
    setProofPreview(undefined);
  };

  const handleSubmitProof = async () => {
    if (!canSubmitProof) {
      toast.error(unavailableReason || "This task is not accepting submissions right now.");
      return;
    }
    if (!proofFile) {
      toast.error("Please upload proof screenshot");
      return;
    }
    if (useRemoteSubmit) {
      setIsSubmitting(true);
      try {
        await submitTaskProofRemote(task.id, task.rewardUSD, proofFile, note);
        toast.success("Proof submitted. Waiting for review.");
        clearProof();
        setNote("");
        void refreshSubmissions();
        void refreshTasks();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not submit proof");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    // Demo mode (no backend): be explicit that nothing is persisted.
    toast.info("Demo mode — your proof was not saved.");
    clearProof();
    setNote("");
  };

  return (
    <>
      {/* Slimmer container to leave room for fixed action bar on mobile */}
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 sm:px-6 md:space-y-6">
        {/* Back row */}
        <div className="flex items-center gap-3 pt-1">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Go back">
            <ArrowLeft className="size-5" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold sm:text-lg">{task.title}</p>
            <p className="truncate text-xs capitalize text-muted-foreground">
              {task.type.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        {/* Reward strip — single tight card */}
        <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
          <div className="flex items-center justify-between gap-3 bg-gradient-to-br from-accent/15 via-card to-card p-5">
            <div className="flex items-baseline gap-2">
              <Zap className="size-5 fill-accent text-accent" />
              <span className="text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">
                {formatCurrency(task.rewardUSD, currency)}
              </span>
            </div>
            <StatusBadge status={task.status} />
          </div>

          <div className="grid grid-cols-3 divide-x divide-border/60 border-t border-border/60">
            <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Clock className="size-4" />
              </span>
              <p className="truncate text-sm font-semibold">{task.timeLeft}</p>
            </div>
            <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                <Users className="size-4" />
              </span>
              <p className="truncate text-sm font-semibold tabular-nums">
                {task.slotsAvailable}/{task.totalSlots}
              </p>
            </div>
            <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", DIFFICULTY_TINT[task.difficulty] ?? "bg-muted")}>
                <Calendar className="size-4" />
              </span>
              <p className="truncate text-sm font-semibold capitalize">{task.difficulty}</p>
            </div>
          </div>

          <div className="border-t border-border/60 px-4 py-3">
            <Progress value={completionPercentage} className="h-1.5" />
          </div>
        </Card>

        <Card className="rounded-2xl border-border/60 p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">{task.description}</p>
        </Card>

        <Card className="rounded-2xl border-border/60 p-5">
          <ol className="space-y-3">
            {(task.requirements ?? []).map((req, idx) => (
              <li key={`req-${idx}-${req.substring(0, 30)}`} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {idx + 1}
                </span>
                <p className="text-sm">{req}</p>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="flex items-start gap-3 rounded-2xl border-border/60 bg-primary/[0.04] p-4">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="text-sm leading-relaxed text-muted-foreground">{instructions}</p>
        </Card>

        {!canSubmitProof && (
          <Card className="rounded-2xl border-warning/30 bg-warning/10 p-4">
            <p className="text-sm font-medium text-warning">Task unavailable</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {unavailableReason || "This task is not accepting submissions right now."}
            </p>
          </Card>
        )}

        {canSubmitProof && (
          <Card className="rounded-2xl border-border/60 p-5 sm:p-6">
            <div className="space-y-4">
              <div>
                <Label className="text-xs font-medium text-muted-foreground">Screenshot</Label>
                <div className="mt-2">
                  <UploadProof
                    preview={proofPreview}
                    onUpload={(file) => {
                      setProofFile(file);
                      const reader = new FileReader();
                      reader.onloadend = () => setProofPreview(reader.result as string);
                      reader.readAsDataURL(file);
                    }}
                    onRemove={clearProof}
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs font-medium text-muted-foreground">
                  Notes (optional)
                </Label>
                <Textarea
                  placeholder="Optional"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-2"
                />
              </div>
            </div>
          </Card>
        )}

        {/* Spacer so fixed action bar doesn't cover content */}
        <div className="h-20 md:h-0" aria-hidden />
      </div>

      {/* Fixed action bar — sits exactly on top of bottom nav (h-14 + safe-area) */}
      <div
        className="fixed inset-x-0 z-30 border-t bg-card/95 px-4 py-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0"
        style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto w-full max-w-3xl">
          <Button
            className="h-11 w-full gap-2 shadow-sm"
            size="lg"
            onClick={() => void handleSubmitProof()}
            disabled={!proofFile || isSubmitting || !canSubmitProof}
          >
            <Upload className="size-5" />
            {isSubmitting ? "Submitting..." : canSubmitProof ? "Submit Proof" : "Task Unavailable"}
          </Button>
        </div>
      </div>
    </>
  );
}
