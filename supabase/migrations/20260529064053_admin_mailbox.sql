-- ============================================================================
-- 20260529064053_admin_mailbox.sql
--
-- Admin mailbox for company inbound email, public contact messages, and blog
-- subscriptions. V1 is triage-only: admins read, mark status, and add notes.
-- ============================================================================

-- 1) Core tables --------------------------------------------------------------

create table if not exists public.blog_subscribers (
  id            uuid primary key default gen_random_uuid(),
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status        text not null default 'active'
                check (status in ('active', 'unsubscribed', 'bounced')),
  source        text not null default 'blog',
  ip            text,
  user_agent    text,
  subscribed_at timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists blog_subscribers_email_unique
  on public.blog_subscribers (lower(email));

create index if not exists blog_subscribers_status_idx
  on public.blog_subscribers (status, subscribed_at desc);

create table if not exists public.mailbox_messages (
  id                  uuid primary key default gen_random_uuid(),
  source              text not null default 'email'
                      check (source in ('email', 'contact_form', 'blog_subscription', 'application')),
  recipient_email     text not null check (recipient_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  sender_email        text check (sender_email is null or sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  sender_name         text,
  subject             text not null default '(no subject)',
  preview             text,
  text_body           text,
  html_body           text,
  raw_storage_path    text,
  provider_message_id text,
  in_reply_to         text,
  reference_headers   text,
  status              text not null default 'new'
                      check (status in ('new', 'read', 'responded', 'archived', 'spam')),
  admin_note          text,
  assigned_admin_id   uuid references public.profiles(id) on delete set null,
  contact_message_id  uuid unique references public.contact_messages(id) on delete set null,
  blog_subscriber_id  uuid references public.blog_subscribers(id) on delete set null,
  received_at         timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists mailbox_messages_received_idx
  on public.mailbox_messages (received_at desc);

create index if not exists mailbox_messages_status_received_idx
  on public.mailbox_messages (status, received_at desc);

create index if not exists mailbox_messages_source_received_idx
  on public.mailbox_messages (source, received_at desc);

create index if not exists mailbox_messages_recipient_received_idx
  on public.mailbox_messages (recipient_email, received_at desc);

create index if not exists mailbox_messages_sender_idx
  on public.mailbox_messages (lower(sender_email));

create table if not exists public.mailbox_attachments (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid not null references public.mailbox_messages(id) on delete cascade,
  file_name    text not null,
  content_type text,
  byte_size    integer not null check (byte_size >= 0 and byte_size <= 26214400),
  storage_path text not null,
  disposition  text,
  content_id   text,
  created_at   timestamptz not null default now()
);

create index if not exists mailbox_attachments_message_idx
  on public.mailbox_attachments (message_id, created_at);

create unique index if not exists mailbox_attachments_storage_path_unique
  on public.mailbox_attachments (storage_path);

-- 2) updated_at triggers ------------------------------------------------------

create or replace function public.mailbox_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_mailbox_messages_updated_at on public.mailbox_messages;
create trigger trg_mailbox_messages_updated_at
  before update on public.mailbox_messages
  for each row execute function public.mailbox_set_updated_at();

drop trigger if exists trg_blog_subscribers_updated_at on public.blog_subscribers;
create trigger trg_blog_subscribers_updated_at
  before update on public.blog_subscribers
  for each row execute function public.mailbox_set_updated_at();

-- 3) RLS, grants, and private storage ----------------------------------------

alter table public.blog_subscribers enable row level security;
alter table public.mailbox_messages enable row level security;
alter table public.mailbox_attachments enable row level security;

drop policy if exists "blog_subscribers_admin_read" on public.blog_subscribers;
create policy "blog_subscribers_admin_read"
  on public.blog_subscribers for select
  to authenticated
  using (public.is_admin());

drop policy if exists "blog_subscribers_admin_update" on public.blog_subscribers;
create policy "blog_subscribers_admin_update"
  on public.blog_subscribers for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "mailbox_messages_admin_read" on public.mailbox_messages;
create policy "mailbox_messages_admin_read"
  on public.mailbox_messages for select
  to authenticated
  using (public.is_admin());

drop policy if exists "mailbox_messages_admin_update" on public.mailbox_messages;
create policy "mailbox_messages_admin_update"
  on public.mailbox_messages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "mailbox_attachments_admin_read" on public.mailbox_attachments;
create policy "mailbox_attachments_admin_read"
  on public.mailbox_attachments for select
  to authenticated
  using (
    public.is_admin()
    and exists (
      select 1
      from public.mailbox_messages m
      where m.id = mailbox_attachments.message_id
    )
  );

grant select on public.blog_subscribers to authenticated;
grant select on public.mailbox_messages to authenticated;
grant update (status, admin_note, assigned_admin_id) on public.mailbox_messages to authenticated;
grant select on public.mailbox_attachments to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('mailbox-emails', 'mailbox-emails', false, 26214400)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "mailbox_emails_storage_select_admin" on storage.objects;
create policy "mailbox_emails_storage_select_admin"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'mailbox-emails' and public.is_admin());

drop policy if exists "mailbox_emails_storage_delete_admin" on storage.objects;
create policy "mailbox_emails_storage_delete_admin"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'mailbox-emails' and public.is_admin());

-- 4) Public contact-form mirroring ------------------------------------------

