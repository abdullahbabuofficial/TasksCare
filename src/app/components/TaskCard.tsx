import React from "react";
import {
  Clock,
  Zap,
  Instagram,
  Youtube,
  Facebook,
  Globe,
  FileText,
  Camera,
  Star,
  BarChart,
  Search,
  Compass,
  PlayCircle,
  Layers,
  Heart,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Icon3D } from "./ui/icon-3d";
import { StatusBadge, TaskStatus } from "./StatusBadge";
import { Currency, formatCurrency } from "./CurrencyToggle";
import { cn } from "@/lib/utils";

export type TaskType =
  | "app_install"
  | "website_signup"
  | "social_follow"
  | "facebook_like"
  | "youtube_subscribe"
  | "screenshot"
  | "survey"
  | "review"
  | "data_entry"
  | "cpa_offer"
  // Advertiser-client templates (richer, multi-step instructions)
  | "google_search_visit"
  | "website_visit_browse"
  | "video_watch_engage"
  | "multi_page_tour"
  | "brand_engagement";

interface TaskCardProps {
  id: string;
  title: string;
  type: TaskType;
  reward: number;
  currency: Currency;
  status?: TaskStatus;
  timeLeft?: string;
  difficulty?: "easy" | "medium" | "hard";
  slotsAvailable?: number;
  totalSlots?: number;
  onClick?: () => void;
}

const taskTypeIcons: Record<TaskType, { icon: LucideIcon; label: string }> = {
  app_install: { icon: Globe, label: "App Install" },
  website_signup: { icon: Globe, label: "Signup" },
  social_follow: { icon: Instagram, label: "Follow" },
  facebook_like: { icon: Facebook, label: "FB Like" },
  youtube_subscribe: { icon: Youtube, label: "Subscribe" },
  screenshot: { icon: Camera, label: "Screenshot" },
  survey: { icon: FileText, label: "Survey" },
  review: { icon: Star, label: "Review" },
  data_entry: { icon: FileText, label: "Data Entry" },
  cpa_offer: { icon: BarChart, label: "CPA" },
  google_search_visit: { icon: Search, label: "Search & Visit" },
  website_visit_browse: { icon: Compass, label: "Site Browse" },
  video_watch_engage: { icon: PlayCircle, label: "Video Watch" },
  multi_page_tour: { icon: Layers, label: "Page Tour" },
  brand_engagement: { icon: Heart, label: "Brand Engage" },
};

const difficultyColors = {
  easy: "bg-success/10 text-success-text",
  medium: "bg-warning/10 text-warning-text",
  hard: "bg-destructive/10 text-destructive-text",
};

export const TaskCard = React.memo(function TaskCard({
  title,
  type,
  reward,
  currency,
  status,
  timeLeft,
  difficulty = "easy",
  slotsAvailable,
  totalSlots,
  onClick,
}: TaskCardProps) {
  const { icon: Icon, label: typeLabel } = taskTypeIcons[type];

  return (
    <Card
      className={cn(
        "group gap-0 overflow-hidden border-border/70 transition-all dark:border-white/[0.09]",
        onClick &&
          "cursor-pointer touch-manipulation hover:border-primary/40 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      )}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Icon3D
              icon={Icon}
              variant="primary"
              size="md"
              interactive={Boolean(onClick)}
            />
            <div className="min-w-0 flex-1">
              <h3 className="font-medium line-clamp-1">{title}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{typeLabel}</p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="flex shrink-0 items-center gap-1">
              <Zap className="size-3.5 shrink-0 fill-accent text-accent-text" aria-hidden="true" />
              <span className="shrink-0 font-semibold tabular-nums text-accent-text">
                {formatCurrency(reward, currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {status && <StatusBadge status={status} />}
          <Badge variant="outline" className={difficultyColors[difficulty]}>
            {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}
          </Badge>
          {timeLeft && (
            <Badge variant="outline" className="gap-1">
              <Clock className="size-3" aria-hidden="true" />
              {timeLeft}
            </Badge>
          )}
          {slotsAvailable !== undefined && totalSlots && (
            <Badge variant="outline" className="gap-1 tabular-nums">
              {slotsAvailable}/{totalSlots} slots
            </Badge>
          )}
        </div>
      </div>
    </Card>
  );
});
