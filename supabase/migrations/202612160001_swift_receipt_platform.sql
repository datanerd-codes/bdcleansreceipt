-- 202612160001_swift_receipt_platform.sql
-- Transform the single-owner receipt app into Swift Receipt:
--   * Multi-organisation SaaS schema (organisations, scoped profiles/settings/receipts)
--   * Preserves existing Baiden Cleans organisation, owner, staff, settings, receipts, and receipt numbering
--   * Platform administration (platform_admins, platform_settings, platform_activity_logs)
--   * Strict RLS isolation, organisation suspension enforcement, and server-side Super Admin security

-- 1. Organisations table
create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text unique,
  organisation_type text not null default 'Cleaning Services',
  owner_id uuid references auth.users(id) on delete set null,
  owner_name text not null default 'Business Owner',
  registration_email text not null,
  logo_url text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  suspended_reason text,
  suspended_at timestamptz,
  suspended_by uuid references auth.users(id) on delete set null,
  receipt_prefix text not null default 'SR' check (receipt_prefix ~ '^[A-Z0-9]{2,8}$'),
  next_receipt_number bigint not null default 1 check (next_receipt_number >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organisations_status_idx on public.organisations(status, created_at desc);
create index if not exists organisations_owner_idx on public.organisations(owner_id);

drop trigger if exists organisations_updated_at on public.organisations;
create trigger organisations_updated_at
before update on public.organisations
for each row execute function public.set_updated_at();

-- 2. Platform administrators table
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null check (role in ('super_admin', 'platform_admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'revoked')),
  is_primary boolean not null default false,
  permissions jsonb not null default '{"view_organisations":true,"manage_organisations":true,"view_users":true,"view_analytics":true,"view_activity_logs":true,"manage_platform_settings":false}'::jsonb,
  appointed_by uuid references auth.users(id) on delete set null,
  appointed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_admins_primary_check check (not is_primary or (role = 'super_admin' and status = 'active'))
);

create unique index if not exists platform_admins_primary_idx
  on public.platform_admins(is_primary) where is_primary = true;
create unique index if not exists platform_admins_email_lower_idx
  on public.platform_admins(lower(email));

drop trigger if exists platform_admins_updated_at on public.platform_admins;
create trigger platform_admins_updated_at
before update on public.platform_admins
for each row execute function public.set_updated_at();

-- 3. Platform settings singleton
create table if not exists public.platform_settings (
  id int primary key default 1 check (id = 1),
  platform_name text not null default 'Swift Receipt',
  support_email text not null default 'support@swiftreceipt.app',
  support_phone text,
  default_currency text not null default 'GHS',
  allow_new_registrations boolean not null default true,
  maintenance_mode boolean not null default false,
  default_receipt_footer text not null default 'Thank you for your business.',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists platform_settings_updated_at on public.platform_settings;
create trigger platform_settings_updated_at
before update on public.platform_settings
for each row execute function public.set_updated_at();

-- 4. Platform activity logs (immutable via RLS)
create table if not exists public.platform_activity_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  actor_role text,
  target_organisation_id uuid references public.organisations(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  target_label text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_activity_logs_created_idx
  on public.platform_activity_logs(created_at desc);
create index if not exists platform_activity_logs_org_idx
  on public.platform_activity_logs(target_organisation_id, created_at desc);
create index if not exists platform_activity_logs_action_idx
  on public.platform_activity_logs(action, created_at desc);

-- 5. Extend existing workspace tables for multi-organisation isolation
drop index if exists public.profiles_single_owner_idx;

alter table public.profiles
  add column if not exists organisation_id uuid references public.organisations(id) on delete restrict;

alter table public.business_settings
  add column if not exists organisation_id uuid references public.organisations(id) on delete cascade,
  add column if not exists organisation_type text not null default 'Services';

alter table public.receipts
  add column if not exists organisation_id uuid references public.organisations(id) on delete restrict;

-- Drop global receipt_number uniqueness so each organisation owns its own sequence namespace
alter table public.receipts drop constraint if exists receipts_receipt_number_key;
create unique index if not exists receipts_org_number_uidx
  on public.receipts(organisation_id, receipt_number);

create index if not exists profiles_org_idx on public.profiles(organisation_id, role, status);
create unique index if not exists profiles_one_owner_per_org_idx
  on public.profiles(organisation_id) where role = 'owner';
create unique index if not exists business_settings_org_uidx
  on public.business_settings(organisation_id);
create index if not exists receipts_org_created_idx
  on public.receipts(organisation_id, created_at desc);

-- 6. Preserve Baiden Cleans as the first organisation on Swift Receipt
do $$
declare
  v_baiden_org_id uuid;
  v_owner record;
  v_bs record;
  v_max_num bigint;
  v_seq_num bigint;
  v_next_num bigint;
  v_has_existing boolean;
begin
  select id into v_baiden_org_id
  from public.organisations
  where slug = 'baiden-cleans'
  limit 1;

  select exists (select 1 from public.profiles where role = 'owner')
      or exists (select 1 from public.business_settings)
      or exists (select 1 from public.receipts)
  into v_has_existing;

  if v_baiden_org_id is null then
    select id, email, full_name, created_at
    into v_owner
    from public.profiles
    where role = 'owner'
    order by created_at asc
    limit 1;

    select *
    into v_bs
    from public.business_settings
    order by updated_at asc
    limit 1;

    select coalesce(max((regexp_match(receipt_number, '(\d+)$'))[1]::bigint), 0) + 1
    into v_max_num
    from public.receipts;

    begin
      select case when is_called then last_value + 1 else last_value end
      into v_seq_num
      from public.receipt_number_seq;
    exception when others then
      v_seq_num := 1;
    end;

    v_next_num := greatest(coalesce(v_max_num, 1), coalesce(v_seq_num, 1), 1);

    -- Only seed Baiden Cleans if existing records exist or as the initial preserved org
    insert into public.organisations (
      name,
      slug,
      organisation_type,
      owner_id,
      owner_name,
      registration_email,
      logo_url,
      status,
      receipt_prefix,
      next_receipt_number,
      created_at
    )
    values (
      coalesce(nullif(v_bs.business_name, ''), 'Baiden Cleans'),
      'baiden-cleans',
      'Cleaning Services',
      v_owner.id,
      coalesce(nullif(v_owner.full_name, ''), nullif(v_owner.email, ''), 'Baiden Cleans Owner'),
      coalesce(nullif(v_owner.email, ''), nullif(v_bs.email, ''), 'contact@baidencleans.com'),
      coalesce(nullif(v_bs.logo_url, ''), '/brand/baiden-cleans-icon.svg'),
      'active',
      'BC',
      v_next_num,
      coalesce(v_owner.created_at, now())
    )
    returning id into v_baiden_org_id;
  end if;

  if v_baiden_org_id is not null then
    -- Link owner & staff profiles belonging to the existing Baiden Cleans workspace
    update public.profiles
    set organisation_id = v_baiden_org_id
    where organisation_id is null;

    update public.business_settings
    set organisation_id = v_baiden_org_id,
        organisation_type = case
          when coalesce(nullif(organisation_type, ''), 'Services') = 'Services'
            then 'Cleaning Services'
          else organisation_type
        end
    where organisation_id is null;

    update public.receipts
    set organisation_id = v_baiden_org_id
    where organisation_id is null;
  end if;
end $$;

-- Keep organisation name/logo/type synced when an owner saves business_settings
create or replace function public.sync_organisation_from_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.organisation_id is not null then
    update public.organisations
    set name = coalesce(nullif(trim(new.business_name), ''), name),
        logo_url = new.logo_url,
        organisation_type = coalesce(nullif(trim(new.organisation_type), ''), organisation_type)
    where id = new.organisation_id;
  end if;
  return new;
end;
$$;

drop trigger if exists business_settings_sync_org on public.business_settings;
create trigger business_settings_sync_org
after insert or update on public.business_settings
for each row execute function public.sync_organisation_from_settings();

-- 7. Per-organisation atomic receipt numbering (preserves Baiden Cleans BC-YYYY-NNNN sequence)
create or replace function public.assign_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_num bigint;
begin
  if new.organisation_id is null then
    select p.organisation_id
    into new.organisation_id
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active';
  end if;

  if new.organisation_id is null then
    raise exception 'An active organisation membership is required to issue receipts';
  end if;

  update public.organisations
  set next_receipt_number = next_receipt_number + 1
  where id = new.organisation_id
  returning receipt_prefix, next_receipt_number - 1
  into v_prefix, v_num;

  if v_prefix is null then
    raise exception 'Organisation not found for receipt numbering';
  end if;

  new.receipt_number := v_prefix || '-' || extract(year from now())::int::text || '-' || lpad(v_num::text, 4, '0');
  return new;
end;
$$;

drop trigger if exists receipts_assign_number on public.receipts;
create trigger receipts_assign_number
before insert on public.receipts
for each row execute function public.assign_receipt_number();

-- 8. Security helper functions (SECURITY DEFINER, non-recursive)
create or replace function public.is_active_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins a
    where a.user_id = auth.uid()
      and a.status = 'active'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins a
    where a.user_id = auth.uid()
      and a.role = 'super_admin'
      and a.status = 'active'
  );
$$;

create or replace function public.is_organisation_active(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisations o
    where o.id = p_org_id
      and o.status = 'active'
  );
$$;

create or replace function public.is_active_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'owner'
      and p.status = 'active'
  );
$$;

create or replace function public.current_user_organisation_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organisation_id
  from public.profiles p
  where p.id = auth.uid()
  limit 1;
$$;

revoke all on function public.is_active_platform_admin() from public, anon;
grant execute on function public.is_active_platform_admin() to authenticated;
revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;
revoke all on function public.is_organisation_active(uuid) from public, anon;
grant execute on function public.is_organisation_active(uuid) to authenticated;
revoke all on function public.is_active_owner() from public, anon;
grant execute on function public.is_active_owner() to authenticated;
revoke all on function public.current_user_organisation_id() from public, anon;
grant execute on function public.current_user_organisation_id() to authenticated;

-- Update receipt access helpers to isolate by organisation_id and enforce active organisation for writes
create or replace function public.can_access_org_receipt(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles actor
    where actor.id = auth.uid()
      and actor.status = 'active'
      and actor.organisation_id = p_org_id
  );
$$;

revoke all on function public.can_access_org_receipt(uuid) from public, anon;
grant execute on function public.can_access_org_receipt(uuid) to authenticated;

create or replace function public.set_receipt_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_org_id uuid;
  v_org_status text;
begin
  select coalesce(nullif(p.full_name,''), p.email, 'Business owner'),
         p.organisation_id,
         o.status
    into v_name, v_org_id, v_org_status
  from public.profiles p
  join public.organisations o on o.id = p.organisation_id
  where p.id = auth.uid()
    and p.status = 'active'
    and p.role in ('owner','staff');

  if auth.uid() is null or v_name is null or v_org_id is null then
    raise exception 'An active owner or staff profile is required to create receipts';
  end if;

  if v_org_status <> 'active' then
    raise exception 'This organisation account is suspended. Receipt creation is disabled.';
  end if;

  new.created_by := auth.uid();
  new.created_by_name := v_name;
  new.organisation_id := v_org_id;
  return new;
end;
$$;

drop trigger if exists receipts_set_creator on public.receipts;
create trigger receipts_set_creator
before insert on public.receipts
for each row execute function public.set_receipt_creator();

-- 9. Enable RLS & define strict policies across all tables
alter table public.organisations enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_settings enable row level security;
alter table public.platform_activity_logs enable row level security;
alter table public.profiles enable row level security;
alter table public.business_settings enable row level security;
alter table public.receipts enable row level security;

-- Organisations policies
drop policy if exists "members read own organisation" on public.organisations;
drop policy if exists "platform admins read all organisations" on public.organisations;

create policy "members read own organisation" on public.organisations
  for select to authenticated
  using (id = public.current_user_organisation_id());

create policy "platform admins read all organisations" on public.organisations
  for select to authenticated
  using (public.is_active_platform_admin());

-- Platform admins policies (read-only for authenticated; writes are server-only)
drop policy if exists "users read own admin record" on public.platform_admins;
drop policy if exists "active platform admins read roster" on public.platform_admins;

create policy "users read own admin record" on public.platform_admins
  for select to authenticated
  using (user_id = auth.uid());

create policy "active platform admins read roster" on public.platform_admins
  for select to authenticated
  using (public.is_active_platform_admin());

-- Platform settings policies (readable for registration gating, writable only via server-side Super Admin)
drop policy if exists "public reads platform settings" on public.platform_settings;
create policy "public reads platform settings" on public.platform_settings
  for select to anon, authenticated
  using (id = 1);

-- Platform activity logs policies (immutable; readable only by active platform admins)
drop policy if exists "platform admins read activity logs" on public.platform_activity_logs;
create policy "platform admins read activity logs" on public.platform_activity_logs
  for select to authenticated
  using (public.is_active_platform_admin());

-- Profiles policies (non-recursive)
drop policy if exists "users read own profile" on public.profiles;
drop policy if exists "active owners read team profiles" on public.profiles;
drop policy if exists "platform admins read profiles" on public.profiles;

create policy "users read own profile" on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy "active owners read team profiles" on public.profiles
  for select to authenticated
  using (
    public.is_active_owner()
    and organisation_id = public.current_user_organisation_id()
  );

create policy "platform admins read profiles" on public.profiles
  for select to authenticated
  using (public.is_active_platform_admin());

-- Business settings policies (isolated by organisation_id & requires active org for mutations)
drop policy if exists "active workspace reads settings" on public.business_settings;
drop policy if exists "owner inserts own settings" on public.business_settings;
drop policy if exists "owner updates own settings" on public.business_settings;

create policy "active workspace reads settings" on public.business_settings
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles actor
      where actor.id = auth.uid()
        and actor.status = 'active'
        and actor.organisation_id = business_settings.organisation_id
    )
  );

