-- Task proof screenshots use avatars/{user_id}/proofs/* — allow up to 10MB per object
update storage.buckets
set file_size_limit = 10485760
where id = 'avatars';
