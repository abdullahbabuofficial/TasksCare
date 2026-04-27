-- Admin RLS policies, announcements table, audit_log
-- Extends: 20260427120000_init_earntask_core.sql

-- Helper: returns true if the calling user has role='admin' in their profile
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
    and role = 'admin'
  );
$$;

comment on function public.is_admin() is 'Returns true if the calling user has role=admin in their profile. Used for RLS policies.';

-- profiles: admins can read/update all rows
create policy "profiles_select_admin"
  on public.profiles for select
  using (public.is_admin());

create policy "profiles_update_admin"
  on public.profiles for update
  using (public.is_admin());

-- tasks: admins can select all, update (moderation), delete
create policy "tasks_select_admin"
  on public.tasks for select
  using (public.is_admin());

create policy "tasks_update_admin"
  on public.tasks for update
  using (public.is_admin());

create policy "tasks_delete_admin"
  on public.tasks for delete
  using (public.is_admin());

-- task_submissions: admins can select all, update (approve/reject)
create policy "submissions_select_admin"
  on public.task_submissions for select
  using (public.is_admin());

create policy "submissions_update_admin"
  on public.task_submissions for update
  using (public.is_admin());

-- transactions: admins can select all, insert (wallet adjustments)
create policy "transactions_select_admin"
  on public.transactions for select
  using (public.is_admin());

create policy "transactions_insert_admin"
  on public.transactions for insert
  with check (public.is_admin());

-- referrals: admins can select all
create policy "referrals_select_admin"
  on public.referrals for select
  using (public.is_admin());

-- notifications: admins can insert (system notifications)
create policy "notifications_insert_admin"
  on public.notifications for insert
  with check (public.is_admin());

-- Announcements table
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  type text not null default 'info' check (type in ('info', 'warning', 'success', 'promotion')),
  active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

alter table public.announcements enable row level security;

-- All authenticated users can read active announcements
create policy "announcements_select_active"
  on public.announcements for select
  using (auth.role() = 'authenticated' and active = true);

-- Admins have full access to announcements
create policy "announcements_admin"
  on public.announcements for all
  using (public.is_admin())
  with check (public.is_admin());

-- Audit log table
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  target_table text,
  target_id uuid,
  details jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_actor on public.audit_log (actor_id, created_at desc);
create index if not exists idx_audit_log_action on public.audit_log (action, created_at desc);

alter table public.audit_log enable row level security;

-- Only admins can read the audit log
create policy "audit_log_select_admin"
  on public.audit_log for select
  using (public.is_admin());

-- Admins and system can insert into audit log
create policy "audit_log_insert_admin"
  on public.audit_log for insert
  with check (public.is_admin());

-- To promote a user to admin, run:
-- update public.profiles set role = 'admin' where email = 'your-admin@example.com';
