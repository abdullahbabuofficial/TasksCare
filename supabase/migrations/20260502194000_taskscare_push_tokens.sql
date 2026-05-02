-- Device tokens for FCM (Android/iOS). Used by Edge Function to notify workers when tasks become available.

create table if not exists public.user_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  fcm_token text not null,
  platform text not null default 'android',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, fcm_token)
);

create index if not exists idx_user_push_tokens_user_id on public.user_push_tokens (user_id);

alter table public.user_push_tokens enable row level security;

drop policy if exists "user_push_tokens_select_own" on public.user_push_tokens;
create policy "user_push_tokens_select_own"
  on public.user_push_tokens for select
  using (auth.uid() = user_id);

drop policy if exists "user_push_tokens_insert_own" on public.user_push_tokens;
create policy "user_push_tokens_insert_own"
  on public.user_push_tokens for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_push_tokens_update_own" on public.user_push_tokens;
create policy "user_push_tokens_update_own"
  on public.user_push_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_push_tokens_delete_own" on public.user_push_tokens;
create policy "user_push_tokens_delete_own"
  on public.user_push_tokens for delete
  using (auth.uid() = user_id);

-- Upsert FCM token from the mobile app (Capacitor).
create or replace function public.upsert_push_token(p_fcm_token text, p_platform text default 'android')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_fcm_token is null or length(trim(p_fcm_token)) < 20 then
    raise exception 'Invalid push token';
  end if;

  insert into public.user_push_tokens (user_id, fcm_token, platform, updated_at)
  values (
    auth.uid(),
    trim(p_fcm_token),
    coalesce(nullif(trim(p_platform), ''), 'android'),
    now()
  )
  on conflict (user_id, fcm_token) do update
    set updated_at = now(),
        platform = excluded.platform;
end;
$$;

comment on function public.upsert_push_token(text, text) is
  'Stores or refreshes the device FCM token for the current user (mobile push).';

grant execute on function public.upsert_push_token(text, text) to authenticated;

-- Clear all tokens for this device user (call before sign-out on mobile).
create or replace function public.delete_my_push_tokens()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  delete from public.user_push_tokens where user_id = auth.uid();
end;
$$;

comment on function public.delete_my_push_tokens() is
  'Removes all registered push tokens for the current session user.';

grant execute on function public.delete_my_push_tokens() to authenticated;