create policy "owner inserts own settings" on public.business_settings
  for insert to authenticated
  with check (
    id = auth.uid()
    and organisation_id = public.current_user_organisation_id()
    and public.is_active_owner()
    and public.is_organisation_active(organisation_id)
  );

create policy "owner updates own settings" on public.business_settings
  for update to authenticated
  using (
    organisation_id = public.current_user_organisation_id()
    and public.is_active_owner()
    and public.is_organisation_active(organisation_id)
  )
  with check (
    organisation_id = public.current_user_organisation_id()
    and public.is_active_owner()
    and public.is_organisation_active(organisation_id)
  );

-- Receipts policies (strictly isolated by organisation_id; writes blocked when org is suspended)
drop policy if exists "active workspace reads receipts" on public.receipts;
drop policy if exists "active workspace creates receipts" on public.receipts;
drop policy if exists "active workspace shares receipts" on public.receipts;
drop policy if exists "owner deletes workspace receipts" on public.receipts;

create policy "active workspace reads receipts" on public.receipts
  for select to authenticated
  using (public.can_access_org_receipt(organisation_id));

create policy "active workspace creates receipts" on public.receipts
  for insert to authenticated
  with check (
    public.can_access_org_receipt(organisation_id)
    and public.is_organisation_active(organisation_id)
  );

