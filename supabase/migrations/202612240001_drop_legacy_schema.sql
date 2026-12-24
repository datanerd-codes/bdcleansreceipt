-- 202612240001_drop_legacy_schema.sql
-- DESTRUCTIVE CLEANUP MIGRATION
-- Confirmed replacement of the legacy Swift Receipt / Baiden Cleans multi-organisation schema
-- on the target BrillaAgency Supabase project (uoukmlvibauzdevfiusd).
-- Drops all legacy functions, triggers, tables, and sequences cleanly before creating the
-- BrillaAgency Real Estate Financial & Transaction Management System schema.

-- 1. Drop legacy functions (cascade cleans up dependent triggers)
drop function if exists public.register_organisation_v2(text, text, text, text) cascade;
drop function if exists public.register_organisation(text, text, text) cascade;
drop function if exists public.provision_super_admin(text) cascade;
drop function if exists public.get_public_receipt_bundle(text) cascade;
drop function if exists public.get_public_receipt(text) cascade;
drop function if exists public.ensure_own_profile(text) cascade;
drop function if exists public.can_access_org_receipt(uuid) cascade;
drop function if exists public.can_access_receipt(uuid) cascade;
drop function if exists public.set_receipt_creator() cascade;
drop function if exists public.assign_receipt_number() cascade;
drop function if exists public.sync_organisation_from_settings() cascade;
drop function if exists public.set_updated_at() cascade;
drop function if exists public.is_active_platform_admin() cascade;
drop function if exists public.is_super_admin() cascade;
drop function if exists public.is_organisation_active(uuid) cascade;
drop function if exists public.is_active_owner() cascade;
drop function if exists public.current_user_organisation_id() cascade;
drop function if exists public._require_platform_admin(text) cascade;
drop function if exists public.admin_overview() cascade;
drop function if exists public.admin_list_organisations() cascade;
drop function if exists public.admin_get_organisation(uuid) cascade;
drop function if exists public.admin_set_organisation_status(uuid, text, text) cascade;
drop function if exists public.admin_list_admins() cascade;
drop function if exists public.admin_appoint_admin(text, text, jsonb) cascade;
drop function if exists public.admin_update_admin(uuid, text, text, jsonb) cascade;
drop function if exists public.admin_list_users() cascade;
drop function if exists public.admin_list_logs() cascade;
drop function if exists public.admin_get_settings() cascade;
drop function if exists public.admin_update_settings(text, text, text, boolean, boolean, text) cascade;

-- 2. Drop legacy tables
drop table if exists public.platform_activity_logs cascade;
drop table if exists public.platform_admins cascade;
drop table if exists public.platform_settings cascade;
drop table if exists public.receipts cascade;
drop table if exists public.business_settings cascade;
drop table if exists public.profiles cascade;
drop table if exists public.organisations cascade;
drop table if exists public.baidencleansreceipt cascade;

-- 3. Drop legacy sequences
drop sequence if exists public.receipt_number_seq cascade;
