# Invite student Edge Function

The `invite-student` function is the server-side entry point used by the administrator to invite a student.

- Requires an authenticated administrator session.
- Creates or links the student's Supabase Auth identity and Buddy Class profile.
- Keeps role assignment and invitation validation on the server.
- The frontend must call this function instead of using the service-role key.

Deployments are managed by `.github/workflows/supabase-migrations.yml`.

The Supabase deployment workflow keeps this function as the only active Buddy Class Edge Function. The retired AI evaluation endpoint is removed idempotently during deployment.
