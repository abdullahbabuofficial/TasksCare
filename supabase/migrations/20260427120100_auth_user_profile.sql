-- Create profile row when a Supabase Auth user is created
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, referral_code)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', 'User'),
    coalesce(
      new.raw_user_meta_data->>'referral_code',
      'U' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Supabase: trigger on auth.users
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
