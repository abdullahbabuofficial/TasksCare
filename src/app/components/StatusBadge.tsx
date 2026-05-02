import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";

export type TaskStatus =
  | "available"
  | "pending_review"
  | "in_progress"
  | "submitted"
  | "approved"
  | "rejected"
  | "expired"
  | "paused";

export type TransactionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "processing"
  | "completed";

type Status = TaskStatus | TransactionStatus;

interface StatusBadgeProps {
  status: Status;
  className?: string;
}

const statusConfig: Record<
  Status,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className: string }
> = {
  available: {
    label: "Available",
    variant: "default",
    className: "bg-primary/10 text-primary hover:bg-primary/20",
  },
  pending_review: {
    label: "Pending Review",
    variant: "default",
    className: "bg-warning/10 text-warning hover:bg-warning/20",
  },
  in_progress: {
    label: "In Progress",
    variant: "default",
    className: "bg-info/10 text-info hover:bg-info/20",
  },
  submitted: {
    label: "Submitted",
    variant: "default",
    className: "bg-warning/10 text-warning hover:bg-warning/20",
  },
  approved: {
    label: "Approved",
    variant: "default",
    className: "bg-success/10 text-success hover:bg-success/20",
  },
  rejected: {
    label: "Rejected",
    variant: "destructive",
    className: "bg-destructive/10 text-destructive hover:bg-destructive/20",
  },
  expired: {
    label: "Expired",
    variant: "secondary",
    className: "bg-muted text-muted-foreground",
  },
  paused: {
    label: "Paused",
    variant: "secondary",
    className: "bg-muted text-muted-foreground",
  },
  pending: {
    label: "Pending",
    variant: "default",
    className: "bg-warning/10 text-warning hover:bg-warning/20",
  },
  processing: {
    label: "Processing",
    variant: "default",
    className: "bg-info/10 text-info hover:bg-info/20",
  },
  completed: {
    label: "Completed",
    variant: "default",
    className: "bg-success/10 text-success hover:bg-success/20",
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status];

  return (
    <Badge variant={config.variant} className={cn(config.className, className)}>
      {config.label}
    </Badge>
  );
}
