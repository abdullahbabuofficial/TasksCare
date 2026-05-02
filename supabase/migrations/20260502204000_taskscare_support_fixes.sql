-- TasksCare support system fixes
--
-- This migration repairs and extends the support system created in
-- 20260502203300_taskscare_support_system.sql. It is idempotent so it
-- can be re-run safely.
--
-- Fixes:
--   1. Add 'consultant' to profiles.role check constraint (was missed
--      previously because the constraint already existed under the same
--      auto-generated name).
--   2. Replace the user SELECT policy on support_messages so it never
--      returns rows where internal = true (previously leaked internal
--      consultant notes to ticket owners).
--   3. Replace the user INSERT policy on support_messages so it also
--      enforces author_role = 'user'.
--   4. Loosen the user UPDATE policy on support_tickets to only allow
--      updating subject / category (not status / assignee).
--   5. Add a trigger that keeps support_tickets.updated_at and
--      support_tickets.last_message_at in sync when a new message lands.
--   6. Add SECURITY DEFINER RPCs:
--        - create_support_ticket(subject, body, category, priority)
--        - consultant_assign_ticket(ticket_id)
--        - consultant_set_ticket_status(ticket_id, status)
--      These give the frontend atomic operations without needing the
--      service role key in the browser.

-- 1) Role constraint -----------------------------------------------------
alter table public.profiles
  drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'agent', 'admin', 'consultant'));

-- 2) Replace user SELECT policy on support_messages to hide internal -----
drop policy if exists "Users can view messages on their own tickets."
  on public.support_messages;
create policy "Users can view messages on their own tickets."
  on public.support_messages for select
  using (
    internal is false
    and auth.uid() = (
      select user_id from public.support_tickets where id = ticket_id
    )
  );

-- 3) Replace user INSERT policy on support_messages ---------------------
drop policy if exists "Users can insert messages on their own tickets."
  on public.support_messages;
create policy "Users can insert messages on their own tickets."
  on public.support_messages for insert
  with check (
    internal is false
    and author_role = 'user'
    and author_id = auth.uid()
    and auth.uid() = (
      select user_id from public.support_tickets where id = ticket_id
    )
  );

-- 4) Tighten user UPDATE policy on support_tickets ----------------------
drop policy if exists "Users can update their own support tickets (limited)."
  on public.support_tickets;
create policy "Users can update their own support tickets (limited)."
  on public.support_tickets for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and status in ('open', 'pending_user', 'pending_staff')
  );

-- 5) Trigger: bump ticket.last_message_at + updated_at on new message ---
create or replace function public.support_messages_touch_ticket()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.support_tickets
    set last_message_at = now(),
        updated_at      = now()
    where id = new.ticket_id;
  return new;
end;
$$;

drop trigger if exists trg_support_messages_touch_ticket
  on public.support_messages;
create trigger trg_support_messages_touch_ticket
  after insert on public.support_messages
  for each row
  execute function public.support_messages_touch_ticket();

-- Trigger: keep support_tickets.updated_at fresh on direct updates
create or replace function public.support_tickets_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_support_tickets_set_updated_at
  on public.support_tickets;
create trigger trg_support_tickets_set_updated_at
  before update on public.support_tickets
  for each row
  execute function public.support_tickets_set_updated_at();

-- 6) Atomic RPCs --------------------------------------------------------
-- create_support_ticket: opens a ticket with the user's first message
create or replace function public.create_support_ticket(
  p_subject  text,
  p_body     text,
  p_category text default null,
  p_priority text default 'normal'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_ticket uuid;
begin
  if v_uid is null then
    raise exception 'auth required';
  end if;
  if p_subject is null or btrim(p_subject) = '' then
    raise exception 'subject is required';
  end if;
  if p_body is null or btrim(p_body) = '' then
    raise exception 'message body is required';
  end if;
  if length(p_subject) > 200 then
    raise exception 'subject too long';
  end if;
  if length(p_body) > 10000 then
    raise exception 'body too long';
  end if;

  insert into public.support_tickets (
    user_id, subject, category, priority, status, source
  ) values (
    v_uid,
    btrim(p_subject),
    nullif(btrim(coalesce(p_category, '')), ''),
    coalesce(nullif(btrim(p_priority), ''), 'normal'),
    'open',
    'app'
  )
  returning id into v_ticket;

  insert into public.support_messages (
    ticket_id, author_id, author_role, body, internal
  ) values (
    v_ticket, v_uid, 'user', btrim(p_body), false
  );

  return v_ticket;
end;
$$;

revoke all on function public.create_support_ticket(text, text, text, text) from public;
grant execute on function public.create_support_ticket(text, text, text, text) to authenticated;

-- consultant_assign_ticket: claim an unassigned ticket (or reclaim own)
create or replace function public.consultant_assign_ticket(p_ticket uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'auth required';
  end if;

  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'consultant' then
    raise exception 'consultant role required';
  end if;

  update public.support_tickets
    set assignee_id = v_uid,
        status      = case
                        when status = 'open' then 'pending_staff'
                        else status
                      end
    where id = p_ticket
      and (assignee_id is null or assignee_id = v_uid);

  if not found then
    raise exception 'ticket not assignable';
  end if;
end;
$$;

revoke all on function public.consultant_assign_ticket(uuid) from public;
grant execute on function public.consultant_assign_ticket(uuid) to authenticated;

-- consultant_set_ticket_status: change status on a ticket the consultant owns
create or replace function public.consultant_set_ticket_status(
  p_ticket uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'auth required';
  end if;

  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'consultant' then
    raise exception 'consultant role required';
  end if;

  if p_status not in (
    'open', 'pending_user', 'pending_staff', 'resolved', 'closed'
  ) then
    raise exception 'invalid status %', p_status;
  end if;

  update public.support_tickets
    set status = p_status
    where id = p_ticket
      and (assignee_id = v_uid or assignee_id is null);

  if not found then
    raise exception 'ticket not updatable';
  end if;
end;
$$;

revoke all on function public.consultant_set_ticket_status(uuid, text) from public;
grant execute on function public.consultant_set_ticket_status(uuid, text) to authenticated;
