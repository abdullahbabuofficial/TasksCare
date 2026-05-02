-- Attachments for support_messages.
--
-- Design choice: a single optional attachment per message (covers ~95% of
-- real support exchanges and keeps the UI simple). The columns are
-- nullable so existing rows are unaffected.
--
-- Storage:
--   * Bucket `support-attachments`, NOT public — files are accessed via
--     signed URLs created by the client.
--   * Path layout: `tickets/<ticket_id>/<random_id>-<filename>`.
--   * RLS on `storage.objects` reuses the existing `support_tickets`
--     RLS to determine "can this caller see this ticket?". Users see
--     their own; consultants see assigned/unassigned; admins see all.
--
-- This migration is idempotent.

-- 1) Columns ----------------------------------------------------------
alter table public.support_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size integer;

-- Soft size guard at the DB layer (5 MB). The client also checks.
alter table public.support_messages
  drop constraint if exists support_messages_attachment_size_check;
alter table public.support_messages
  add constraint support_messages_attachment_size_check
  check (attachment_size is null or attachment_size between 0 and 5242880);

-- 2) Bucket -----------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('support-attachments', 'support-attachments', false)
on conflict (id) do update set public = excluded.public;

-- 3) Storage RLS -----------------------------------------------------
-- Path layout enforced: first folder must equal 'tickets', second folder
-- must be the ticket UUID. Visibility piggybacks on RLS over
-- `support_tickets`: the EXISTS subquery only returns rows the calling
-- user can see, so the bucket inherits ticket-level access.

drop policy if exists "support_attachments_storage_select"
  on storage.objects;
create policy "support_attachments_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and (storage.foldername(name))[1] = 'tickets'
    and exists (
      select 1 from public.support_tickets t
      where t.id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "support_attachments_storage_insert"
  on storage.objects;
create policy "support_attachments_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'support-attachments'
    and (storage.foldername(name))[1] = 'tickets'
    and exists (
      select 1 from public.support_tickets t
      where t.id::text = (storage.foldername(name))[2]
    )
  );

-- DELETE: only the original uploader (or an admin via the broader
-- profile RLS that already lets admins read/update everything via
-- `is_admin()`). For now only allow admins to delete from storage —
-- regular users and consultants leave their attachments in place.
drop policy if exists "support_attachments_storage_delete"
  on storage.objects;
create policy "support_attachments_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );
