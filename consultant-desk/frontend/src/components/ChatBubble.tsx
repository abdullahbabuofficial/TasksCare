import { Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import { fullTime, relativeTime } from "@/lib/format";
import type { SupportMessage } from "@/types/support";
import { AttachmentBlock } from "./AttachmentBlock";

interface Props {
  message: SupportMessage;
  authorName?: string | null;
  meId?: string;
  onRemoveAttachment?: (messageId: string) => void;
  removingAttachmentId?: string | null;
}

export function ChatBubble({
  message,
  authorName,
  meId,
  onRemoveAttachment,
  removingAttachmentId,
}: Props) {
  const isConsultant = message.author_role === "consultant";
  const isUser = message.author_role === "user";
  const isSystem = message.author_role === "system";

  if (isSystem) {
    return (
      <div className="flex justify-center py-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1c2541] bg-[#0f1729] px-3 py-1 text-[11px] text-slate-400">
          <span>{message.body}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{relativeTime(message.created_at)}</span>
        </span>
      </div>
    );
  }

  const hideBodyAsRedundant =
    message.body === "(attachment)" && !!message.attachment_path;
  const hasBody = !!message.body && !hideBodyAsRedundant;
  const hasAttachment = !!message.attachment_path;
  const canRemoveAttachment =
    !!meId &&
    message.author_id === meId &&
    hasAttachment &&
    onRemoveAttachment != null;

  return (
    <div className={cn("flex w-full", isConsultant ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "min-w-0 max-w-[85%] sm:max-w-[80%] px-4 py-2.5 shadow-sm border",
          isConsultant &&
            !message.internal &&
            "bg-[#0057d9] text-white border-blue-400/30 rounded-2xl rounded-br-md",
          isConsultant &&
            message.internal &&
            "bg-amber-500/15 text-amber-100 border-amber-500/35 rounded-2xl rounded-br-md",
          isUser &&
            "bg-[#131d33] text-slate-100 border-[#233152] rounded-2xl rounded-bl-md",
        )}
      >
        {message.internal && (
          <div className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider font-semibold text-amber-300 mb-1">
            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Internal note</span>
          </div>
        )}
        {hasBody && (
          <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {message.body}
          </div>
        )}
        {hasAttachment && (
          <AttachmentBlock
            path={message.attachment_path!}
            name={message.attachment_name ?? "attachment"}
            mime={message.attachment_mime ?? null}
            size={message.attachment_size}
            tone="dark"
            onRemove={
              canRemoveAttachment ? () => onRemoveAttachment!(message.id) : undefined
            }
            removing={removingAttachmentId === message.id}
          />
        )}
        <div
          className={cn(
            "mt-1 min-w-0 flex items-center justify-end gap-1.5 text-[11px]",
            isConsultant && !message.internal ? "text-blue-100/90" : "text-slate-400",
          )}
          title={fullTime(message.created_at)}
        >
          <span className="min-w-0 truncate">
            {authorName ?? (isConsultant ? "You" : "User")}
          </span>
          <span className="shrink-0" aria-hidden="true">·</span>
          <span className="shrink-0 tabular-nums">{relativeTime(message.created_at)}</span>
        </div>
      </div>
    </div>
  );
}
