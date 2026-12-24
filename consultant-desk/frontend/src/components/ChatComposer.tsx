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
    if (e.key !== "Enter") return;
    if (e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    const isFinePointer =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: fine)").matches;
    if (!isFinePointer) return;
    e.preventDefault();
    void send();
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

  // Fallback auto-grow up to max-h-28 (112px) for browsers without CSS `field-sizing: content`.
  useEffect(() => {
    if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [body]);

  return (
    <form
      onSubmit={onFormSubmit}
      className={cn(
        "shrink-0 border-t border-[#1c2541] bg-[#0f1729] pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] flex flex-col gap-2 transition-colors",
        internal && "bg-amber-500/[0.06] border-amber-500/30",
      )}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        disabled={disabled || submitting}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label={internal ? "Internal note" : "Reply message"}
        placeholder={
          internal
            ? "Internal note (staff only)…"
            : "Reply to the user…"
        }
        className={cn(
          "composer-textarea w-full min-h-11 max-h-28 overflow-y-auto resize-none bg-[#0a0e1a] border rounded-xl px-3.5 py-2.5 text-base sm:text-sm [@media(pointer:coarse)]:text-base leading-snug text-slate-100 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2",
          internal
            ? "border-amber-500/45 focus:border-amber-400 focus:ring-amber-500/35"
            : "border-[#2d3b5e] hover:border-[#475569] focus:border-blue-500 focus:ring-blue-500/35",
        )}
      />

      {(file || fileError) && (
        <div
          role={fileError ? "alert" : "status"}
          className={cn(
            "text-xs rounded-lg pl-2.5 pr-1 py-1 ring-1 flex items-center gap-2 min-w-0",
            fileError
              ? "bg-rose-500/10 ring-rose-500/40 text-rose-200"
              : "bg-[#131d33] ring-[#2d3b5e] text-slate-200",
          )}
        >
          <Paperclip className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <span className="truncate flex-1 min-w-0">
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
              className="inline-flex min-w-11 min-h-11 [@media(pointer:fine)]:min-w-7 [@media(pointer:fine)]:min-h-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 sm:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_MIME}
          className="hidden"
          onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          disabled={disabled || submitting}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach a file"
          className="inline-flex items-center justify-center gap-1.5 min-w-11 min-h-11 [@media(pointer:fine)]:min-w-9 [@media(pointer:fine)]:min-h-9 rounded-lg border border-[#2d3b5e] bg-[#131d33] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1a2440] disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 shrink-0"
          title="Attach a file (max 5 MB)"
        >
          <Paperclip className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Attach</span>
        </button>

        <CannedResponsesMenu
          onPick={applyCanned}
          customerName={customerName}
          ticketSubject={ticketSubject}
          disabled={disabled || submitting}
          triggerAriaLabel="Canned responses"
          triggerClassName={cn(
            "inline-flex items-center justify-center gap-1.5 min-w-11 min-h-11 [@media(pointer:fine)]:min-w-9 [@media(pointer:fine)]:min-h-9 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors shrink-0",
            "border-[#2d3b5e] bg-[#131d33] text-slate-200 hover:bg-[#1a2440] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
          )}
          triggerLabel={
            <>
              <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Templates</span>
            </>
          }
        />

        <button
          type="button"
          disabled={disabled || submitting}
          aria-pressed={internal}
          aria-label="Internal note"
          title={internal ? "Internal note enabled (staff only)" : "Toggle internal note"}
          onClick={() => setInternal((v) => !v)}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 min-w-11 min-h-11 [@media(pointer:fine)]:min-w-9 [@media(pointer:fine)]:min-h-9 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 shrink-0",
            internal
              ? "border-amber-500/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/25"
              : "border-[#2d3b5e] bg-[#131d33] text-slate-300 hover:bg-[#1a2440] hover:text-slate-100",
          )}
        >
          <Lock className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Internal note</span>
        </button>

        <div className="ml-auto flex items-center gap-2.5 shrink-0">
          <span className="hidden md:inline text-[11px] text-slate-500 select-none">
            Enter to send
          </span>
          <button
            type="submit"
            disabled={disabled || submitting || (!body.trim() && !file)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 min-w-11 min-h-11 [@media(pointer:fine)]:min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 shrink-0",
              internal
                ? "bg-amber-500 hover:bg-amber-400 text-[#0a0e1a]"
                : "bg-[#0057d9] hover:bg-[#1a6ef0] text-white",
            )}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{internal ? "Save" : "Send"}</span>
            <span className="hidden sm:inline">{internal ? " note" : " reply"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
