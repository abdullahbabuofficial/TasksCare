import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Lock, Paperclip, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { CannedResponsesMenu } from "./CannedResponsesMenu";

interface Props {
  disabled?: boolean;
  customerName?: string | null;
  ticketSubject?: string | null;
  onSubmit: (body: string, internal: boolean, file: File | null) => Promise<void>;
}

const ALLOWED_MIME =
  "image/png,image/jpeg,image/gif,image/webp,application/pdf";
const MAX_BYTES = 5 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function ChatComposer({ disabled, customerName, ticketSubject, onSubmit }: Props) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function chooseFile(f: File | null) {
    setFileError(null);
    if (!f) {
      setFile(null);
      return;
    }
    if (f.size > MAX_BYTES) {
      setFileError(`File too large (max 5 MB).`);
      return;
    }
    if (!ALLOWED_MIME.split(",").includes(f.type)) {
      setFileError("Unsupported file type. PNG, JPG, GIF, WEBP, or PDF only.");
      return;
    }
    setFile(f);
  }

  async function send() {
    const trimmed = body.trim();
    if ((!trimmed && !file) || submitting || disabled) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed, internal, file);
      setBody("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setSubmitting(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      void send();
    }
  }

  function onFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send();
  }

  function applyCanned(template: string) {
    setBody((prev) => {
      if (!prev.trim()) return template;
      return `${prev.replace(/\s+$/, "")}\n\n${template}`;
    });
    queueMicrotask(() => {
      textareaRef.current?.focus();
    });
  }

  // Auto-grow textarea up to ~6 lines.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [body]);

  return (
    <form
      onSubmit={onFormSubmit}
      className={cn(
        "border-t border-slate-800 bg-slate-950 p-3 flex flex-col gap-2",
        internal && "bg-amber-500/5",
      )}
    >
      <textarea
        ref={textareaRef}
        rows={3}
        disabled={disabled || submitting}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={
          internal
            ? "Internal note (only visible to consultants & admins) — Enter to save, Shift+Enter for new line"
            : "Reply to the user… — Enter to send, Shift+Enter for new line"
        }
        className={cn(
          "w-full resize-none bg-slate-900 border rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2",
          internal
            ? "border-amber-500/40 focus:ring-amber-500/40"
            : "border-slate-700 focus:ring-indigo-500/50",
        )}
      />

      {(file || fileError) && (
        <div
          className={cn(
            "text-xs rounded-md px-2.5 py-1.5 ring-1 flex items-center gap-2",
            fileError
              ? "bg-rose-500/10 ring-rose-500/40 text-rose-200"
              : "bg-slate-900 ring-slate-700 text-slate-200",
          )}
        >
          <Paperclip className="w-3.5 h-3.5 shrink-0 opacity-70" />
          <span className="truncate flex-1">
            {fileError ?? `${file!.name} · ${formatSize(file!.size)}`}
          </span>
          {!fileError && (
            <button
              type="button"
              aria-label="Remove file"
              onClick={() => {
                setFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_MIME}
            className="hidden"
            onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
            title="Attach a file (max 5 MB)"
          >
            <Paperclip className="w-3.5 h-3.5" /> Attach
          </button>

          <CannedResponsesMenu
            onPick={applyCanned}
            customerName={customerName}
            ticketSubject={ticketSubject}
            triggerClassName={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
              "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800",
            )}
            triggerLabel={
              <>
                <Sparkles className="w-3.5 h-3.5" /> Templates
              </>
            }
          />
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={internal}
              onChange={(e) => setInternal(e.target.checked)}
              className="accent-amber-500"
            />
            <Lock className="w-3.5 h-3.5" /> Internal note
          </label>
        </div>
        <button
          type="submit"
          disabled={disabled || submitting || (!body.trim() && !file)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed",
            internal
              ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
              : "bg-indigo-500 hover:bg-indigo-400 text-white",
          )}
        >
          {submitting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          {internal ? "Save note" : "Send reply"}
        </button>
      </div>
    </form>
  );
}