create policy "active workspace shares receipts" on public.receipts
  for update to authenticated
  using (
    public.can_access_org_receipt(organisation_id)
    and public.is_organisation_active(organisation_id)
  )
  with check (
    public.can_access_org_receipt(organisation_id)
    and public.is_organisation_active(organisation_id)
  );

create policy "owner deletes workspace receipts" on public.receipts
  for delete to authenticated
  using (
    public.can_access_org_receipt(organisation_id)
    and public.is_active_owner()
    and public.is_organisation_active(organisation_id)
  );

-- Grants
revoke all on table public.organisations from anon, authenticated;
grant select on table public.organisations to authenticated;

revoke all on table public.platform_admins from anon, authenticated;
grant select on table public.platform_admins to authenticated;

revoke all on table public.platform_settings from anon, authenticated;
grant select on table public.platform_settings to anon, authenticated;

revoke all on table public.platform_activity_logs from anon, authenticated;
grant select on table public.platform_activity_logs to authenticated;

grant select on table public.profiles to authenticated;
grant select, insert, update on table public.business_settings to authenticated;
grant select, insert, update, delete on table public.receipts to authenticated;
grant update (is_public, public_token) on table public.receipts to authenticated;

-- 10. Public receipt bundle RPC scoped per receipt's own organisation
create or replace function public.get_public_receipt_bundle(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'receipt', jsonb_build_object(
      'receipt_number', r.receipt_number,
      'customer_name', r.customer_name,
      'customer_phone', r.customer_phone,
      'customer_email', r.customer_email,
      'customer_address', r.customer_address,
      'service_type', r.service_type,
      'service_description', r.service_description,
      'service_location', r.service_location,
      'service_date', r.service_date,
      'total_amount', r.total_amount,
      'amount_paid', r.amount_paid,
      'outstanding_balance', r.outstanding_balance,
      'payment_method', r.payment_method,
      'payment_date', r.payment_date,
      'payment_status', r.payment_status,
      'additional_notes', r.additional_notes,
      'created_at', r.created_at
    ),
    'settings', coalesce((
      select jsonb_build_object(
        'business_name', coalesce(nullif(s.business_name,''), o.name),
        'organisation_type', coalesce(nullif(s.organisation_type,''), o.organisation_type),
        'logo_url', coalesce(s.logo_url, o.logo_url),
        'phone', s.phone,
        'email', s.email,
        'address', s.address,
        'website', s.website,
        'footer_message', s.footer_message,
        'currency', s.currency
      )
      from public.organisations o
      left join public.business_settings s on s.organisation_id = o.id
      where o.id = r.organisation_id
      limit 1
    ), '{}'::jsonb)
  )
  from public.receipts r
  where r.public_token = p_token and r.is_public = true
  limit 1;
