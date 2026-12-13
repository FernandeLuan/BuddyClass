-- Allow the authenticated administrator client to upsert class enrollments.
-- Row Level Security remains authoritative: enrollments_admin_manage permits
-- writes only when public.is_admin() is true. Student users retain read-only access.
grant insert, update on table public.enrollments to authenticated;
