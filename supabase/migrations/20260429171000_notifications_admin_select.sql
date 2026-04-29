-- Let admins verify and audit notification broadcasts from the admin UI.
-- Users keep their existing own-notification access from the core migration.

create policy "notifications_select_admin"
  on public.notifications for select
  using (public.is_admin());