$$;

revoke all on function public.get_public_receipt_bundle(text) from public;
grant execute on function public.get_public_receipt_bundle(text) to anon, authenticated;

-- 11. Self-service organisation registration RPC (for newly registered auth users)
create or replace function public.register_organisation(
  p_org_name text,
  p_org_type text,
  p_owner_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_allow boolean;
  v_org_id uuid;
  v_clean_name text := trim(coalesce(p_org_name, ''));
  v_clean_type text := coalesce(nullif(trim(coalesce(p_org_type, '')), ''), 'Services');
  v_clean_owner text := trim(coalesce(p_owner_name, ''));
  v_base_slug text;
  v_slug text;
  v_base_prefix text;
  v_prefix text;
  v_suffix int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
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

  if exists (select 1 from public.profiles p where p.id = v_uid) then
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
    lower(v_email),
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
    lower(v_email),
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
    lower(v_email),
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
    lower(v_email),
    'owner',
    v_org_id,
    v_uid,
    v_clean_name,
    jsonb_build_object('organisation_type', v_clean_type, 'receipt_prefix', v_prefix)
  );

  return v_org_id;
end;
$$;

revoke all on function public.register_organisation(text, text, text) from public, anon;
grant execute on function public.register_organisation(text, text, text) to authenticated;