create or replace function public.mailbox_from_contact_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.mailbox_messages (
    source,
    recipient_email,
    sender_email,
    sender_name,
    subject,
    preview,
    text_body,
    status,
    contact_message_id,
    received_at,
    created_at
  )
  values (
    'contact_form',
    'contacts@taskscare.com',
    new.email,
    new.name,
    'Public contact message from ' || new.name,
    left(regexp_replace(coalesce(new.message, ''), '[[:space:]]+', ' ', 'g'), 280),
    new.message,
    case new.status
      when 'responded' then 'responded'
      when 'spam' then 'spam'
      else 'new'
    end,
    new.id,
    new.created_at,
    new.created_at
  )
  on conflict (contact_message_id) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_contact_messages_to_mailbox on public.contact_messages;
create trigger trg_contact_messages_to_mailbox
  after insert on public.contact_messages
  for each row execute function public.mailbox_from_contact_message();

create or replace function public.mailbox_sync_contact_message_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mailbox_messages
     set status = case new.status
                    when 'responded' then 'responded'
                    when 'spam' then 'spam'
                    else status
                  end,
         admin_note = coalesce(new.admin_note, admin_note)
   where contact_message_id = new.id;

  return new;
end;
$$;

drop trigger if exists trg_contact_messages_mailbox_status on public.contact_messages;
create trigger trg_contact_messages_mailbox_status
  after update of status, admin_note on public.contact_messages
  for each row execute function public.mailbox_sync_contact_message_status();

insert into public.mailbox_messages (
  source,
  recipient_email,
  sender_email,
  sender_name,
  subject,
  preview,
  text_body,
  status,
  admin_note,
  contact_message_id,
  received_at,
  created_at
)
select
  'contact_form',
  'contacts@taskscare.com',
  cm.email,
  cm.name,
  'Public contact message from ' || cm.name,
  left(regexp_replace(coalesce(cm.message, ''), '[[:space:]]+', ' ', 'g'), 280),
  cm.message,
  case cm.status
    when 'responded' then 'responded'
    when 'spam' then 'spam'
    else 'new'
  end,
  cm.admin_note,
  cm.id,
  cm.created_at,
  cm.created_at
from public.contact_messages cm
on conflict (contact_message_id) do nothing;

-- 5) Public newsletter RPC ----------------------------------------------------

create or replace function public.submit_blog_subscription(p_email text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_ip text;
  v_ua text;
  v_id uuid;
  v_status text;
  v_recent_count int;
  v_should_notify boolean := false;
begin
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  begin
    v_ip := coalesce(
      current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip',
      current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for',
      current_setting('request.headers', true)::jsonb ->> 'x-real-ip'
    );
    v_ua := current_setting('request.headers', true)::jsonb ->> 'user-agent';
  exception when others then
    v_ip := null;
    v_ua := null;
  end;

  if v_ip is not null then
    select count(*) into v_recent_count
      from public.blog_subscribers
     where ip = v_ip
       and subscribed_at > now() - interval '10 minutes';
    if v_recent_count >= 10 then
      raise exception 'subscription_rate_limited' using errcode = '53400';
    end if;
  end if;

  select id, status into v_id, v_status
    from public.blog_subscribers
   where lower(email) = v_email
   limit 1;

  if v_id is null then
    insert into public.blog_subscribers (email, status, source, ip, user_agent)
    values (v_email, 'active', 'blog', v_ip, v_ua)
    returning id into v_id;
    v_should_notify := true;
  elsif v_status <> 'active' then
    update public.blog_subscribers
       set status = 'active',
           source = 'blog',
           ip = coalesce(v_ip, ip),
           user_agent = coalesce(v_ua, user_agent),
           subscribed_at = now()
     where id = v_id;
    v_should_notify := true;
  end if;

  if v_should_notify then
    insert into public.mailbox_messages (
      source,
      recipient_email,
      sender_email,
      subject,
      preview,
      text_body,
      blog_subscriber_id
    )
    values (
      'blog_subscription',
      'info@taskscare.com',
      v_email,
      'Blog newsletter subscription',
      v_email || ' subscribed to blog news.',
      v_email || ' subscribed to TasksCare blog news.',
      v_id
    );
  end if;

  return v_id;
end;
$$;

revoke all on function public.submit_blog_subscription(text) from public;
grant execute on function public.submit_blog_subscription(text) to anon, authenticated;

-- 6) Admin triage RPC ---------------------------------------------------------

create or replace function public.admin_update_mailbox_message(
  p_id uuid,
  p_status text default null,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_status text;
  v_new_status text;
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  if p_status is not null and p_status not in ('new', 'read', 'responded', 'archived', 'spam') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select status into v_old_status
    from public.mailbox_messages
   where id = p_id;

  if v_old_status is null then
    raise exception 'mailbox_message_not_found' using errcode = 'P0002';
  end if;

  v_new_status := coalesce(p_status, v_old_status);

  update public.mailbox_messages
     set status = v_new_status,
         admin_note = p_admin_note
   where id = p_id;

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    'mailbox_message_update',
    'mailbox_messages',
    p_id,
    jsonb_build_object(
      'oldStatus', v_old_status,
      'newStatus', v_new_status,
      'notePresent', p_admin_note is not null and length(trim(p_admin_note)) > 0,
      'category', 'system',
      'level', 'info',
      'message', 'Admin updated mailbox triage state'
    )
  );
end;
$$;

revoke all on function public.admin_update_mailbox_message(uuid, text, text) from public;
grant execute on function public.admin_update_mailbox_message(uuid, text, text) to authenticated;
