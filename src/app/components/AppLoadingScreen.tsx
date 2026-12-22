import { Loader2 } from "lucide-react";

export function AppLoadingScreen({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen supports-[min-height:100dvh]:min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6"
    >
      <Loader2 className="size-9 animate-spin text-primary" aria-hidden="true" />
      <p className="text-center text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
