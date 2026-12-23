import { useEffect, useState } from "react";
import { Download, FileText, Loader2, Trash2 } from "lucide-react";
import { getAttachmentSignedUrl } from "@/api/messages";
import { cn } from "@/lib/cn";

interface Props {
  path: string;
  name: string;
  mime: string | null;
  size?: number | null;
  /** Force light or dark theming for the file row. */
  tone?: "light" | "dark";
  /** When set, shows a remove control for the uploader. */
  onRemove?: () => void;
  removing?: boolean;
}

function formatSize(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const RASTER_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

export function AttachmentBlock({
  path,
  name,
  mime,
  size,
  tone = "dark",
  onRemove,
  removing,
}: Props) {
  const isImage = !!mime && RASTER_IMAGE_MIMES.has(mime.toLowerCase());
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAttachmentSignedUrl(path, 300, isImage ? undefined : { download: true })
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, isImage]);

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
          "absolute top-1 right-1 [@media(pointer:fine)]:top-1.5 [@media(pointer:fine)]:right-1.5 z-10 inline-flex min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 items-center justify-center rounded-md",
          "bg-slate-950/85 ring-1 ring-slate-600 text-slate-200 hover:bg-rose-950/90 hover:ring-rose-500/50 hover:text-rose-100",
          "disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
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
      <div className="relative mt-2 w-full max-w-full sm:max-w-xs">
        {removeBtn}
        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center w-full h-32 rounded-lg ring-1 ring-slate-700/40 bg-slate-900/60 text-slate-400 text-xs"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden="true" /> Loading
            image…
          </div>
        ) : url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="block rounded-lg overflow-hidden ring-1 ring-slate-700/40 bg-slate-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <img
              src={url}
              alt={name}
              className="block w-full h-auto max-h-72 object-contain"
              loading="lazy"
            />
          </a>
        ) : (
          <div className="rounded-lg ring-1 ring-slate-700/40 bg-slate-900/60 text-rose-300 text-xs p-3">
            Image unavailable
          </div>
        )}
      </div>
    );
  }

  const fileRowClass = cn(
    "inline-flex w-full max-w-full min-h-11 [@media(pointer:fine)]:min-h-8 items-center gap-2 rounded-lg px-3 py-2 ring-1 transition",
    onRemove != null && "pr-14 [@media(pointer:fine)]:pr-11",
    tone === "dark"
      ? "bg-slate-900/70 ring-slate-700 text-slate-100 hover:bg-slate-800"
      : "bg-background ring-border hover:bg-muted/50",
  );

  return (
    <div className="relative mt-2 block max-w-full sm:max-w-xs">
      {removeBtn}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          download={name}
          className={cn(
            fileRowClass,
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
          )}
        >
          <FileText className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium truncate">{name}</div>
            <div
              className={cn(
                "text-[11px] truncate",
                tone === "dark" ? "text-slate-400" : "text-muted-foreground",
              )}
            >
              {mime || "file"} · {formatSize(size)}
            </div>
          </div>
          <Download className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
        </a>
      ) : (
        <div className={cn(fileRowClass, "opacity-80")}>
          <FileText className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium truncate">{name}</div>
            <div
              className={cn(
                "text-[11px] truncate",
                tone === "dark" ? "text-slate-400" : "text-muted-foreground",
              )}
            >
              {loading ? "Preparing download…" : "Attachment unavailable"}
            </div>
          </div>
          {loading && (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin opacity-70" aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  );
}
