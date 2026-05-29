-- Remove legacy broad task proof Storage policies that predate the private
-- signed-URL proof flow. The replacement policies in
-- 20260529125222_harden_tasks_and_proof_storage.sql only allow submitter,
-- owning task creator, or admin access to objects referenced by submissions.

drop policy if exists "task-proofs: authenticated users can upload own files" on storage.objects;
drop policy if exists "task-proofs: users can read own proofs, admins see all" on storage.objects;
drop policy if exists "task-proofs: users can update own proofs" on storage.objects;
