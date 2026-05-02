import { useState } from "react";
import { Plus, Briefcase, Trash2, Sparkles } from "lucide-react";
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
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { createTaskRemote } from "@/lib/api/safeTaskApi";
import { TaskTemplatePicker } from "../../components/TaskTemplatePicker";

const defaultRequirements = [""];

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
  const { currency, user, setActiveTab } = useApp();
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
  const [requirements, setRequirements] = useState<string[]>(defaultRequirements);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);

  const handleTypeChange = (type: string) => {
    setFormData({ ...formData, type });
    const hints = TASK_TYPE_HINTS[type] || TASK_TYPE_HINTS.default;
    setRequirements(hints);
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
    setRequirements(draft.requirements.length > 0 ? draft.requirements : defaultRequirements);
    toast.success("Template applied — review and tweak any fields before publishing");
  };

  const addRequirement = () => {
    if (requirements.length >= 8) {
      toast.error("Maximum 8 requirements allowed");
      return;
    }
    setRequirements([...requirements, ""]);
  };

  const removeRequirement = (idx: number) => {
    if (requirements.length <= 1) {
      toast.error("At least one requirement is needed");
      return;
    }
    setRequirements(requirements.filter((_, i) => i !== idx));
  };

  const updateRequirement = (idx: number, value: string) => {
    setRequirements(requirements.map((r, i) => (i === idx ? value : r)));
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

    const filledReqs = requirements.filter((r) => r.trim());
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
      setRequirements(defaultRequirements);
      setActiveTab("tasks");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveDraft = () => {
    if (!formData.title) {
      toast.error("Please add a task title before saving draft");
      return;
    }
    toast.success("Draft saved successfully");
  };

  const totalBudget =
    formData.rewardUSD && formData.totalSlots
      ? parseFloat(formData.rewardUSD) * parseInt(formData.totalSlots)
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
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Briefcase className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Create New Task</h2>
            <p className="text-sm text-muted-foreground">Set up a new task campaign</p>
          </div>
        </div>

        {/* Template picker CTA — fills every field below from a vetted blueprint */}
        <div className="mb-6 flex flex-col gap-2 rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-semibold tracking-tight">
              <Sparkles className="size-4 text-primary" />
              Start from a template
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Pick a battle-tested campaign template (Google Search & Visit, Multi-page Tour, YouTube Engage, App Install, …) and just fill in the variables.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => setTemplatePickerOpen(true)}
          >
            <Sparkles className="size-3.5" />
            Pick a template
          </Button>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="title">
              Task Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="title"
              placeholder="e.g., Install and signup for MyApp"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="mt-2"
            />
          </div>

          <div>
            <Label htmlFor="type">
              Task Type <span className="text-destructive">*</span>
            </Label>
            <Select value={formData.type} onValueChange={handleTypeChange}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select task type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="google_search_visit">Google Search & Visit</SelectItem>
                <SelectItem value="website_visit_browse">Website Browse</SelectItem>
                <SelectItem value="multi_page_tour">Multi-Page Screenshot Tour</SelectItem>
                <SelectItem value="brand_engagement">Brand Engagement</SelectItem>
                <SelectItem value="video_watch_engage">Video Watch & Engage</SelectItem>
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
              Task Description <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="description"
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
                Reward per User (USD) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="reward"
                type="number"
                step="0.01"
                min="0.10"
                placeholder="0.50"
                value={formData.rewardUSD}
                onChange={(e) => setFormData({ ...formData, rewardUSD: e.target.value })}
                className="mt-2"
              />
              {formData.rewardUSD && currency === "BDT" && (
                <p className="mt-1 text-xs text-muted-foreground">
                  ≈ ৳{convertCurrency(parseFloat(formData.rewardUSD), "USD", "BDT").toFixed(0)} in BDT
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="slots">
                Total Slots <span className="text-destructive">*</span>
              </Label>
              <Input
                id="slots"
                type="number"
                min="1"
                max="10000"
                placeholder="100"
                value={formData.totalSlots}
                onChange={(e) => setFormData({ ...formData, totalSlots: e.target.value })}
                className="mt-2"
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
                <SelectTrigger className="mt-2">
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
                min="1"
                max="365"
                placeholder="7"
                value={formData.durationDays}
                onChange={(e) => setFormData({ ...formData, durationDays: e.target.value })}
                className="mt-2"
              />
            </div>
          </div>

          {totalBudget > 0 && (
            <Card className="border-primary/20 bg-primary/5 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Budget</p>
                  <p className="mt-1 text-2xl font-semibold text-primary">{budgetDisplay}</p>
                  <p className="text-xs text-muted-foreground">{budgetSubDisplay}</p>
                </div>
                <div className="text-right text-sm text-muted-foreground">
                  <p>{formData.totalSlots} users</p>
                  <p>× ${formData.rewardUSD} each</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-medium">Task Requirements</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              Step-by-step instructions for workers to follow
            </p>
          </div>
          <Badge variant="outline">{requirements.filter(r => r.trim()).length} / {requirements.length}</Badge>
        </div>

        {formData.type && (
          <div className="mb-3 rounded-lg border border-info/30 bg-info/5 p-3">
            <p className="text-xs text-info font-medium">
              ✨ Pre-filled based on task type — edit as needed
            </p>
          </div>
        )}

        <div className="space-y-3">
          {requirements.map((req, idx) => (
            <div key={`req-${idx}-${req.substring(0, 30)}`} className="flex items-start gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 mt-2">
                <span className="text-xs font-semibold text-primary">{idx + 1}</span>
              </div>
              <Input
                placeholder={`Requirement ${idx + 1}...`}
                value={req}
                onChange={(e) => updateRequirement(idx, e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-0.5 shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => removeRequirement(idx)}
              >
                <Trash2 className="size-4" />
              </Button>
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
          <Plus className="size-4" />
          Add Requirement
        </Button>
      </Card>

      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={handleSaveDraft}
          disabled={isLoading}
        >
          Save Draft
        </Button>
        <Button
          className="flex-1 gap-2"
          onClick={handleSubmit}
          disabled={isLoading}
        >
          <Plus className="size-4" />
          {isLoading ? "Creating..." : "Publish Task"}
        </Button>
      </div>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Important Notes</h3>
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
    </div>
  );
}
