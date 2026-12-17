-- Remove the obsolete "Recusar cobrança" action.
-- The client action has been removed and production has no database object
-- depending on this RPC. No charge rows are modified by this migration.

drop function if exists public.cancel_charge(uuid);
