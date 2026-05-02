import { dayLabel, groupByDay } from "@/lib/chat";
import type { SupportMessage } from "@/types/support";
import { ChatBubble } from "./ChatBubble";

interface Props {
  messages: SupportMessage[];
  meId: string;
  customerName?: string | null;
  onRemoveAttachment?: (messageId: string) => void;
  removingAttachmentId?: string | null;
}

export function MessageList({
  messages,
  meId,
  customerName,
  onRemoveAttachment,
  removingAttachmentId,
}: Props) {
  if (messages.length === 0) {
    return (
      <div className="text-center text-slate-500 text-sm py-10">No messages yet.</div>
    );
  }
  const groups = groupByDay(messages);
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.dayKey} className="space-y-2">
          <div className="flex items-center justify-center my-3">
            <div className="h-px flex-1 bg-slate-800/80" />
            <span className="px-2 text-[10px] uppercase tracking-widest text-slate-500">
              {dayLabel(group.dayKey)}
            </span>
            <div className="h-px flex-1 bg-slate-800/80" />
          </div>
          {group.messages.map((m) => (
            <ChatBubble
              key={m.id}
              message={m}
              meId={meId}
              onRemoveAttachment={onRemoveAttachment}
              removingAttachmentId={removingAttachmentId}
              authorName={
                m.author_role === "consultant"
                  ? m.author_id === meId
                    ? "You"
                    : "Consultant"
                  : (customerName ?? "User")
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}