-- 12. Server/SQL-only initial Super Admin provisioning helper (NEVER callable by browser clients)
create or replace function public.provision_super_admin(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_email text;
  v_name text;
begin
  select u.id, lower(u.email), coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), lower(u.email))
  into v_user_id, v_email, v_name
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  limit 1;

  if v_user_id is null then
    raise exception 'No auth.users account found for email: %', p_email;
  end if;

  if exists (select 1 from public.platform_admins where is_primary = true and user_id <> v_user_id) then
    raise exception 'A primary Super Admin is already appointed.';
  end if;

  insert into public.platform_admins (
    user_id,
    email,
    full_name,
    role,
    status,
    is_primary,
    permissions,
    appointed_by,
    appointed_at
  )
  values (
    v_user_id,
    v_email,
    v_name,
    'super_admin',
    'active',
    true,
    '{"view_organisations":true,"manage_organisations":true,"view_users":true,"view_analytics":true,"view_activity_logs":true,"manage_platform_settings":true,"manage_admins":true}'::jsonb,
    v_user_id,
    now()
  )
  on conflict (user_id) do update
  set role = 'super_admin',
      status = 'active',
      is_primary = true,
      permissions = '{"view_organisations":true,"manage_organisations":true,"view_users":true,"view_analytics":true,"view_activity_logs":true,"manage_platform_settings":true,"manage_admins":true}'::jsonb;

  insert into public.platform_activity_logs (
    action,
    actor_id,
    actor_email,
    actor_role,
    target_user_id,
    target_label,
    details
  )
  values (
    'super_admin_bootstrapped',
    v_user_id,
    v_email,
    'super_admin',
    v_user_id,
    v_email,
    jsonb_build_object('method', 'sql_provision')
  );

  return v_user_id;
end;
$$;

revoke all on function public.provision_super_admin(text) from public, anon, authenticated;
