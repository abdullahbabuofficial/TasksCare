import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Lock, Send } from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  disabled?: boolean;
  onSubmit: (body: string, internal: boolean) => Promise<void>;
}

export function ChatComposer({ disabled, onSubmit }: Props) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function send() {
    const trimmed = body.trim();
    if (!trimmed || submitting || disabled) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed, internal);
      setBody("");
    } finally {
      setSubmitting(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void send();
    }
  }

  function onFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send();
  }

  return (
    <form
      onSubmit={onFormSubmit}
      className={cn(
        "border-t border-slate-800 bg-slate-950 p-3 flex flex-col gap-2",
        internal && "bg-amber-500/5",
      )}
    >
      <textarea
        rows={3}
        disabled={disabled || submitting}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={
          internal
            ? "Internal note (only visible to consultants & admins)…"
            : "Reply to the user… (Ctrl/⌘+Enter to send)"
        }
        className={cn(
          "w-full resize-none bg-slate-900 border rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2",
          internal
            ? "border-amber-500/40 focus:ring-amber-500/40"
            : "border-slate-700 focus:ring-indigo-500/50",
        )}
      />
      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={internal}
            onChange={(e) => setInternal(e.target.checked)}
            className="accent-amber-500"
          />
          <Lock className="w-3.5 h-3.5" /> Internal note
        </label>
        <button
          type="submit"
          disabled={disabled || submitting || !body.trim()}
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
