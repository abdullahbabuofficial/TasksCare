import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

export function TaskCardSkeleton() {
  return (
    <Card className="overflow-hidden p-4" aria-hidden="true">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        </div>
        <Skeleton className="h-5 w-16 shrink-0" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Skeleton className="h-5 w-16 rounded-md" />
        <Skeleton className="h-5 w-20 rounded-md" />
        <Skeleton className="h-5 w-24 rounded-md" />
      </div>
    </Card>
  );
}

export function TransactionItemSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3" aria-hidden="true">
      <Skeleton className="size-9 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-5 w-16 rounded-md" />
        </div>
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="h-2.5 w-24" />
      </div>
      <Skeleton className="h-4 w-16 shrink-0" />
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="size-10 rounded-lg" />
      </div>
    </Card>
  );
}

export function WalletCardSkeleton() {
  return (
    <Card
      className="gap-0 overflow-hidden rounded-2xl border-border/60 shadow-md ring-1 ring-black/5 dark:ring-white/10"
      aria-hidden="true"
    >
      <div className="bg-gradient-to-br from-primary via-primary to-primary-dark p-4 pb-4 dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554] sm:p-6 sm:pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3 w-14 bg-white/20" />
            <Skeleton className="h-8 w-36 bg-white/30 sm:h-10 sm:w-44" />
          </div>
          <Skeleton className="size-10 shrink-0 rounded-2xl bg-white/15 sm:size-12" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-black/10 p-3 dark:bg-black/20 sm:gap-4 sm:p-4">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-16 bg-white/20" />
            <Skeleton className="h-5 w-24 bg-white/25" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-16 bg-white/20" />
            <Skeleton className="h-5 w-24 bg-white/25" />
          </div>
        </div>
      </div>

      <div className="flex gap-2.5 border-t border-border/40 bg-muted/20 p-3 sm:gap-3 sm:p-4">
        <Skeleton className="h-11 flex-1 rounded-xl md:h-10" />
        <Skeleton className="h-11 flex-1 rounded-xl md:h-10" />
      </div>
    </Card>
  );
}

export function TableRowSkeleton({ columns = 4 }: { columns?: number }) {
  return (
    <tr className="border-b">
      {Array.from({ length: columns }).map((_, idx) => (
        <td key={idx} className="p-3">
          <Skeleton className="h-4 w-full" />
        </td>
      ))}
    </tr>
  );
}

export function BlogCardSkeleton() {
  return (
    <Card className="flex flex-col gap-0 overflow-hidden" aria-hidden="true">
      <Skeleton className="h-44 w-full rounded-none bg-muted" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Skeleton className="h-5 w-4/5 bg-muted" />
        <div className="space-y-1.5 pt-1">
          <Skeleton className="h-3.5 w-full bg-muted" />
          <Skeleton className="h-3.5 w-full bg-muted" />
          <Skeleton className="h-3.5 w-2/3 bg-muted" />
        </div>
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-5 w-24 rounded-md bg-muted" />
            <Skeleton className="h-4 w-16 bg-muted" />
          </div>
          <Skeleton className="size-4 rounded-sm bg-muted" />
        </div>
      </div>
    </Card>
  );
}

export function BlogDetailSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6" aria-hidden="true">
      <Skeleton className="h-10 w-24 rounded-md bg-muted md:h-8" />
      <Skeleton className="aspect-[16/9] max-h-[340px] w-full rounded-xl bg-muted" />
      <div className="space-y-3">
        <Skeleton className="h-8 w-4/5 bg-muted sm:h-9" />
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-4 w-28 bg-muted" />
          <Skeleton className="h-4 w-20 bg-muted" />
          <Skeleton className="ml-auto h-7 w-16 rounded-md bg-muted" />
        </div>
      </div>
      <div className="space-y-2.5 pt-2">
        <Skeleton className="h-4 w-full bg-muted" />
        <Skeleton className="h-4 w-11/12 bg-muted" />
        <Skeleton className="h-4 w-full bg-muted" />
        <Skeleton className="h-4 w-4/5 bg-muted" />
        <Skeleton className="h-4 w-full bg-muted" />
        <Skeleton className="h-4 w-3/4 bg-muted" />
      </div>
    </div>
  );
}
