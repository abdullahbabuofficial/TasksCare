-- Keep role/capability templates and Super Admin identity protected even if a
-- normal admin calls platform_settings directly.

create or replace function public.guard_sensitive_platform_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jwt_role text := coalesce(auth.role(), '');
  v_actor_super boolean := coalesce(public.is_super_admin(), false);
  v_key text := coalesce(new.key, old.key);
begin
  if v_jwt_role = 'service_role' or v_actor_super then
    return coalesce(new, old);
  end if;

  if v_key in ('rolePermissions', 'superAdminEmail') then
    raise exception 'Super admin access required for protected platform settings';
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists guard_sensitive_platform_settings_insert on public.platform_settings;
create trigger guard_sensitive_platform_settings_insert
  before insert on public.platform_settings
  for each row
  execute function public.guard_sensitive_platform_settings();

drop trigger if exists guard_sensitive_platform_settings_update on public.platform_settings;
create trigger guard_sensitive_platform_settings_update
  before update on public.platform_settings
  for each row
  execute function public.guard_sensitive_platform_settings();

drop trigger if exists guard_sensitive_platform_settings_delete on public.platform_settings;
create trigger guard_sensitive_platform_settings_delete
  before delete on public.platform_settings
  for each row
  execute function public.guard_sensitive_platform_settings();

comment on function public.guard_sensitive_platform_settings() is
  'Blocks non-Super Admin writes/deletes for rolePermissions and superAdminEmail platform settings.';
