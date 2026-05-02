-- Canned responses (saved reply templates) for the Consultant Desk.
--
-- Two ownership tiers:
--   * `owner_id IS NULL`  → shared with the whole team (any consultant
--                             or admin can read; only admins can edit).
--   * `owner_id = auth.uid()` → personal snippet; only that consultant
--                                 can read/write.
--
-- A short `shortcut` (e.g. "kyc-pending") plus a longer `title`
-- (human-readable) plus the `body` template. Templates may use
-- `{{customer_name}}` and `{{ticket_subject}}` placeholders, which
-- the desk substitutes client-side before inserting into the composer.
--
-- Idempotent: safe to re-run.

create table if not exists public.support_canned_responses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  shortcut text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_canned_owner
  on public.support_canned_responses (owner_id);
create unique index if not exists ux_support_canned_owner_shortcut
  on public.support_canned_responses (coalesce(owner_id::text, '__shared__'), shortcut);

alter table public.support_canned_responses enable row level security;

-- Read: shared rows visible to consultants and admins; personal rows
-- visible to their owner.
drop policy if exists "support_canned_select" on public.support_canned_responses;
create policy "support_canned_select"
  on public.support_canned_responses for select
  using (
    (
      owner_id is null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role in ('consultant', 'admin')
      )
    )
    or owner_id = auth.uid()
  );

-- Insert: personal rows by consultants/admins; shared rows only by admins.
drop policy if exists "support_canned_insert" on public.support_canned_responses;
create policy "support_canned_insert"
  on public.support_canned_responses for insert
  with check (
    (
      owner_id = auth.uid()
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role in ('consultant', 'admin')
      )
    )
    or (
      owner_id is null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  );

-- Update: personal by owner; shared only by admins.
drop policy if exists "support_canned_update" on public.support_canned_responses;
create policy "support_canned_update"
  on public.support_canned_responses for update
  using (
    owner_id = auth.uid()
    or (
      owner_id is null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  )
  with check (
    owner_id = auth.uid()
    or (
      owner_id is null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  );

-- Delete: personal by owner; shared only by admins.
drop policy if exists "support_canned_delete" on public.support_canned_responses;
create policy "support_canned_delete"
  on public.support_canned_responses for delete
  using (
    owner_id = auth.uid()
    or (
      owner_id is null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  );

-- Touch updated_at on update.
create or replace function public.support_canned_responses_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_support_canned_set_updated_at
  on public.support_canned_responses;
create trigger trg_support_canned_set_updated_at
  before update on public.support_canned_responses
  for each row execute function public.support_canned_responses_set_updated_at();

-- Seed a few useful shared snippets if the team library is empty. Only
-- runs the first time, so re-applying the migration is idempotent.
do $$
begin
  if not exists (select 1 from public.support_canned_responses where owner_id is null) then
    insert into public.support_canned_responses (owner_id, shortcut, title, body) values
      (null, 'greeting', 'Greeting',
       'Hi {{customer_name}}, thanks for reaching out to TasksCare support. I''m on this now and will follow up shortly.'),
      (null, 'kyc-pending', 'KYC pending',
       'Your KYC review is still in progress. Most submissions are reviewed within 24-48 hours; we''ll notify you the moment it''s approved.'),
      (null, 'kyc-rejected', 'KYC needs follow-up',
       'Your KYC could not be approved with the documents we received. Could you re-upload a clear photo ID and a recent address proof from Profile → KYC? I''ll keep this ticket open for you.'),
      (null, 'withdrawal-delay', 'Withdrawal delay',
       'Approved withdrawals are sent to bKash/Nagad/Bank within 1-3 business days. If your withdrawal is past that window, please share the transaction reference and I''ll escalate to finance.'),
      (null, 'duplicate-account', 'Duplicate account warning',
       'For account safety we allow one TasksCare account per person. If multiple accounts are detected they may all be suspended. Please continue with your primary account only.'),
      (null, 'closing', 'Closing',
       'Glad we could sort this out, {{customer_name}}. Please reopen this conversation any time if anything else comes up.');
  end if;
end$$;
