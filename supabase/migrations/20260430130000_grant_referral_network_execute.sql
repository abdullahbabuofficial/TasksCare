-- Ensure authenticated users can invoke referral_network (some DBs revoke default PUBLIC execute).
grant execute on function public.referral_network(uuid) to authenticated;
