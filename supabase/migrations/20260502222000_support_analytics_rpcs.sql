-- Admin / consultant analytics for the support system.
--
-- Two RPCs returning JSON for use by the AdminSupport dashboard. Both
-- enforce role internally (admin or consultant). All time windows are
-- expressed as days; default 30.
--
--   support_analytics_summary(window_days)
--     - open_total, resolved_total_window, closed_total_window
--     - unassigned_open, urgent_open
--     - avg_first_response_secs, avg_resolution_secs (nullable)
--     - by_status, by_priority (jsonb objects keyed by value)
--
--   support_analytics_consultants(window_days, max_rows)
--     - rows of {consultant_id, full_name, email, avatar_url,
--               assigned_count, resolved_count, avg_first_response_secs}
--     - sorted by resolved_count desc, then assigned_count desc.
--
-- Idempotent.

create or replace function public.support_analytics_summary(
  window_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
  v_since timestamptz := now() - make_interval(days => greatest(window_days, 1));
  v_open_total integer;
  v_resolved_window integer;
  v_closed_window integer;
  v_unassigned_open integer;
  v_urgent_open integer;
  v_avg_first numeric;
  v_avg_resolution numeric;
  v_by_status jsonb;
  v_by_priority jsonb;
begin
  if v_uid is null then
    raise exception 'auth required';
  end if;
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('admin', 'consultant') then
    raise exception 'admin or consultant role required';
  end if;

  select count(*) filter (where status not in ('resolved', 'closed'))
    into v_open_total
    from public.support_tickets;

  select count(*) into v_resolved_window
    from public.support_tickets
    where status = 'resolved' and updated_at >= v_since;

  select count(*) into v_closed_window
    from public.support_tickets
    where status = 'closed' and updated_at >= v_since;

  select count(*) into v_unassigned_open
    from public.support_tickets
    where assignee_id is null and status not in ('resolved', 'closed');

  select count(*) into v_urgent_open
    from public.support_tickets
    where priority = 'urgent' and status not in ('resolved', 'closed');

  -- Average first response: time between ticket creation and the first
  -- non-internal consultant message on that ticket. Calculated only for
  -- tickets that received a consultant reply within the window.
  select avg(extract(epoch from (mfirst.first_at - t.created_at)))
    into v_avg_first
    from public.support_tickets t
    join lateral (
      select min(m.created_at) as first_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.author_role = 'consultant'
        and m.internal = false
    ) mfirst on mfirst.first_at is not null
    where t.created_at >= v_since;

  -- Average resolution: time between ticket creation and the
  -- updated_at when status moved to 'resolved'/'closed', for tickets
  -- finished in the window.
  select avg(extract(epoch from (t.updated_at - t.created_at)))
    into v_avg_resolution
    from public.support_tickets t
    where t.status in ('resolved', 'closed')
      and t.updated_at >= v_since;

  select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
    into v_by_status
    from (
      select status, count(*) as n
      from public.support_tickets
      group by status
    ) s;

  select coalesce(jsonb_object_agg(priority, n), '{}'::jsonb)
    into v_by_priority
    from (
      select priority, count(*) as n
      from public.support_tickets
      where status not in ('resolved', 'closed')
      group by priority
    ) p;

  return jsonb_build_object(
    'open_total', v_open_total,
    'resolved_window', v_resolved_window,
    'closed_window', v_closed_window,
    'unassigned_open', v_unassigned_open,
    'urgent_open', v_urgent_open,
    'avg_first_response_secs', v_avg_first,
    'avg_resolution_secs', v_avg_resolution,
    'by_status', v_by_status,
    'by_priority', v_by_priority,
    'window_days', window_days
  );
end;
$$;

revoke all on function public.support_analytics_summary(integer) from public;
grant execute on function public.support_analytics_summary(integer) to authenticated;

create or replace function public.support_analytics_consultants(
  window_days integer default 30,
  max_rows integer default 20
)
returns table (
  consultant_id uuid,
  full_name text,
  email text,
  avatar_url text,
  assigned_count bigint,
  resolved_count bigint,
  avg_first_response_secs numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
  v_since timestamptz := now() - make_interval(days => greatest(window_days, 1));
begin
  if v_uid is null then
    raise exception 'auth required';
  end if;
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('admin', 'consultant') then
    raise exception 'admin or consultant role required';
  end if;

  return query
    with assigned as (
      select assignee_id, count(*) as n
      from public.support_tickets
      where assignee_id is not null
        and (created_at >= v_since or updated_at >= v_since)
      group by assignee_id
    ), resolved as (
      select assignee_id, count(*) as n
      from public.support_tickets
      where assignee_id is not null
        and status = 'resolved'
        and updated_at >= v_since
      group by assignee_id
    ), first_resp as (
      select t.assignee_id,
             avg(extract(epoch from (m.first_at - t.created_at))) as avg_secs
      from public.support_tickets t
      join lateral (
        select min(created_at) as first_at
        from public.support_messages
        where ticket_id = t.id
          and author_role = 'consultant'
          and internal = false
      ) m on m.first_at is not null
      where t.assignee_id is not null
        and t.created_at >= v_since
      group by t.assignee_id
    )
    select p.id as consultant_id,
           p.full_name,
           p.email,
           p.avatar_url,
           coalesce(a.n, 0) as assigned_count,
           coalesce(r.n, 0) as resolved_count,
           f.avg_secs as avg_first_response_secs
    from public.profiles p
    left join assigned a on a.assignee_id = p.id
    left join resolved r on r.assignee_id = p.id
    left join first_resp f on f.assignee_id = p.id
    where p.role in ('consultant', 'admin')
      and (a.n is not null or r.n is not null)
    order by coalesce(r.n, 0) desc, coalesce(a.n, 0) desc
    limit greatest(max_rows, 1);
end;
$$;

revoke all on function public.support_analytics_consultants(integer, integer) from public;
grant execute on function public.support_analytics_consultants(integer, integer) to authenticated;
