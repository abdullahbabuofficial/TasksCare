-- TasksCare Events & Prize Milestones
--
-- Adds two tables (events + event_claims), the matching RLS, four
-- SECURITY DEFINER RPCs that drive the worker -> admin claim flow, an
-- `event-images` Storage bucket for admin-uploaded prize photos, and seeds
-- the ten initial milestone prizes (100 tasks → AirPods through 50 000 tasks
-- → Tesla Model 3) using stable Unsplash photo URLs.
--
-- The progress check counts approved task_submissions for the worker, so
-- once the migration lands, every existing user gets accurate progress on
-- the Earn-and-Win page without any backfill.

-- ─── 1. events ────────────────────────────────────────────────────────────────

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  prize_name text not null,
  prize_image_url text,
  prize_value_usd numeric(12, 2) not null default 0,
  description text,
  threshold_tasks integer not null check (threshold_tasks > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_active_threshold
  on public.events (active, threshold_tasks);

create index if not exists idx_events_sort_order
  on public.events (sort_order, threshold_tasks);

alter table public.events enable row level security;

drop policy if exists events_select_active on public.events;
create policy events_select_active
  on public.events
  for select
  using (auth.role() = 'authenticated' and (active = true or public.is_admin()));

drop policy if exists events_admin_all on public.events;
create policy events_admin_all
  on public.events
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- updated_at trigger
create or replace function public.events_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_events_set_updated_at on public.events;
create trigger trg_events_set_updated_at
  before update on public.events
  for each row
  execute function public.events_set_updated_at();

-- ─── 2. event_claims ──────────────────────────────────────────────────────────

create table if not exists public.event_claims (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'shipped')),
  shipping_name text,
  shipping_phone text,
  shipping_address text,
  shipping_city text,
  shipping_country text,
  shipping_notes text,
  rejection_reason text,
  tracking_id text,
  claimed_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null
);

create index if not exists idx_event_claims_user
  on public.event_claims (user_id, claimed_at desc);

create index if not exists idx_event_claims_event_status
  on public.event_claims (event_id, status, claimed_at desc);

-- A user can only have one active (non-rejected) claim per event. After a
-- rejection they may submit a new claim if the admin asks them to update
-- their shipping details, etc.
create unique index if not exists event_claims_unique_active_per_user_event
  on public.event_claims (event_id, user_id)
  where status <> 'rejected';

alter table public.event_claims enable row level security;

drop policy if exists event_claims_select_own on public.event_claims;
create policy event_claims_select_own
  on public.event_claims
  for select
  using (auth.uid() = user_id);

drop policy if exists event_claims_select_admin on public.event_claims;
create policy event_claims_select_admin
  on public.event_claims
  for select
  using (public.is_admin());

drop policy if exists event_claims_admin_update on public.event_claims;
create policy event_claims_admin_update
  on public.event_claims
  for update
  using (public.is_admin())
  with check (public.is_admin());

-- Inserts always go through claim_event_prize() — RLS does not need a user
-- INSERT policy because the SECURITY DEFINER RPC bypasses it.

-- ─── 3. claim_event_prize RPC ─────────────────────────────────────────────────

create or replace function public.claim_event_prize(
  p_event_id        uuid,
  p_shipping_name   text,
  p_shipping_phone  text,
  p_shipping_address text,
  p_shipping_city   text,
  p_shipping_country text,
  p_shipping_notes  text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_event   record;
  v_caller  record;
  v_completed integer;
  v_existing  uuid;
  v_claim_id  uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select role, status into v_caller
  from public.profiles
  where id = v_user_id;

  if not found then
    raise exception 'Profile not found';
  end if;
  if v_caller.role <> 'user' then
    raise exception 'Only worker accounts can claim event prizes';
  end if;
  if v_caller.status <> 'active' then
    raise exception 'Account is not active';
  end if;

  if length(coalesce(trim(p_shipping_name), '')) < 2 then
    raise exception 'Shipping name is required';
  end if;
  if length(coalesce(trim(p_shipping_phone), '')) < 4 then
    raise exception 'Shipping phone is required';
  end if;
  if length(coalesce(trim(p_shipping_address), '')) < 4 then
    raise exception 'Shipping address is required';
  end if;
  if length(coalesce(trim(p_shipping_city), '')) < 2 then
    raise exception 'Shipping city is required';
  end if;
  if length(coalesce(trim(p_shipping_country), '')) < 2 then
    raise exception 'Shipping country is required';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;

  if not found then
    raise exception 'Event % not found', p_event_id;
  end if;
  if not v_event.active then
    raise exception 'This event is no longer active';
  end if;

  -- Block re-claim while a non-rejected one already exists.
  select id into v_existing
  from public.event_claims
  where event_id = p_event_id
    and user_id = v_user_id
    and status <> 'rejected'
  limit 1;
  if v_existing is not null then
    raise exception 'You have already claimed this prize';
  end if;

  -- Approved-task milestone gate
  select count(*) into v_completed
  from public.task_submissions
  where user_id = v_user_id
    and status = 'approved';

  if v_completed < v_event.threshold_tasks then
    raise exception 'You need % approved tasks to claim this prize (you have %)',
      v_event.threshold_tasks, v_completed;
  end if;

  insert into public.event_claims (
    event_id, user_id, status,
    shipping_name, shipping_phone, shipping_address,
    shipping_city, shipping_country, shipping_notes
  )
  values (
    p_event_id, v_user_id, 'pending',
    trim(p_shipping_name), trim(p_shipping_phone), trim(p_shipping_address),
    trim(p_shipping_city), trim(p_shipping_country), nullif(trim(coalesce(p_shipping_notes, '')), '')
  )
  returning id into v_claim_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_user_id,
    'event_claim_create',
    'event_claims',
    v_claim_id,
    jsonb_build_object(
      'event_id', p_event_id,
      'event_title', v_event.title,
      'prize_name', v_event.prize_name,
      'threshold_tasks', v_event.threshold_tasks,
      'completed_tasks', v_completed
    )
  );

  return v_claim_id;
