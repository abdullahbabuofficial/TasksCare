import { useState } from "react";
import { ArrowLeft, Clock, Zap, Users, Calendar, CheckCircle, Upload } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { StatusBadge } from "../../components/StatusBadge";
import { UploadProof } from "../../components/UploadProof";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { useApp } from "../../contexts/AppContext";
import { formatCurrency } from "../../components/CurrencyToggle";
import { toast } from "sonner";
import { useSupabaseRemoteData } from "@/lib/api/remoteData";
import { submitTaskProofRemote } from "@/lib/api/mutationApi";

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
  expiresAt: "2026-04-28",
  requirements: [
    "Download CashFlow app from Play Store or App Store",
    "Install the app on your device",
    "Complete signup with your email",
    "Verify your email address",
    "Take a screenshot of the welcome screen",
  ],
};

export function TaskDetails({ onBack }: TaskDetailsProps) {
  const { currency, selectedTaskId, tasks, user, refreshSubmissions, isDataLoading } = useApp();
  const [taskStatus, setTaskStatus] = useState<"view" | "started">("view");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDemoUser = user.id.startsWith("demo-");
  const useRemoteSubmit = useSupabaseRemoteData && !isDemoUser;

  const foundTask = selectedTaskId ? tasks.find((task) => task.id === selectedTaskId) : null;
  const task =
    foundTask ??
    (!useRemoteSubmit || isDemoUser ? DEMO_FALLBACK_TASK : null);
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
      <div className="space-y-6 pb-20 md:pb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Go back">
            <ArrowLeft className="size-5" />
          </Button>
          <h2 className="font-semibold">Task</h2>
        </div>
        <Card className="p-8 text-center text-muted-foreground">
          {loadingSelected ? (
            <p className="text-sm">Loading task…</p>
          ) : (
            <>
              <p className="text-sm">Choose a task from the list to view details and submit proof.</p>
              {onBack && (
                <Button variant="outline" className="mt-4" onClick={onBack}>
                  Back to tasks
                </Button>
              )}
            </>
          )}
        </Card>
      </div>
    );
  }

  const instructions = getInstructions(task.type);
  const denom = Math.max(1, task.totalSlots);
  const completionPercentage = ((task.totalSlots - task.slotsAvailable) / denom) * 100;

  const clearProof = () => {
    setProofFile(null);
    setProofPreview(undefined);
  };

  const handleStartTask = () => {
    if (user.tasksDisabled) {
      toast.error("Task picking is disabled for this account.");
      return;
    }
    setTaskStatus("started");
    toast.success("Task started! Complete the requirements and submit proof.");
  };

  const handleSubmitProof = async () => {
    if (user.tasksDisabled) {
      toast.error("Task picking is disabled for this account.");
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
        setTaskStatus("view");
        void refreshSubmissions();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not submit proof");
        setTaskStatus("started");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    toast.success("Proof submitted successfully! Waiting for review.");
    clearProof();
    setNote("");
    setTaskStatus("view");
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Go back">
          <ArrowLeft className="size-5" />
        </Button>
        <div>
          <h2 className="font-semibold">{task.title}</h2>
          <p className="text-sm text-muted-foreground capitalize">{task.type.replace(/_/g, " ")}</p>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 to-secondary/10 p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Zap className="size-5 fill-accent text-accent" />
                <span className="text-3xl font-semibold">{formatCurrency(task.rewardUSD, currency)}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Reward per completion</p>
            </div>
            <StatusBadge status={task.status} />
          </div>
        </div>

        <div className="grid gap-4 p-6 sm:grid-cols-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Clock className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Time Left</p>
              <p className="font-medium">{task.timeLeft}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-success/10 p-2 text-success">
              <Users className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Slots Available</p>
              <p className="font-medium">
                {task.slotsAvailable}/{task.totalSlots}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-warning/10 p-2 text-warning">
              <Calendar className="size-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Difficulty</p>
              <p className="font-medium capitalize">{task.difficulty}</p>
            </div>
          </div>
        </div>

        <div className="px-6 pb-4">
          <Progress value={completionPercentage} className="h-2" />
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {completionPercentage.toFixed(0)}% completed by users
          </p>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="font-medium">Task Description</h3>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{task.description}</p>
      </Card>

      <Card className="p-6">
        <h3 className="font-medium">Requirements</h3>
        <div className="mt-4 space-y-3">
          {(task.requirements ?? []).map((req, idx) => (
            <div key={`req-${idx}-${req.substring(0, 30)}`} className="flex gap-3">
              <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <span className="text-xs font-medium">{idx + 1}</span>
              </div>
              <p className="text-sm text-muted-foreground">{req}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="font-medium">Instructions</h3>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{instructions}</p>
      </Card>

      {taskStatus === "started" && (
        <Card className="p-6">
          <h3 className="mb-4 font-medium">Submit Proof</h3>
          <div className="space-y-4">
            <div>
              <Label>Upload Screenshot</Label>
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
              <Label>Additional Notes (Optional)</Label>
              <Textarea
                placeholder="Add any additional information..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-2"
              />
            </div>
          </div>
        </Card>
      )}

      <div className="fixed bottom-20 left-0 right-0 border-t bg-card p-4 md:static md:border-0 md:bg-transparent md:p-0">
        {taskStatus === "view" && (
          <Button className="w-full gap-2" size="lg" onClick={handleStartTask} disabled={user.tasksDisabled}>
            <CheckCircle className="size-5" />
            Start Task
          </Button>
        )}
        {taskStatus === "started" && (
          <Button
            className="w-full gap-2"
            size="lg"
            onClick={() => void handleSubmitProof()}
            disabled={!proofFile || isSubmitting || user.tasksDisabled}
          >
            <Upload className="size-5" />
            {isSubmitting ? "Submitting…" : "Submit Proof"}
          </Button>
        )}
      </div>
    </div>
  );
}
