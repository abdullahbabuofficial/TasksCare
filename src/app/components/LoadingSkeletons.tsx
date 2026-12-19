import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

export function TaskCardSkeleton() {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 flex-1">
          <Skeleton className="size-12 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-6 w-16" />
      </div>
      <div className="mt-4 flex gap-2">
        <Skeleton className="h-6 w-20" />
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-6 w-24" />
      </div>
    </Card>
  );
}

export function TransactionItemSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
      <Skeleton className="size-10 rounded-lg" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="h-5 w-16" />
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
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-primary to-primary-dark p-6">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24 bg-white/20" />
            <Skeleton className="h-10 w-32 bg-white/30" />
          </div>
          <Skeleton className="size-10 rounded-full bg-white/20" />
        </div>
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
      <Skeleton className="h-8 w-24 rounded-md bg-muted" />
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
