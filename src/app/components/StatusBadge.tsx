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
    className: "bg-primary/10 text-primary",
  },
  pending_review: {
    label: "Pending Review",
    variant: "default",
    className: "bg-warning/10 text-warning-text",
  },
  in_progress: {
    label: "In Progress",
    variant: "default",
    className: "bg-info/10 text-info",
  },
  submitted: {
    label: "Submitted",
    variant: "default",
    className: "bg-warning/10 text-warning-text",
  },
  approved: {
    label: "Approved",
    variant: "default",
    className: "bg-success/10 text-success-text",
  },
  rejected: {
    label: "Rejected",
    variant: "destructive",
    className: "bg-destructive/10 text-destructive-text",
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
    className: "bg-warning/10 text-warning-text",
  },
  processing: {
    label: "Processing",
    variant: "default",
    className: "bg-info/10 text-info",
  },
  completed: {
    label: "Completed",
    variant: "default",
    className: "bg-success/10 text-success-text",
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] ?? {
    label: String(status ?? "Unknown")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase()),
    variant: "secondary" as const,
    className: "bg-muted text-muted-foreground",
  };

  return (
    <Badge variant={config.variant} className={cn(config.className, className)}>
      {config.label}
    </Badge>
  );
}
