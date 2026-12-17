-- Deny unsolicited OAuth account creation.
-- Existing users can still sign in, and administrator-created email invitations remain allowed.
create or replace function public.hook_restrict_uninvited_oauth_signups(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  provider text;
begin
  provider := event->'user'->'app_metadata'->>'provider';

  if provider is not null and provider <> 'email' then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'message', 'Este e-mail ainda não foi autorizado no Buddy Class. Peça ao administrador para cadastrar seu acesso.',
        'http_code', 403
      )
    );
  end if;

  return '{}'::jsonb;
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_restrict_uninvited_oauth_signups(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_restrict_uninvited_oauth_signups(jsonb) from authenticated, anon, public;
