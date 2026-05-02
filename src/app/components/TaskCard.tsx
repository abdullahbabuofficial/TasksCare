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
  easy: "bg-success/10 text-success",
  medium: "bg-warning/10 text-warning",
  hard: "bg-destructive/10 text-destructive",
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
        "group cursor-pointer overflow-hidden transition-all hover:shadow-md",
        onClick && "active:scale-[0.98]"
      )}
      onClick={onClick}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Icon className="size-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium line-clamp-1">{title}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{typeLabel}</p>
            </div>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1">
              <Zap className="size-3.5 fill-accent text-accent" />
              <span className="font-semibold text-accent">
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
              <Clock className="size-3" />
              {timeLeft}
            </Badge>
          )}
          {slotsAvailable !== undefined && totalSlots && (
            <Badge variant="outline" className="gap-1">
              {slotsAvailable}/{totalSlots} slots
            </Badge>
          )}
        </div>
      </div>
    </Card>
  );
});
