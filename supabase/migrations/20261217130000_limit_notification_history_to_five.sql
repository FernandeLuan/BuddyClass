-- Keep the inbox compact and bound its storage growth per recipient.
-- Existing rows are trimmed once, and future inserts retain only the five newest.

create index if not exists notifications_recipient_created_id_idx
  on public.notifications (recipient_id, created_at desc, id desc);

with ranked_notifications as (
  select
    id,
    row_number() over (
      partition by recipient_id
      order by created_at desc, id desc
    ) as row_number
  from public.notifications
)
delete from public.notifications as notification
using ranked_notifications
where notification.id = ranked_notifications.id
  and ranked_notifications.row_number > 5;

create or replace function public.prune_notification_history_to_five()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Serialize inserts for one recipient so simultaneous events cannot leave
  -- more than five rows behind.
  perform pg_advisory_xact_lock(
    hashtextextended(new.recipient_id::text, 0)
  );

  delete from public.notifications as notification
  where notification.id in (
    select id
    from public.notifications
    where recipient_id = new.recipient_id
    order by created_at desc, id desc
    offset 5
  );

  return new;
end;
$$;

revoke all on function public.prune_notification_history_to_five()
  from public, anon, authenticated;

drop trigger if exists notifications_keep_five_per_recipient
  on public.notifications;

create trigger notifications_keep_five_per_recipient
  after insert on public.notifications
  for each row
  execute function public.prune_notification_history_to_five();

comment on function public.prune_notification_history_to_five() is
  'Retains only the five most recent notifications per recipient. Older rows are removed as new notifications arrive.';
