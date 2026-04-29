-- Harden profile updates so Super Admin and sensitive account fields cannot be
-- bypassed through broad profile update policies.

create or replace function public.guard_profile_sensitive_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_admin boolean := coalesce(public.is_admin(), false);
  v_actor_super boolean := coalesce(public.is_super_admin(), false);
  v_jwt_role text := coalesce(auth.role(), '');
  v_super_email text := lower(coalesce((select value from public.platform_settings where key = 'superAdminEmail'), 'Test@admin.com'));
begin
  -- Service-role maintenance, auth triggers, and migrations must remain able to
  -- repair data. Browser clients use authenticated/anon JWT roles.
  if v_jwt_role = 'service_role' then
    return new;
  end if;

  if v_actor_super then
    return new;
  end if;

  if lower(coalesce(old.email, '')) = v_super_email or lower(coalesce(new.email, '')) = v_super_email then
    raise exception 'Super admin profile is locked';
  end if;

  if old.role = 'admin' or new.role = 'admin' then
    raise exception 'Super admin access required for admin profile changes';
  end if;

  if new.wallet_usd is distinct from old.wallet_usd
     or new.wallet_bdt is distinct from old.wallet_bdt then
    raise exception 'Use wallet adjustment workflows for wallet changes';
  end if;

  if not v_actor_admin then
    if new.role is distinct from old.role then
      raise exception 'Admin approval is required to change account role';
    end if;

    if new.status is distinct from old.status
       or new.withdrawals_disabled is distinct from old.withdrawals_disabled
       or new.tasks_disabled is distinct from old.tasks_disabled
       or new.access_restriction_note is distinct from old.access_restriction_note
       or new.access_restricted_at is distinct from old.access_restricted_at
       or new.access_restricted_by is distinct from old.access_restricted_by then
      raise exception 'Admin approval is required to change access controls';
    end if;

    if new.kyc_status is distinct from old.kyc_status
       or new.kyc_rejection_reason is distinct from old.kyc_rejection_reason then
      raise exception 'Admin approval is required to change KYC status';
    end if;

    if new.email is distinct from old.email
       or new.referral_code is distinct from old.referral_code
       or new.referred_by is distinct from old.referred_by
       or new.level is distinct from old.level
       or new.created_at is distinct from old.created_at then
      raise exception 'Protected profile fields cannot be changed directly';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_sensitive_updates on public.profiles;
create trigger guard_profile_sensitive_updates
  before update on public.profiles
  for each row
  execute function public.guard_profile_sensitive_updates();

comment on function public.guard_profile_sensitive_updates() is
  'Blocks direct profile updates that would bypass Super Admin protection, agent approval, wallet workflows, KYC review, or per-user access controls.';
