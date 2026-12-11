-- The initial schema defines owner-only RLS policies but does not grant the
-- authenticated role SQL privileges on the underlying tables. RLS policies do
-- not grant those privileges; PostgREST therefore returns "permission denied".
-- Keep the existing owner policies intact and add only the missing grants.

grant select on table public.profiles to authenticated;

grant select, insert, update on table public.business_settings to authenticated;

grant select, insert, update, delete on table public.receipts to authenticated;

-- Receipt numbering calls nextval from an insert trigger. nextval requires
-- sequence USAGE, which the initial schema explicitly revoked.
revoke all on sequence public.receipt_number_seq from public, anon;
grant usage on sequence public.receipt_number_seq to authenticated;
