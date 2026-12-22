import { Component, type ReactNode, type ErrorInfo } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/app/components/ui/button";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}
interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const message = import.meta.env.DEV
        ? this.state.error?.message || "An unexpected error occurred."
        : "An unexpected error occurred. Please try again, reload the page, or return home.";

      return (
        this.props.fallback ?? (
          <div
            role="alert"
            className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center"
          >
            <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold">Something went wrong</h2>
            <p className="max-w-md text-sm text-muted-foreground">{message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => this.setState({ hasError: false, error: null })}>
                Try again
              </Button>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Reload page
              </Button>
              <Button asChild variant="outline">
                <a href="/">Go to Home</a>
              </Button>
            </div>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
