-- TasksCare Phase 1 backend hardening.
--
-- Why this exists:
-- * The old "tasks_select_published" policy exposed every task row to every
--   authenticated account. Worker task discovery must only expose tasks that
--   can actually accept submissions.
-- * Proof screenshots can contain private account data. The task-proofs bucket
--   must stay private and object reads must be tied back to task_submissions.
--
-- This migration is intentionally limited to idempotent RLS and Storage bucket
-- policy DDL. It does not update existing task/submission rows or rely on
-- service-role behavior in client-facing policies.

-- 1) Task visibility --------------------------------------------------------
-- Admins keep their existing "tasks_select_admin" policy through public.is_admin().
-- Creators keep read access to their own campaigns so agent/admin create and
-- update flows still have the SELECT policy required by PostgreSQL RLS.
-- Normal workers only see rows that are truly open for submission.

alter table public.tasks enable row level security;

drop policy if exists "tasks_select_worker_open" on public.tasks;
drop policy if exists "tasks_select_creator" on public.tasks;

-- Replace the historical broad authenticated SELECT policy with explicit
-- worker visibility. This is the policy that allowed pending, paused, expired,
-- rejected, and full tasks to leak through direct table queries.
drop policy if exists "tasks_select_published" on public.tasks;

create policy "tasks_select_worker_open"
  on public.tasks for select
  to authenticated
  using (
    status = 'available'
    and slots_available > 0
    and (expires_at is null or expires_at > now())
  );

create policy "tasks_select_creator"
  on public.tasks for select
  to authenticated
  using (auth.uid() = created_by);

-- Task creators need submitter profile basics in review joins. This does not
-- open the full profile table to every authenticated account.
drop policy if exists "profiles_select_task_review_participants" on public.profiles;

create policy "profiles_select_task_review_participants"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.task_submissions s
      join public.tasks t on t.id = s.task_id
      where s.user_id = profiles.id
        and t.created_by = auth.uid()
    )
  );

-- 2) Private proof storage --------------------------------------------------
-- The client-facing proof flow uses object paths in task_submissions.proof_url.
-- For compatibility while the frontend is repaired, policies accept either the
-- bare object path ("<user-id>/proofs/file.png") or the bucket-prefixed path
-- ("task-proofs/<user-id>/proofs/file.png"). Public URLs are intentionally not
-- a storage access contract for this private bucket.

insert into storage.buckets (id, name, public)
values ('task-proofs', 'task-proofs', false)
on conflict (id) do update set
  name = excluded.name,
  public = false;

drop policy if exists "task_proofs_insert_own_folder" on storage.objects;
drop policy if exists "task_proofs_select_submission_participants" on storage.objects;
drop policy if exists "task_proofs_delete_own_unaccepted" on storage.objects;

-- Authenticated submitters can upload proof files only into their own user-id
-- folder. This keeps proof paths aligned with the submission user_id checks
-- below and prevents cross-user proof references from becoming readable.
create policy "task_proofs_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'task-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Proof reads are allowed only when the object is referenced by a submission
-- and the caller is the submitter, the task creator/agent, or an admin. The
-- object path must live under the submitter's user-id folder so a malicious
-- submission cannot point at another user's proof object and make it readable.
create policy "task_proofs_select_submission_participants"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'task-proofs'
    and (
      exists (
        select 1
        from public.task_submissions s
        where (
            s.proof_url = name
            or s.proof_url = bucket_id || '/' || name
          )
          and (storage.foldername(name))[1] = s.user_id::text
          and (
            s.user_id = auth.uid()
            or public.is_admin()
          )
      )
      or exists (
        select 1
        from public.task_submissions s
        join public.tasks t on t.id = s.task_id
        where (
            s.proof_url = name
            or s.proof_url = bucket_id || '/' || name
          )
          and (storage.foldername(name))[1] = s.user_id::text
          and t.created_by = auth.uid()
      )
    )
  );

-- Submitters can remove their own proof object while cleaning up a draft,
-- failed submit, pending review, or rejected submission. Once a submission is
-- approved, the proof remains retained for audit/reconciliation.
create policy "task_proofs_delete_own_unaccepted"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'task-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1
      from public.task_submissions s
      where (
          s.proof_url = name
          or s.proof_url = bucket_id || '/' || name
        )
        and (storage.foldername(name))[1] = s.user_id::text
        and s.status = 'approved'
    )
  );
