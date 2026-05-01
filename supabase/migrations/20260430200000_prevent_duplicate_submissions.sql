-- Prevent a user from submitting pending proof for the same task more than once.
-- Using a partial unique index allows resubmission after a rejection.
create unique index if not exists task_submissions_one_pending_per_user
  on public.task_submissions (task_id, user_id)
  where status = 'pending';
