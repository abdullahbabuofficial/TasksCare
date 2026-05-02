export type TicketStatus =
  | "open"
  | "pending_user"
  | "pending_staff"
  | "resolved"
  | "closed";

export type TicketPriority = "low" | "normal" | "high" | "urgent";

export type TicketSource = "app" | "web" | "contact_form";

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  category: string | null;
  priority: TicketPriority | string;
  status: TicketStatus | string;
  source: TicketSource | string;
  assignee_id: string | null;
  created_at: string;
  updated_at: string;
  last_message_at: string;
}

export type MessageAuthorRole = "user" | "consultant" | "system";

export interface SupportMessage {
  id: string;
  ticket_id: string;
  author_id: string | null;
  author_role: MessageAuthorRole | string;
  body: string;
  internal: boolean;
  created_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;
}

export interface ProfileLite {
  id: string;
  email: string | null;
  full_name: string | null;
  role: "user" | "agent" | "admin" | "consultant" | string;
  avatar_url: string | null;
  status?: string;
  kyc_status?: string;
  wallet_usd?: number | string;
  wallet_bdt?: number | string;
  currency?: string;
  level?: number;
  created_at?: string;
}

export type InboxFilter = "mine" | "unassigned" | "all";
