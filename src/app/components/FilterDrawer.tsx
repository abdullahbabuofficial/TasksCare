import { useEffect, useId, useState } from "react";
import { Filter } from "lucide-react";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Checkbox } from "./ui/checkbox";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Slider } from "./ui/slider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./ui/sheet";

export interface TaskFilters {
  taskTypes: string[];
  difficulty: string;
  statuses: string[];
  rewardRange: [number, number];
}

interface FilterDrawerProps {
  onApply: (filters: TaskFilters) => void;
  initialFilters?: TaskFilters;
}

const defaultFilters: TaskFilters = {
  taskTypes: [],
  difficulty: "all",
  statuses: [],
  rewardRange: [0, 10],
};

export function FilterDrawer({ onApply, initialFilters = defaultFilters }: FilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>(initialFilters);
  const idPrefix = useId();

  useEffect(() => {
    if (open) {
      setFilters(initialFilters);
    }
  }, [open, initialFilters]);

  const activeFilterCount =
    initialFilters.taskTypes.length +
    (initialFilters.difficulty !== "all" ? 1 : 0) +
    initialFilters.statuses.length +
    (initialFilters.rewardRange[0] > defaultFilters.rewardRange[0] ||
    initialFilters.rewardRange[1] < defaultFilters.rewardRange[1]
      ? 1
      : 0);

  const taskTypes = [
    "google_search_visit",
    "website_visit_browse",
    "multi_page_tour",
    "brand_engagement",
    "video_watch_engage",
    "app_install",
    "website_signup",
    "social_follow",
    "facebook_like",
    "youtube_subscribe",
    "screenshot",
    "survey",
    "review",
    "data_entry",
    "cpa_offer",
  ];

  const taskTypeLabels: Record<string, string> = {
    google_search_visit: "Search & Visit",
    website_visit_browse: "Site Browse",
    multi_page_tour: "Page Tour",
    brand_engagement: "Brand Engage",
    video_watch_engage: "Video Watch",
    app_install: "App Install",
    website_signup: "Website Signup",
    social_follow: "Social Follow",
    facebook_like: "Facebook Like",
    youtube_subscribe: "YouTube Subscribe",
    screenshot: "Screenshot",
    survey: "Survey",
    review: "Review",
    data_entry: "Data Entry",
    cpa_offer: "CPA Offer",
  };

  const difficulties = ["easy", "medium", "hard"];
  const statuses = ["available", "submitted", "approved", "rejected"];

  const statusLabels: Record<string, string> = {
    available: "Available",
    submitted: "Submitted",
    approved: "Approved",
    rejected: "Rejected",
  };

  const handleTaskTypeChange = (type: string, checked: boolean) => {
    setFilters((prev) => ({
      ...prev,
      taskTypes: checked
        ? [...prev.taskTypes, type]
        : prev.taskTypes.filter((t) => t !== type),
    }));
  };

  const handleStatusChange = (status: string, checked: boolean) => {
    setFilters((prev) => ({
      ...prev,
      statuses: checked
        ? [...prev.statuses, status]
        : prev.statuses.filter((s) => s !== status),
    }));
  };

  const handleReset = () => {
    setFilters(defaultFilters);
    onApply(defaultFilters);
  };

  const handleApply = () => {
    onApply(filters);
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="relative h-9 w-9 shrink-0 gap-1.5 border-input/80 px-0 sm:w-auto sm:px-3 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
          aria-label={
            activeFilterCount > 0
              ? `Open filters, ${activeFilterCount} active`
              : "Open filters"
          }
        >
          <Filter className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-primary-foreground tabular-nums ring-2 ring-background">
              {activeFilterCount > 9 ? "9+" : activeFilterCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0 overflow-hidden pt-[env(safe-area-inset-top)] pb-0">
        <SheetHeader className="shrink-0 border-b px-4 py-4 pr-14">
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription className="sr-only">
            Filter tasks by type, difficulty, status, and reward range.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5">
          <div>
            <Label className="mb-3 block">Task Type</Label>
            <div className="space-y-1 [@media(pointer:fine)]:space-y-2">
              {taskTypes.map((type) => {
                const inputId = `${idPrefix}-type-${type}`;
                return (
                  <div key={type} className="flex min-h-11 [@media(pointer:fine)]:min-h-0 items-center gap-3 [@media(pointer:fine)]:gap-2">
                    <Checkbox
                      id={inputId}
                      checked={filters.taskTypes.includes(type)}
                      onCheckedChange={(checked) =>
                        handleTaskTypeChange(type, checked === true)
                      }
                    />
                    <label htmlFor={inputId} className="flex-1 cursor-pointer py-1.5 [@media(pointer:fine)]:py-0.5 text-sm">
                      {taskTypeLabels[type]}
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="mb-3 block">Difficulty</Label>
            <RadioGroup
              value={filters.difficulty}
              onValueChange={(value) => setFilters((prev) => ({ ...prev, difficulty: value }))}
              className="gap-1 [@media(pointer:fine)]:gap-3"
            >
              <div className="flex min-h-11 [@media(pointer:fine)]:min-h-0 items-center gap-3 [@media(pointer:fine)]:gap-2">
                <RadioGroupItem value="all" id={`${idPrefix}-diff-all`} />
                <Label htmlFor={`${idPrefix}-diff-all`} className="flex-1 cursor-pointer py-1.5 [@media(pointer:fine)]:py-0.5">
                  All
                </Label>
              </div>
              {difficulties.map((diff) => {
                const inputId = `${idPrefix}-diff-${diff}`;
                return (
                  <div key={diff} className="flex min-h-11 [@media(pointer:fine)]:min-h-0 items-center gap-3 [@media(pointer:fine)]:gap-2">
                    <RadioGroupItem value={diff} id={inputId} />
                    <Label htmlFor={inputId} className="flex-1 cursor-pointer py-1.5 [@media(pointer:fine)]:py-0.5 capitalize">
                      {diff}
                    </Label>
                  </div>
                );
              })}
            </RadioGroup>
          </div>

          <div>
            <Label className="mb-3 block">Status</Label>
            <div className="space-y-1 [@media(pointer:fine)]:space-y-2">
              {statuses.map((status) => {
                const inputId = `${idPrefix}-status-${status}`;
                return (
                  <div key={status} className="flex min-h-11 [@media(pointer:fine)]:min-h-0 items-center gap-3 [@media(pointer:fine)]:gap-2">
                    <Checkbox
                      id={inputId}
                      checked={filters.statuses.includes(status)}
                      onCheckedChange={(checked) =>
                        handleStatusChange(status, checked === true)
                      }
                    />
                    <label htmlFor={inputId} className="flex-1 cursor-pointer py-1.5 [@media(pointer:fine)]:py-0.5 text-sm">
                      {statusLabels[status]}
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="mb-3 block">Reward Range (USD)</Label>
            <Slider
              value={filters.rewardRange}
              onValueChange={(value) =>
                setFilters((prev) => ({ ...prev, rewardRange: value as [number, number] }))
              }
              max={10}
              step={0.5}
              className="mt-4"
            />
            <div className="mt-2 flex justify-between text-xs tabular-nums text-muted-foreground">
              <span>${filters.rewardRange[0].toFixed(2)}</span>
              <span>${filters.rewardRange[1].toFixed(2)}</span>
            </div>
          </div>
        </div>

        <SheetFooter className="shrink-0 flex-row gap-3 border-t bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <Button variant="outline" className="flex-1" onClick={handleReset}>
            Reset
          </Button>
          <Button className="flex-1" onClick={handleApply}>
            Apply Filters
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
