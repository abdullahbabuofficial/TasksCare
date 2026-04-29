-- Guard admin role changes behind public.is_admin().
-- The function is SECURITY DEFINER so it must perform its own caller check.

create or replace function public.admin_set_user_role(target_user_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if new_role not in ('user', 'agent', 'admin') then
    raise exception 'Invalid role: %', new_role;
  end if;

  update public.profiles
  set role = new_role,
      updated_at = now()
  where id = target_user_id;

  if not found then
    raise exception 'User % not found', target_user_id;
  end if;
end;
$$;

comment on function public.admin_set_user_role(uuid, text) is
  'Admin-only role change helper. Requires public.is_admin() because it is SECURITY DEFINER.';
