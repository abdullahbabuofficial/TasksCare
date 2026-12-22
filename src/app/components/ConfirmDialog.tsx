import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { buttonVariants } from "./ui/button";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "destructive" | "default";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "destructive",
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = React.useState(false);
  const mountedRef = React.useRef(true);
  const openRef = React.useRef(open);
  openRef.current = open;

  const isBusy = loading || pending;

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    if (!open) {
      setPending(false);
    }
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isBusy) return;
    onOpenChange(nextOpen);
  };

  const handleConfirm = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (isBusy) return;

    let result: void | Promise<void>;
    try {
      result = onConfirm();
    } catch (err) {
      console.error("[ConfirmDialog] Confirmation failed:", err);
      return;
    }

    if (result && typeof (result as PromiseLike<void>).then === "function") {
      setPending(true);
      Promise.resolve(result)
        .then(() => {
          if (!mountedRef.current) return;
          setPending(false);
          if (openRef.current) {
            onOpenChange(false);
          }
        })
        .catch((err) => {
          console.error("[ConfirmDialog] Confirmation failed:", err);
          if (mountedRef.current) {
            setPending(false);
          }
        });
      return;
    }

    if (openRef.current) {
      onOpenChange(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isBusy}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={isBusy}
            aria-busy={isBusy || undefined}
            className={
              variant === "destructive"
                ? buttonVariants({ variant: "destructive" })
                : undefined
            }
          >
            {isBusy && (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            )}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
