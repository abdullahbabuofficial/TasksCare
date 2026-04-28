-- Migration: agent_upgrade_requests table
-- Stores user requests to be upgraded to agent role

create table if not exists public.agent_upgrade_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  business_name text not null,
  contact_number text not null,
  email         text not null,
  address       text,
  description   text,
  kyc_document_url text,
  status        text not null default 'pending'
                  check (status in ('pending', 'approved', 'rejected')),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);

-- One pending request per user at a time
create unique index if not exists agent_upgrade_requests_user_pending_idx
  on public.agent_upgrade_requests (user_id)
  where status = 'pending';

-- RLS
alter table public.agent_upgrade_requests enable row level security;

-- Users can insert their own requests
create policy "Users can submit upgrade requests"
  on public.agent_upgrade_requests for insert
  with check (auth.uid() = user_id);

-- Users can view their own requests
create policy "Users can view own upgrade requests"
  on public.agent_upgrade_requests for select
  using (auth.uid() = user_id or is_admin());

-- Only admins can update (approve/reject)
create policy "Admins can update upgrade requests"
  on public.agent_upgrade_requests for update
  using (is_admin());
