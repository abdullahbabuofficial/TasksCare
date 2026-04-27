-- EarnTask Pro — core schema + RLS
-- Apply with: supabase db push (CLI) or SQL editor

create extension if not exists pgcrypto;

-- Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'user' check (role in ('user', 'agent', 'admin')),
  kyc_status text not null default 'pending' check (kyc_status in ('pending', 'approved', 'rejected')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  currency text not null default 'USD' check (currency in ('USD', 'BDT')),
  wallet_usd numeric(18, 4) not null default 0,
  wallet_bdt numeric(18, 4) not null default 0,
  referral_code text unique,
  referred_by uuid references public.profiles (id),
  avatar_url text,
  level int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_referral_code on public.profiles (referral_code);
create index if not exists idx_profiles_referred_by on public.profiles (referred_by);

-- Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id),
  title text not null,
  type text not null,
  description text not null,
  reward_usd numeric(18, 4) not null,
  status text not null default 'open',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  slots_available int not null default 0,
  total_slots int not null default 0,
  time_left_label text,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  requirements jsonb default '[]'::jsonb
);

create index if not exists idx_tasks_status on public.tasks (status);
create index if not exists idx_tasks_created_by on public.tasks (created_by);

-- Submissions
create table if not exists public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  proof_url text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'flagged')),
  reward_usd numeric(18, 4) not null default 0,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  rejection_reason text
);

create index if not exists idx_submissions_task on public.task_submissions (task_id);
create index if not exists idx_submissions_user on public.task_submissions (user_id);

-- Wallet ledger
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  type text not null,
  amount_usd numeric(18, 4) not null,
  status text not null default 'completed',
  description text,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user on public.transactions (user_id, created_at desc);

-- Referrals
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  referrer_id uuid not null references public.profiles (id),
  level int not null check (level between 1 and 3),
  joined_at timestamptz not null default now()
);

create index if not exists idx_referrals_referrer on public.referrals (referrer_id);

-- Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  n_type text not null,
  title text not null,
  body text not null,
  read boolean not null default false,
  data jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications (user_id, read, created_at desc);

-- RLS
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_submissions enable row level security;
alter table public.transactions enable row level security;
alter table public.referrals enable row level security;
alter table public.notifications enable row level security;

-- Profiles: users read/update self; admins (role in JWT custom claim) need service role or separate admin policy
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Tasks: list open tasks for any authenticated user; full access for owner/agent
create policy "tasks_select_published"
  on public.tasks for select
  using (auth.role() = 'authenticated');

create policy "tasks_insert_owner"
  on public.tasks for insert
  with check (auth.uid() = created_by);

create policy "tasks_update_owner"
  on public.tasks for update
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

-- Submissions
create policy "submissions_select_own"
  on public.task_submissions for select
  using (auth.uid() = user_id or auth.uid() in (select t.created_by from public.tasks t where t.id = task_id));

create policy "submissions_insert_self"
  on public.task_submissions for insert
  with check (auth.uid() = user_id);

-- Transactions: own only
create policy "transactions_select_own"
  on public.transactions for select
  using (auth.uid() = user_id);

-- Referrals: own tree
create policy "referrals_select_own"
  on public.referrals for select
  using (auth.uid() = user_id or auth.uid() = referrer_id);

-- Notifications
create policy "notifications_all_own"
  on public.notifications for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- When new user signs up, create profile (optional trigger — implement via Edge or dashboard)
comment on table public.profiles is 'App profile; create row on signup via trigger or app code.';
