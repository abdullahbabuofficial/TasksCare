-- TasksCare support system polish
--
-- Builds on:
--   * 20260502203300_taskscare_support_system.sql  (base tables + RLS)
--   * 20260502204000_taskscare_support_fixes.sql   (consultant role fix)
--
-- This migration is idempotent. It fixes four production issues:
--
--   1. User UPDATE policy on support_tickets blocked status='resolved'
--      because WITH CHECK only allowed open/pending_*. Users
--      cannot resolve their own conversations until this is fixed.
--
--   2. consultant_assign_ticket / consultant_set_ticket_status RPCs
--      hard-rejected admins. Admins must be able to escalate or
--      reassign tickets, so role check is broadened to ('consultant','admin').
--
--   3. No automatic status flips on message reply: when a user replies
--      the ticket should move to 'pending_staff'; when a consultant
--      replies non-internally it should move to 'pending_user'. We add a
--      trigger that updates the ticket inside the same insert.
--
--   4. No activity trail: when a consultant claims a ticket or changes
--      status, the customer and any other consultants see no system
--      message in the thread. We add a trigger that emits a
--      `support_messages` row with author_role='system' on those events.

-- 1) Loosen the user UPDATE policy --------------------------------------
drop policy if exists "Users can update their own support tickets (limited)."
  on public.support_tickets;
create policy "Users can update their own support tickets (limited)."
  on public.support_tickets for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and status in ('open', 'pending_user', 'pending_staff', 'resolved')
  );

-- 2) Allow admins to use the consultant action RPCs --------------------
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
  if v_role is null or v_role not in ('consultant', 'admin') then
    raise exception 'consultant or admin role required';
  end if;

  update public.support_tickets
    set assignee_id = v_uid,
        status      = case
                        when status = 'open' then 'pending_staff'
                        else status
                      end
    where id = p_ticket
      and (assignee_id is null or assignee_id = v_uid or v_role = 'admin');

  if not found then
    raise exception 'ticket not assignable';
  end if;
end;
$$;

revoke all on function public.consultant_assign_ticket(uuid) from public;
grant execute on function public.consultant_assign_ticket(uuid) to authenticated;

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
  if v_role is null or v_role not in ('consultant', 'admin') then
    raise exception 'consultant or admin role required';
  end if;

  if p_status not in (
    'open', 'pending_user', 'pending_staff', 'resolved', 'closed'
  ) then
    raise exception 'invalid status %', p_status;
  end if;

  update public.support_tickets
    set status = p_status
    where id = p_ticket
      and (
        v_role = 'admin'
        or assignee_id = v_uid
        or assignee_id is null
      );

  if not found then
    raise exception 'ticket not updatable';
  end if;
end;
$$;

revoke all on function public.consultant_set_ticket_status(uuid, text) from public;
grant execute on function public.consultant_set_ticket_status(uuid, text) to authenticated;

-- 3) Auto-flip ticket.status when a non-internal message is posted ----
create or replace function public.support_messages_autoflip_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if new.internal then
    return new;
  end if;

  select status into v_status from public.support_tickets where id = new.ticket_id;
  if v_status is null then
    return new;
  end if;

  if new.author_role = 'user' and v_status in ('open', 'pending_user') then
    update public.support_tickets
      set status = 'pending_staff'
      where id = new.ticket_id;
  elsif new.author_role = 'consultant' and v_status in ('open', 'pending_staff') then
    update public.support_tickets
      set status = 'pending_user'
      where id = new.ticket_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_support_messages_autoflip
  on public.support_messages;
create trigger trg_support_messages_autoflip
  after insert on public.support_messages
  for each row
  execute function public.support_messages_autoflip_status();

-- 4) Emit a system message when assignee_id or status changes --------
create or replace function public.support_tickets_emit_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_text  text;
begin
  -- Skip if nothing meaningful changed.
  if new.assignee_id is not distinct from old.assignee_id
     and new.status is not distinct from old.status then
    return new;
  end if;

  -- Assignee change is the higher signal — describe that first.
  if new.assignee_id is distinct from old.assignee_id then
    if new.assignee_id is null then
      v_text := 'Ticket unassigned.';
    else
      v_text := 'Ticket assigned to a consultant.';
    end if;
  elsif new.status is distinct from old.status then
    v_text := format('Ticket status changed: %s → %s.', old.status, new.status);
  else
    return new;
  end if;

  insert into public.support_messages (
    ticket_id, author_id, author_role, body, internal
  ) values (
    new.id,
    v_actor,
    'system',
    v_text,
    false
  );

  return new;
end;
$$;

drop trigger if exists trg_support_tickets_emit_activity
  on public.support_tickets;
create trigger trg_support_tickets_emit_activity
  after update on public.support_tickets
  for each row
  execute function public.support_tickets_emit_activity();

-- Allow system messages to satisfy the existing INSERT policies. The
-- triggers above run as SECURITY DEFINER, so they bypass RLS by design.
-- We do not need new policies. But we do need to ensure the user SELECT
-- policy on support_messages keeps system messages visible to the user
-- (it already does, because internal = false).
