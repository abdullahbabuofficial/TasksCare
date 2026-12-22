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

  const removeBtn =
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
          "absolute top-1.5 right-1.5 z-10 inline-flex size-7 items-center justify-center rounded-md ring-1 backdrop-blur-sm",
          side === "mine"
            ? "bg-black/35 ring-primary-foreground/25 text-primary-foreground hover:bg-destructive/90 hover:ring-destructive hover:text-destructive-foreground"
            : "bg-background/90 ring-border text-foreground hover:bg-destructive/15 hover:ring-destructive/50",
          "disabled:opacity-50",
        )}
      >
        {removing ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>
    ) : null;

  if (isImage) {
    return (
      <div className="relative mt-2 max-w-xs">
        {removeBtn}
        <a
          href={url ?? "#"}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "block rounded-lg overflow-hidden ring-1",
            side === "mine" ? "ring-primary-foreground/20" : "ring-border",
          )}
        >
          {loading ? (
            <div className="flex items-center justify-center w-full h-32 text-xs text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> Loading image…
            </div>
          ) : url ? (
            <img
              src={url}
              alt={name}
              className="block w-full h-auto max-h-72 object-contain"
              loading="lazy"
            />
          ) : (
            <div className="text-destructive-text text-xs p-3">Image unavailable</div>
          )}
        </a>
      </div>
    );
  }

  return (
    <div className="relative mt-2 inline-block max-w-xs">
      {removeBtn}
      <a
        href={url ?? "#"}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 ring-1 transition",
          side === "mine"
            ? "bg-primary-foreground/10 ring-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/15"
            : "bg-background ring-border hover:bg-muted/40",
        )}
      >
      <FileText className="w-4 h-4 shrink-0 opacity-70" />
      <div className="min-w-0">
        <div className="text-xs font-medium truncate">{name}</div>
        <div className="text-[11px] opacity-75">
          {mime || "file"} · {formatSize(size)}
        </div>
      </div>
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin opacity-70" />
      ) : (
        <Download className="w-3.5 h-3.5 opacity-70" />
      )}
      </a>
    </div>
  );
}
