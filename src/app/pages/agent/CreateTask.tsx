import { useRef, useState } from "react";
import { Plus, PlusCircle, Trash2, Sparkles } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Badge } from "../../components/ui/badge";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { createTaskRemote } from "@/lib/api/safeTaskApi";
import { TaskTemplatePicker } from "../../components/TaskTemplatePicker";

interface RequirementItem {
  id: string;
  text: string;
}

const DEFAULT_REQUIREMENTS = [""];

const TASK_TYPE_HINTS: Record<string, string[]> = {
  app_install: [
    "Download the app from Play Store or App Store",
    "Complete signup with a valid email",
    "Verify your email address",
    "Take a screenshot of the welcome/home screen",
  ],
  youtube_subscribe: [
    "Go to the specified YouTube channel",
    "Click the Subscribe button",
    "Watch at least 2 videos fully",
    "Screenshot your subscription confirmation",
  ],
  social_follow: [
    "Search for the specified account",
    "Follow / Like the account",
    "Engage with at least one recent post",
    "Screenshot your follow confirmation",
  ],
  survey: [
    "Answer all required questions honestly",
    "Complete within the time limit",
    "Do not skip required fields",
    "Screenshot the completion confirmation page",
  ],
  review: [
    "Access the specified platform",
    "Write a minimum 100-word review",
    "Rate the product/service 4-5 stars",
    "Screenshot your published review",
  ],
  data_entry: [
    "Download the provided data file",
    "Enter all required fields accurately",
    "Ensure 100% accuracy — errors will be rejected",
    "Submit screenshot of completed work",
  ],
  cpa_offer: [
    "Follow the specific steps listed in the task",
    "Use the referral code if provided",
    "Complete the required action",
    "Screenshot the confirmation page with referral code visible",
  ],
  screenshot: [
    "Complete the specified action",
    "Take a clear screenshot showing completion",
    "Ensure all required elements are visible",
    "Submit the screenshot as proof",
  ],
  default: [
    "Complete all required steps as described",
    "Take a clear screenshot as proof",
    "Submit with any additional notes",
  ],
};

