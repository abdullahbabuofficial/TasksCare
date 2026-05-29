import { useState } from "react";
import { Filter } from "lucide-react";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Checkbox } from "./ui/checkbox";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Slider } from "./ui/slider";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "./ui/sheet";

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
    "survey",
    "review",
    "data_entry",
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
    survey: "Survey",
    review: "Review",
    data_entry: "Data Entry",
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
  };

  const handleApply = () => {
    onApply(filters);
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Open filters">
          <Filter className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div>
            <Label className="mb-3 block">Task Type</Label>
            <div className="space-y-2">
              {taskTypes.map((type) => (
                <div key={type} className="flex items-center space-x-2">
                  <Checkbox
                    id={type}
                    checked={filters.taskTypes.includes(type)}
                    onCheckedChange={(checked) =>
                      handleTaskTypeChange(type, checked as boolean)
                    }
                  />
                  <label htmlFor={type} className="text-sm cursor-pointer">
                    {taskTypeLabels[type]}
                  </label>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label className="mb-3 block">Difficulty</Label>
            <RadioGroup value={filters.difficulty} onValueChange={(value) => setFilters((prev) => ({ ...prev, difficulty: value }))}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="all" />
                <Label htmlFor="all" className="cursor-pointer">
                  All
                </Label>
              </div>
              {difficulties.map((diff) => (
                <div key={diff} className="flex items-center space-x-2">
                  <RadioGroupItem value={diff} id={diff} />
                  <Label htmlFor={diff} className="cursor-pointer capitalize">
                    {diff}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <div>
            <Label className="mb-3 block">Status</Label>
            <div className="space-y-2">
              {statuses.map((status) => (
                <div key={status} className="flex items-center space-x-2">
                  <Checkbox
                    id={status}
                    checked={filters.statuses.includes(status)}
                    onCheckedChange={(checked) =>
                      handleStatusChange(status, checked as boolean)
                    }
                  />
                  <label htmlFor={status} className="text-sm cursor-pointer">
                    {statusLabels[status]}
                  </label>
                </div>
              ))}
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
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>${filters.rewardRange[0].toFixed(2)}</span>
              <span>${filters.rewardRange[1].toFixed(2)}</span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={handleReset}>
              Reset
            </Button>
            <Button className="flex-1" onClick={handleApply}>
              Apply Filters
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