end;
$$;

revoke all on function public.claim_event_prize(uuid, text, text, text, text, text, text) from public;
grant execute on function public.claim_event_prize(uuid, text, text, text, text, text, text) to authenticated;

comment on function public.claim_event_prize(uuid, text, text, text, text, text, text) is
  'Worker-only: validates milestone, inserts a pending event_claim with shipping address, audit-logs the action.';

-- ─── 4. approve_event_claim ──────────────────────────────────────────────────

create or replace function public.approve_event_claim(
  p_claim_id    uuid,
  p_tracking_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim record;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_claim
  from public.event_claims
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'Claim % not found', p_claim_id;
  end if;
  if v_claim.status not in ('pending', 'rejected') then
    raise exception 'Claim is already %', v_claim.status;
  end if;

  update public.event_claims
  set status         = 'approved',
      reviewed_at    = now(),
      reviewed_by    = v_actor,
      rejection_reason = null,
      tracking_id    = coalesce(nullif(trim(coalesce(p_tracking_id, '')), ''), tracking_id)
  where id = p_claim_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_actor,
    'event_claim_approve',
    'event_claims',
    p_claim_id,
    jsonb_build_object(
      'event_id', v_claim.event_id,
      'user_id',  v_claim.user_id,
      'tracking_id', p_tracking_id
    )
  );
end;
$$;

revoke all on function public.approve_event_claim(uuid, text) from public;
grant execute on function public.approve_event_claim(uuid, text) to authenticated;

-- ─── 5. reject_event_claim ───────────────────────────────────────────────────

create or replace function public.reject_event_claim(
  p_claim_id uuid,
  p_reason   text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim  record;
  v_actor  uuid := auth.uid();
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if v_reason is null then
    raise exception 'Rejection reason is required';
  end if;
  if length(v_reason) > 500 then
    raise exception 'Rejection reason is too long';
  end if;

  select * into v_claim
  from public.event_claims
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'Claim % not found', p_claim_id;
  end if;
  if v_claim.status = 'shipped' then
    raise exception 'Shipped claims cannot be rejected';
  end if;

  update public.event_claims
  set status           = 'rejected',
      rejection_reason = v_reason,
      reviewed_at      = now(),
      reviewed_by      = v_actor
  where id = p_claim_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_actor,
    'event_claim_reject',
    'event_claims',
    p_claim_id,
    jsonb_build_object(
      'event_id', v_claim.event_id,
      'user_id',  v_claim.user_id,
      'reason',   v_reason
    )
  );
end;
$$;

revoke all on function public.reject_event_claim(uuid, text) from public;
grant execute on function public.reject_event_claim(uuid, text) to authenticated;

-- ─── 6. mark_event_claim_shipped ─────────────────────────────────────────────

