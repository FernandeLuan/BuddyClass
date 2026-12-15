begin;

-- This function is only an AFTER INSERT trigger handler. It is not an RPC
-- endpoint and must not be executable through the exposed Data API.
revoke all on function public.notify_students_after_activity_release_insert() from public, anon, authenticated;

commit;
