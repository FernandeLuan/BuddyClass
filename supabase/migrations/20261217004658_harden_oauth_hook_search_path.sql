create or replace function public.hook_restrict_uninvited_oauth_signups(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  provider text;
begin
  provider := event->'user'->'app_metadata'->>'provider';

  if provider is not null and provider <> 'email' then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'message', 'Este e-mail ainda não foi autorizado no Buddy Class. Peça ao administrador para cadastrar seu acesso.',
        'http_code', 403
      )
    );
  end if;

  return '{}'::jsonb;
end;
$$;
