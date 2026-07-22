-- Ensure every new auth user (email signup OR Google OAuth) gets a profile row,
-- and enrich provisioning with the name/avatar Google provides.
--
-- This re-asserts the on_auth_user_created trigger so OAuth users are provisioned
-- even if the original trigger was lost in a history reset, and adds avatar_url
-- from the Google identity. It deliberately does NOT read `role` from
-- raw_user_meta_data — role stays 'user' by default so a client cannot
-- self-provision as admin/agent. Elevated roles are only ever set server-side.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, referral_code, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      'User'
    ),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'referral_code', ''),
      'U' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
    ),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(new.raw_user_meta_data ->> 'picture', '')
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

comment on function public.handle_new_user() is
  'Provisions a profiles row for every new auth user (email or OAuth). Populates name + avatar from OAuth metadata; role always defaults to user (never trusted from metadata).';
