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

export function AttachmentBlock({
  path,
  name,
  mime,
  size,
  tone = "dark",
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
        title="Remove attachment"
        disabled={removing}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        }}
        className={cn(
          "absolute top-1.5 right-1.5 z-10 inline-flex size-7 items-center justify-center rounded-md",
          "bg-slate-950/80 ring-1 ring-slate-600 text-slate-200 hover:bg-rose-950/90 hover:ring-rose-500/50 hover:text-rose-100",
          "disabled:opacity-50",
        )}
      >
        {removing ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Trash2 className="w-3.5 h-3.5" />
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
          className="block rounded-lg overflow-hidden ring-1 ring-slate-700/40 bg-slate-900/60"
        >
          {loading ? (
            <div className="flex items-center justify-center w-full h-32 text-slate-500 text-xs">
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
            <div className="text-rose-300 text-xs p-3">Image unavailable</div>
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
          tone === "dark"
            ? "bg-slate-900/70 ring-slate-700 text-slate-100 hover:bg-slate-800"
            : "bg-background ring-border hover:bg-muted/50",
        )}
      >
      <FileText className="w-4 h-4 shrink-0 opacity-70" />
      <div className="min-w-0">
        <div className="text-xs font-medium truncate">{name}</div>
        <div className={cn("text-[10px]", tone === "dark" ? "text-slate-400" : "text-muted-foreground")}>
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
