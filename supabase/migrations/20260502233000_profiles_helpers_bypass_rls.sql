-- SECURITY DEFINER alone still applies RLS to inner SELECTs on profiles,
-- which re-invokes policies that call these helpers → infinite recursion.
-- Disable row_security for the function body (standard Supabase pattern).

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.is_consultant()
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'consultant'
  );
$$;