export function CreateTask() {
  const { currency, user, setActiveTab, refreshTasks, refreshProfile } = useApp();
  const reqIdCounterRef = useRef(0);

  const createRequirementItem = (text = ""): RequirementItem => {
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `req-${++reqIdCounterRef.current}`;
    return { id, text };
  };

  const toRequirementItems = (items: string[]): RequirementItem[] =>
    (items.length > 0 ? items : DEFAULT_REQUIREMENTS).map((text) =>
      createRequirementItem(text),
    );

  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    type: "",
    description: "",
    rewardUSD: "",
    totalSlots: "",
    difficulty: "easy",
    durationDays: "",
  });
  const [requirements, setRequirements] = useState<RequirementItem[]>(() =>
    toRequirementItems(DEFAULT_REQUIREMENTS),
  );
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);

  const handleTypeChange = (type: string) => {
    setFormData({ ...formData, type });
    const hints = TASK_TYPE_HINTS[type] || TASK_TYPE_HINTS.default;
    setRequirements(toRequirementItems(hints));
  };

  /** Populated by the template picker — fills every field in one shot. */
  const handleTemplateApply = (draft: {
    type: string;
    title: string;
    description: string;
    requirements: string[];
    rewardUsd: number;
    difficulty: "easy" | "medium" | "hard";
    durationDays: number;
    totalSlots: number;
  }) => {
    setFormData({
      title: draft.title,
      type: draft.type,
      description: draft.description,
      rewardUSD: draft.rewardUsd.toString(),
      totalSlots: draft.totalSlots.toString(),
      difficulty: draft.difficulty,
      durationDays: draft.durationDays.toString(),
    });
    setRequirements(toRequirementItems(draft.requirements));
    toast.success("Template applied — review and tweak any fields before publishing");
  };

  const addRequirement = () => {
    if (requirements.length >= 8) {
      toast.error("Maximum 8 requirements allowed");
      return;
    }
    setRequirements((prev) => [...prev, createRequirementItem("")]);
  };

  const removeRequirement = (id: string) => {
    if (requirements.length <= 1) {
      toast.error("At least one requirement is needed");
      return;
    }
    setRequirements((prev) => prev.filter((item) => item.id !== id));
  };

  const updateRequirement = (id: string, value: string) => {
    setRequirements((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: value } : item)),
    );
  };

  const handleSubmit = async () => {
    if (!formData.title || !formData.type || !formData.rewardUSD || !formData.totalSlots) {
      toast.error("Please fill all required fields");
      return;
    }

    const reward = parseFloat(formData.rewardUSD);
    if (isNaN(reward) || reward <= 0) {
      toast.error("Reward must be greater than $0");
      return;
    }
    if (reward < 0.1) {
      toast.error("Minimum reward is $0.10");
      return;
    }

    const slots = parseInt(formData.totalSlots);
    if (isNaN(slots) || slots <= 0) {
      toast.error("Total slots must be greater than 0");
      return;
    }
    if (slots > 10000) {
      toast.error("Maximum slots is 10,000");
      return;
    }

    if (formData.durationDays) {
      const duration = parseInt(formData.durationDays);
      if (isNaN(duration) || duration <= 0) {
        toast.error("Duration must be at least 1 day");
        return;
      }
      if (duration > 365) {
        toast.error("Maximum duration is 365 days");
        return;
      }
    }

    const filledReqs = requirements
      .map((r) => r.text.trim())
      .filter(Boolean);
    if (filledReqs.length === 0) {
      toast.error("Please add at least one requirement");
      return;
    }
    const totalBudget = reward * slots;

    if (user.role === "agent" && user.walletUSD < totalBudget) {
      toast.error("Insufficient wallet balance — top up first.");
      return;
    }

    const expiresAt = formData.durationDays
      ? new Date(Date.now() + parseInt(formData.durationDays) * 86400000).toISOString()
      : null;

    setIsLoading(true);
    try {
      await createTaskRemote({
        title: formData.title,
        type: formData.type,
        description: formData.description,
        reward_usd: reward,
        difficulty: formData.difficulty,
        slots_available: slots,
        total_slots: slots,
        requirements: filledReqs,
        expires_at: expiresAt,
      });
      if (user.role === "agent") {
        toast.success(`Task submitted for admin review. $${totalBudget.toFixed(2)} reserved from your wallet.`);
      } else {
        toast.success(`Task published. Budget: $${totalBudget.toFixed(2)}.`);
      }
      setFormData({
        title: "",
        type: "",
        description: "",
        rewardUSD: "",
        totalSlots: "",
        difficulty: "easy",
        durationDays: "",
      });
      setRequirements(toRequirementItems(DEFAULT_REQUIREMENTS));
      void refreshTasks();
      void refreshProfile();
      setActiveTab("tasks");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setIsLoading(false);
    }
  };

  const parsedReward = parseFloat(formData.rewardUSD);
  const parsedSlots = parseInt(formData.totalSlots, 10);
  const totalBudget =
    Number.isFinite(parsedReward) && parsedReward > 0 && Number.isFinite(parsedSlots) && parsedSlots > 0
      ? parsedReward * parsedSlots
      : 0;

  const budgetDisplay =
    currency === "USD"
      ? `$${totalBudget.toFixed(2)}`
      : `৳${convertCurrency(totalBudget, "USD", "BDT").toFixed(0)}`;

  const budgetSubDisplay =
    currency === "USD"
      ? `≈ ৳${convertCurrency(totalBudget, "USD", "BDT").toFixed(0)}`
      : `≈ $${totalBudget.toFixed(2)}`;

  return (
    <PageContainer variant="form" className="pb-24 md:pb-0">
      <PageHeader
        icon={PlusCircle}
        title="Create New Task"
        description="Set up a new task campaign"
      />

      <form
        noValidate
        className="space-y-4 md:space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <Card className="gap-0 p-4 sm:p-6">
          {/* Template picker CTA — fills every field below from a vetted blueprint */}
          <div className="mb-5 flex flex-col gap-2.5 rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-primary/[0.04] p-3.5 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold tracking-tight">
                <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
                Start from a template
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Pick a battle-tested campaign template (Google Search &amp; Visit, Multi-page Tour, YouTube Engage, App Install, …) and just fill in the variables.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full shrink-0 gap-1.5 sm:w-auto"
              onClick={() => setTemplatePickerOpen(true)}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              Pick a template
            </Button>
          </div>

          <div className="space-y-4">
            <div>
              <Label htmlFor="title">
                Task Title <span className="text-destructive-text">*</span>
              </Label>
              <Input
                id="title"
                required
                placeholder="e.g., Install and signup for MyApp"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="mt-2"
              />
            </div>

            <div>
              <Label htmlFor="type">
                Task Type <span className="text-destructive-text">*</span>
              </Label>
              <Select value={formData.type} onValueChange={handleTypeChange}>
                <SelectTrigger id="type" className="mt-2">
                  <SelectValue placeholder="Select task type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="google_search_visit">Google Search &amp; Visit</SelectItem>
                  <SelectItem value="website_visit_browse">Website Browse</SelectItem>
                  <SelectItem value="multi_page_tour">Multi-Page Screenshot Tour</SelectItem>
                  <SelectItem value="brand_engagement">Brand Engagement</SelectItem>
                  <SelectItem value="video_watch_engage">Video Watch &amp; Engage</SelectItem>
                  <SelectItem value="app_install">App Install</SelectItem>
                  <SelectItem value="website_signup">Website Signup</SelectItem>
                  <SelectItem value="social_follow">Social Media Follow</SelectItem>
                  <SelectItem value="facebook_like">Facebook Like</SelectItem>
                  <SelectItem value="youtube_subscribe">YouTube Subscribe</SelectItem>
                  <SelectItem value="screenshot">Screenshot Proof</SelectItem>
                  <SelectItem value="survey">Survey</SelectItem>
                  <SelectItem value="review">Review/Comment</SelectItem>
                  <SelectItem value="data_entry">Data Entry</SelectItem>
                  <SelectItem value="cpa_offer">CPA Offer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="description">
                Task Description <span className="text-destructive-text">*</span>
              </Label>
              <Textarea
                id="description"
                required
                placeholder="Describe what users need to do in detail..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="mt-2"
                rows={4}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="reward">
                  Reward per User (USD) <span className="text-destructive-text">*</span>
                </Label>
                <Input
                  id="reward"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.10"
                  required
                  placeholder="0.50"
                  value={formData.rewardUSD}
                  onChange={(e) => setFormData({ ...formData, rewardUSD: e.target.value })}
                  className="mt-2 tabular-nums"
                />
                {Number.isFinite(parsedReward) && parsedReward > 0 && currency === "BDT" && (
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                    ≈ ৳{convertCurrency(parsedReward, "USD", "BDT").toFixed(0)} in BDT
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="slots">
                  Total Slots <span className="text-destructive-text">*</span>
                </Label>
                <Input
                  id="slots"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  max="10000"
                  required
                  placeholder="100"
                  value={formData.totalSlots}
                  onChange={(e) => setFormData({ ...formData, totalSlots: e.target.value })}
                  className="mt-2 tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="difficulty">Difficulty</Label>
                <Select
                  value={formData.difficulty}
                  onValueChange={(val) => setFormData({ ...formData, difficulty: val })}
                >
                  <SelectTrigger id="difficulty" className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="duration">Duration (Days)</Label>
                <Input
                  id="duration"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  max="365"
                  placeholder="7"
                  value={formData.durationDays}
                  onChange={(e) => setFormData({ ...formData, durationDays: e.target.value })}
                  className="mt-2 tabular-nums"
                />
              </div>
            </div>

            {totalBudget > 0 && (
              <Card className="gap-0 border-primary/20 bg-primary/5 p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">Total Budget</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-primary">{budgetDisplay}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">{budgetSubDisplay}</p>
                  </div>
                  <div className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">
                    <p>{formData.totalSlots} users</p>
                    <p>× ${formData.rewardUSD} each</p>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </Card>

        <Card className="gap-0 p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold sm:text-lg">Task Requirements</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Step-by-step instructions for workers to follow
              </p>
            </div>
            <Badge variant="outline" className="shrink-0 tabular-nums">
              {requirements.filter((r) => r.text.trim()).length} / {requirements.length}
            </Badge>
          </div>

          {formData.type && (
            <div className="mb-3 rounded-lg border border-info/30 bg-info/5 p-3">
              <p className="text-xs font-medium text-info">
                Pre-filled based on task type — edit as needed
              </p>
            </div>
          )}

          <div className="space-y-2.5 sm:space-y-3">
            {requirements.map((req, idx) => (
              <div key={req.id} className="flex items-center gap-1.5 sm:gap-2">
                <div
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 sm:size-7"
                >
                  <span className="text-[11px] font-semibold tabular-nums text-primary sm:text-xs">{idx + 1}</span>
                </div>
                <Input
                  aria-label={`Requirement ${idx + 1}`}
                  placeholder={`Requirement ${idx + 1}...`}
                  value={req.text}
                  onChange={(e) => updateRequirement(req.id, e.target.value)}
                  className="min-w-0 flex-1"
                />
                <IconActionButton
                  type="button"
                  label={`Remove requirement ${idx + 1}`}
                  tone="destructive"
                  disabled={requirements.length <= 1}
                  className="size-11 shrink-0 [@media(pointer:fine)]:size-9"
                  onClick={() => removeRequirement(req.id)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconActionButton>
              </div>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full gap-2"
            onClick={addRequirement}
            disabled={requirements.length >= 8}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Requirement
          </Button>
        </Card>

        <div className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-20 rounded-2xl border border-border/80 bg-card/95 px-4 py-3 shadow-lg backdrop-blur-xl [@media(max-height:440px)]:static [@media(max-height:440px)]:inset-auto [@media(max-height:440px)]:rounded-xl md:static md:inset-auto md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
          <div className="flex items-center justify-between gap-3 md:block">
            <div className="min-w-0 md:hidden">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Total Budget
              </p>
              <p className="truncate text-base font-semibold tabular-nums text-primary">
                {budgetDisplay}
              </p>
            </div>
            <Button
              type="submit"
              className="shrink-0 gap-2 md:w-full"
              disabled={isLoading}
            >
              <Plus className="size-4" aria-hidden="true" />
              {isLoading ? "Creating..." : "Publish Task"}
            </Button>
          </div>
        </div>
      </form>

      <Card className="gap-0 p-4 sm:p-6">
        <h2 className="mb-3 text-base font-semibold sm:text-lg">Important Notes</h2>
        <div className="space-y-2 text-sm text-muted-foreground">
          {user.role === "agent" ? (
            <>
              <p>• Total budget is locked from your wallet at submission time.</p>
              <p>• A platform admin reviews every campaign before it goes live to workers.</p>
              <p>• If the campaign is rejected, the full budget is refunded to your wallet.</p>
              <p>• If you archive a half-spent campaign, the unspent slots are refunded.</p>
              <p>• Clear, specific requirements lead to fewer rejected submissions.</p>
            </>
          ) : (
            <>
              <p>• Admin and super admin campaigns publish immediately without wallet blocking.</p>
              <p>• You can pause or expire any task from the Tasks page.</p>
              <p>• Review and approve worker submissions from the Submissions page.</p>
              <p>• Clear, specific requirements lead to fewer rejected submissions.</p>
            </>
          )}
        </div>
      </Card>

      <TaskTemplatePicker
        open={templatePickerOpen}
        onOpenChange={setTemplatePickerOpen}
        onApply={handleTemplateApply}
      />
    </PageContainer>
  );
}
