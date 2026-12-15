-- Allow more than one administrator, so every collaborator can have their own
-- admin account. Admin rows are still only created server-side (service role)
-- or by the database owner; the public and signed-in users cannot add one.
drop index if exists public.admin_singleton;
