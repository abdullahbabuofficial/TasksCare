-- Super-admin email setter RPC (C2).
-- Allows the platform owner to change the superAdminEmail platform setting
-- through an audited, role-gated RPC instead of direct table writes.
--
-- New RPC:
--   admin_set_super_admin_email(p_email text) → void  (super-admin only)

create or replace function public.admin_set_super_admin_email(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
begin
  -- Only the current super-admin can rotate the email
  if not public.is_super_admin() then
    raise exception 'Super admin access required';
  end if;

  if v_email is null or v_email = '' then
    raise exception 'Email must not be empty';
  end if;

  -- Basic email format check
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email format: %', p_email;
  end if;

  -- The guard_sensitive_platform_settings trigger protects this key;
  -- we set a bypass marker so our own SECURITY DEFINER call is allowed.
  -- The trigger checks is_super_admin() directly, which already returns true
  -- for the calling user at this point, so the upsert will pass the guard.
  insert into public.platform_settings (key, value, updated_at)
  values ('superAdminEmail', v_email, now())
  on conflict (key) do update
    set value      = excluded.value,
        updated_at = excluded.updated_at;

  -- Audit the change
  insert into public.audit_log (actor_id, action, target_table, details)
  values (
    auth.uid(),
    'admin_set_super_admin_email',
    'platform_settings',
    jsonb_build_object('new_email', v_email)
  );
end;
$$;

comment on function public.admin_set_super_admin_email(text) is
  'Updates the superAdminEmail platform setting. Super-admin only. Audited.';