create or replace function public.mark_event_claim_shipped(
  p_claim_id    uuid,
  p_tracking_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim record;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_claim
  from public.event_claims
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'Claim % not found', p_claim_id;
  end if;
  if v_claim.status not in ('approved', 'pending') then
    raise exception 'Claim cannot be marked shipped from %', v_claim.status;
  end if;

  update public.event_claims
  set status      = 'shipped',
      reviewed_at = coalesce(reviewed_at, now()),
      reviewed_by = coalesce(reviewed_by, v_actor),
      tracking_id = coalesce(nullif(trim(coalesce(p_tracking_id, '')), ''), tracking_id)
  where id = p_claim_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    v_actor,
    'event_claim_ship',
    'event_claims',
    p_claim_id,
    jsonb_build_object(
      'event_id', v_claim.event_id,
      'user_id',  v_claim.user_id,
      'tracking_id', p_tracking_id
    )
  );
end;
$$;

revoke all on function public.mark_event_claim_shipped(uuid, text) from public;
grant execute on function public.mark_event_claim_shipped(uuid, text) to authenticated;

-- ─── 7. event-images Storage bucket + policies ───────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 10485760, array['image/jpeg','image/png','image/gif','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "event-images authenticated read" on storage.objects;
create policy "event-images authenticated read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'event-images');

drop policy if exists "event-images admin write" on storage.objects;
create policy "event-images admin write"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-images' and public.is_admin());

drop policy if exists "event-images admin update" on storage.objects;
create policy "event-images admin update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-images' and public.is_admin())
  with check (bucket_id = 'event-images' and public.is_admin());

drop policy if exists "event-images admin delete" on storage.objects;
create policy "event-images admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-images' and public.is_admin());

-- ─── 8. Seed the 10 milestone events ─────────────────────────────────────────
-- Stable Unsplash photo URLs (CDN-served, free for editorial use). Admins
-- can replace these via the AdminEvents image-upload action which targets
-- the event-images bucket.

insert into public.events (
  title, prize_name, prize_image_url, prize_value_usd, description, threshold_tasks, sort_order, active
)
values
  ('AirPods Pro Milestone',          'AirPods Pro (2nd gen)', 'https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?w=1200&q=80&auto=format&fit=crop',     249.00,   'Complete 100 approved tasks to earn a brand new AirPods Pro shipped to your door.',                    100,    1, true),
  ('Apple Watch SE Milestone',        'Apple Watch SE',         'https://images.unsplash.com/photo-1551816230-ef5deaed4a26?w=1200&q=80&auto=format&fit=crop',    279.00,   'Reach 500 approved tasks and unlock an Apple Watch SE on us.',                                         500,    2, true),
  ('iPad Air Milestone',              'iPad Air',               'https://images.unsplash.com/photo-1561154464-82e9adf32764?w=1200&q=80&auto=format&fit=crop',    599.00,   'Hit 1,000 approved tasks to claim a brand new iPad Air.',                                              1000,   3, true),
  ('PlayStation 5 Milestone',         'PlayStation 5',          'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=1200&q=80&auto=format&fit=crop', 499.00,   'Stack 2,500 approved tasks and bring home a Sony PlayStation 5 console.',                              2500,   4, true),
  ('MacBook Air M2 Milestone',        'MacBook Air M2',         'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1200&q=80&auto=format&fit=crop', 1099.00,  'Cross the 5,000 approved tasks line and earn a MacBook Air M2 — your portable office.',                5000,   5, true),
  ('iPad Pro 13" Milestone',          'iPad Pro 13"',           'https://images.unsplash.com/photo-1542751110-97427bbecf20?w=1200&q=80&auto=format&fit=crop',    1299.00,  'Reach 7,500 approved tasks to win the latest iPad Pro 13" with the M-series chip.',                    7500,   6, true),
  ('iPhone 17 Pro Milestone',         'iPhone 17 Pro',          'https://images.unsplash.com/photo-1605236453806-6ff36851218e?w=1200&q=80&auto=format&fit=crop', 1099.00,  'Hit 10,000 approved tasks and unlock a flagship iPhone 17 Pro.',                                       10000,  7, true),
  ('iPhone 17 Pro Max Milestone',     'iPhone 17 Pro Max',      'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?w=1200&q=80&auto=format&fit=crop', 1299.00,  'Push to 15,000 approved tasks for the largest, fastest iPhone — the 17 Pro Max.',                      15000,  8, true),
  ('MacBook Pro M2 Milestone',        'MacBook Pro M2',         'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=1200&q=80&auto=format&fit=crop', 1999.00,  '20,000 approved tasks unlocks a top-tier MacBook Pro M2 — built for serious work.',                    20000,  9, true),
  ('Tesla Model 3 Milestone',         'Tesla Model 3',          'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=1200&q=80&auto=format&fit=crop',    42990.00, 'The grand prize. Reach 50,000 approved tasks and drive home a brand new Tesla Model 3.',               50000,  10, true)
on conflict do nothing;
