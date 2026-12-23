-- 202612230001_register_organisation_v2.sql
-- Self-service organisation registration RPC callable by the anon role (SECURITY DEFINER).
-- Allows atomic organisation + profile + business_settings creation immediately after
-- supabase.auth.signUp(), without requiring an authenticated session. The auth user is
-- resolved from the supplied email, which must already exist in auth.users (created by
-- signUp). Idempotent: returns existing org_id if a profile already exists for the user.

create or replace function public.register_organisation_v2(
  p_org_name text,
  p_org_type text,
  p_owner_name text,
  p_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_email text;
  v_allow boolean;
  v_org_id uuid;
  v_clean_name text := trim(coalesce(p_org_name, ''));
  v_clean_type text := coalesce(nullif(trim(coalesce(p_org_type, '')), ''), 'Services');
  v_clean_owner text := trim(coalesce(p_owner_name, ''));
  v_clean_email text := lower(trim(coalesce(p_email, '')));
  v_base_slug text;
  v_slug text;
  v_suffix int := 0;
  v_base_prefix text;
  v_prefix text;
begin
  if v_clean_email = '' then
    raise exception 'Email address is required';
  end if;

  if length(v_clean_name) < 2 then
    raise exception 'Enter an organisation name';
  end if;

  select allow_new_registrations into v_allow
  from public.platform_settings
  where id = 1;

  if coalesce(v_allow, true) = false then
    raise exception 'New organisation registrations are currently paused';
  end if;

  select u.id into v_uid
  from auth.users u
  where lower(u.email) = v_clean_email
  limit 1;

  if v_uid is null then
    raise exception 'No account found for this email. Sign up first.';
  end if;

  -- Idempotent: if a profile already exists for this user, return its organisation.
  if exists (select 1 from public.profiles p where p.id = v_uid) then
    select p.organisation_id into v_org_id
    from public.profiles p
    where p.id = v_uid
    limit 1;
    if v_org_id is not null then
      return v_org_id;
    end if;
    raise exception 'This account already belongs to an organisation';
  end if;

  select u.email into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null then
    raise exception 'Verified account email not found';
  end if;

  if v_clean_owner = '' then
    v_clean_owner := v_email;
  end if;

  v_base_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
  v_base_slug := trim(both '-' from v_base_slug);
  if v_base_slug = '' then
    v_base_slug := 'org';
  end if;
  v_slug := v_base_slug;
  while exists (select 1 from public.organisations o where o.slug = v_slug) loop
    v_suffix := v_suffix + 1;
    v_slug := v_base_slug || '-' || v_suffix::text;
  end loop;

  v_base_prefix := upper(regexp_replace(v_clean_name, '[^A-Za-z0-9]', '', 'g'));
  v_base_prefix := left(coalesce(nullif(v_base_prefix, ''), 'SR'), 4);
  if length(v_base_prefix) < 2 then
    v_base_prefix := 'SR';
  end if;
  if v_base_prefix = 'BC' then
    v_base_prefix := 'SR';
  end if;
  v_prefix := v_base_prefix;
  v_suffix := 1;
  while exists (select 1 from public.organisations o where o.receipt_prefix = v_prefix) loop
    v_suffix := v_suffix + 1;
    v_prefix := left(v_base_prefix, 4) || v_suffix::text;
  end loop;

  insert into public.organisations (
    name,
    slug,
    organisation_type,
    owner_id,
    owner_name,
    registration_email,
    status,
    receipt_prefix,
    next_receipt_number
  )
  values (
    v_clean_name,
    v_slug,
    v_clean_type,
    v_uid,
    v_clean_owner,
    v_clean_email,
    'active',
    v_prefix,
    1
  )
  returning id into v_org_id;

  insert into public.profiles (
    id,
    owner_id,
    organisation_id,
    email,
    role,
    full_name,
    status,
    joined_at
  )
  values (
    v_uid,
    v_uid,
    v_org_id,
    v_clean_email,
    'owner',
    v_clean_owner,
    'active',
    now()
  );

  insert into public.business_settings (
    id,
    organisation_id,
    business_name,
    organisation_type,
    email,
    footer_message,
    currency
  )
  values (
    v_uid,
    v_org_id,
    v_clean_name,
    v_clean_type,
    v_clean_email,
    'Thank you for choosing ' || v_clean_name || '. We appreciate your business.',
    'GHS'
  );

  insert into public.platform_activity_logs (
    action,
    actor_id,
    actor_email,
    actor_role,
    target_organisation_id,
    target_user_id,
    target_label,
    details
  )
  values (
    'organisation_registered',
    v_uid,
    v_clean_email,
    'owner',
    v_org_id,
    v_uid,
    v_clean_name,
    jsonb_build_object('organisation_type', v_clean_type, 'receipt_prefix', v_prefix)
  );

  return v_org_id;
end;
$$;

revoke all on function public.register_organisation_v2(text, text, text, text) from public, anon, authenticated;
grant execute on function public.register_organisation_v2(text, text, text, text) to anon, authenticated;
