import { cn } from "@/lib/cn";
import { fullTime, relativeTime } from "@/lib/format";
import type { SupportMessage } from "@/types/support";

interface Props {
  message: SupportMessage;
  authorName?: string | null;
}

export function ChatBubble({ message, authorName }: Props) {
  const isConsultant = message.author_role === "consultant";
  const isUser = message.author_role === "user";
  const isSystem = message.author_role === "system";

  if (isSystem) {
    return (
      <div className="text-center text-[11px] text-slate-500 py-2">
        {message.body} · {relativeTime(message.created_at)}
      </div>
    );
  }

  return (
    <div className={cn("flex w-full", isConsultant ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm border whitespace-pre-wrap break-words",
          isConsultant && !message.internal && "bg-indigo-500 text-white border-indigo-400/40",
          isConsultant &&
            message.internal &&
            "bg-amber-500/15 text-amber-100 border-amber-500/40",
          isUser && "bg-slate-800 text-slate-100 border-slate-700",
        )}
      >
        {message.internal && (
          <div className="text-[10px] uppercase tracking-wider font-semibold text-amber-300 mb-1">
            Internal note
          </div>
        )}
        <div className="text-sm leading-relaxed">{message.body}</div>
        <div
          className={cn(
            "mt-1 flex items-center justify-end gap-2 text-[10px]",
            isConsultant && !message.internal ? "text-indigo-200/80" : "text-slate-400",
          )}
          title={fullTime(message.created_at)}
        >
          <span>{authorName ?? (isConsultant ? "You" : "User")}</span>
          <span>·</span>
          <span>{relativeTime(message.created_at)}</span>
        </div>
      </div>
    </div>
  );
}
