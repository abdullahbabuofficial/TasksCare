/**
 * Renders an attachment row inside a SupportChatDialog message bubble.
 * Image MIME types render as a 16:9-cap thumbnail with a signed URL;
 * other types render as a download row.
 *
 * Companion: `consultant-desk/frontend/src/components/AttachmentBlock.tsx`
 * is the same idea on the operator side. Both call
 * `support-attachments` storage with short-lived signed URLs.
 */

import { useEffect, useState } from "react";
import { Download, FileText, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAttachmentSignedUrl } from "@/lib/api/supportApi";

interface Props {
  path: string;
  name: string;
  mime: string | null;
  size?: number | null;
  /** "mine" bubble = primary tone; "theirs" = muted tone */
  side?: "mine" | "theirs";
  onRemove?: () => void;
  removing?: boolean;
}

function formatSize(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function SupportAttachmentBlock({
  path,
  name,
  mime,
  size,
  side = "theirs",
  onRemove,
  removing,
}: Props) {
  const isImage = !!mime && mime.startsWith("image/");
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAttachmentSignedUrl(path)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const renderRemoveBtn = (layout: "overlay" | "sibling") =>
    onRemove != null ? (
      <button
        type="button"
        aria-label="Remove attachment"
        title="Remove attachment"
        disabled={removing}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        }}
        className={cn(
          "inline-flex size-11 [@media(pointer:fine)]:size-8 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-md ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50",
          layout === "overlay"
            ? "absolute top-1.5 right-1.5 z-10 backdrop-blur-sm bg-slate-950/75 ring-white/25 text-white hover:bg-destructive hover:ring-destructive hover:text-destructive-foreground"
            : side === "mine"
              ? "bg-primary-foreground/10 ring-primary-foreground/20 text-primary-foreground hover:bg-destructive/90 hover:ring-destructive hover:text-destructive-foreground"
              : "bg-background/90 ring-border text-foreground hover:bg-destructive/15 hover:ring-destructive/50",
        )}
      >
        {removing ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="size-3.5" aria-hidden="true" />
        )}
      </button>
    ) : null;

  if (isImage) {
    return (
      <div className="relative mt-2 w-full max-w-[min(20rem,100%)]">
        {renderRemoveBtn("overlay")}
        <a
          href={url ?? "#"}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "block overflow-hidden rounded-lg ring-1",
            side === "mine" ? "ring-primary-foreground/20" : "ring-border",
          )}
        >
          {loading ? (
            <div
              className={cn(
                "flex h-32 w-full items-center justify-center text-xs",
                side === "mine"
                  ? "bg-primary-foreground/10 text-primary-foreground/85"
                  : "bg-background/60 text-muted-foreground",
              )}
            >
              <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden="true" /> Loading image…
            </div>
          ) : url ? (
            <img
              src={url}
              alt={name}
              className="block h-auto max-h-72 w-full object-contain"
              loading="lazy"
            />
          ) : (
            <div className="rounded-lg bg-card/95 p-3 text-xs text-destructive-text">
              Image unavailable
            </div>
          )}
        </a>
      </div>
    );
  }

  return (
    <div className="mt-2 flex w-full max-w-[min(20rem,100%)] items-center gap-1.5">
      <a
        href={url ?? "#"}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "inline-flex min-h-11 [@media(pointer:fine)]:min-h-0 min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-lg px-3 py-2 ring-1 transition",
          side === "mine"
            ? "bg-primary-foreground/10 ring-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/15"
            : "bg-background ring-border hover:bg-muted/40",
        )}
      >
        <FileText className="size-4 shrink-0 opacity-70" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium">{name}</div>
          <div className="truncate text-[11px] opacity-75">
            {mime || "file"} · {formatSize(size)}
          </div>
        </div>
        {loading ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin opacity-70" aria-hidden="true" />
        ) : (
          <Download className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
        )}
      </a>
      {renderRemoveBtn("sibling")}
    </div>
  );
}
