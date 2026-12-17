-- 202612110006_fix_profiles_rls_recursion.sql
-- Fixes infinite recursion in public.profiles RLS policy ("active owners read team profiles"),
-- repairs ambiguous column references in public.ensure_own_profile(), and idempotently ensures
-- all workspace policies and grants are in a clean working state.

-- 1. Ensure required columns and constraints exist on public.profiles
alter table public.profiles
  add column if not exists owner_id uuid references auth.users(id) on delete restrict,
  add column if not exists full_name text,
  add column if not exists phone text,
  add column if not exists status text not null default 'active',
  add column if not exists joined_at timestamptz;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('owner','staff'));

alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles
  add constraint profiles_status_check check (status in ('invited','active','inactive','removed'));

create unique index if not exists profiles_email_lower_idx
  on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_owner_status_idx
  on public.profiles (owner_id, role, status);

-- 2. Backfill owner and staff profiles
update public.profiles
set owner_id = coalesce(owner_id, id),
    joined_at = coalesce(joined_at, created_at),
    status = coalesce(status, 'active'),
    full_name = coalesce(nullif(full_name,''), email)
where role = 'owner';

update public.profiles
set status = coalesce(status, 'active')
where role = 'staff' and status is null;

-- 3. SECURITY DEFINER helper so profiles RLS policies never query public.profiles directly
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

revoke all on function public.is_active_owner() from public, anon;
grant execute on function public.is_active_owner() to authenticated;

-- 4. Replace profiles RLS policies with non-recursive policies
alter table public.profiles enable row level security;

drop policy if exists "owner can read own profile" on public.profiles;
drop policy if exists "owner reads team profiles" on public.profiles;
drop policy if exists "users read own profile" on public.profiles;
drop policy if exists "active owners read team profiles" on public.profiles;

create policy "users read own profile" on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy "active owners read team profiles" on public.profiles
  for select to authenticated
  using (public.is_active_owner() and owner_id = auth.uid());

-- 5. Ensure receipts creator columns and helper functions exist
alter table public.receipts
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_by_name text;

update public.receipts r
set created_by = p.id,
    created_by_name = coalesce(nullif(p.full_name,''), p.email, 'Business owner')
from public.profiles p
where p.role = 'owner'
  and r.created_by is null;

create index if not exists receipts_created_by_idx on public.receipts(created_by);

create or replace function public.can_access_receipt(p_created_by uuid)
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
      and (
        (actor.role = 'owner' and (
          p_created_by is null
          or p_created_by = actor.id
          or exists (
            select 1 from public.profiles creator
            where creator.id = p_created_by
              and creator.owner_id = actor.id
              and creator.role = 'staff'
          )
        ))
        or
        (actor.role = 'staff' and exists (
          select 1 from public.profiles creator
          where creator.id = p_created_by
            and creator.owner_id = actor.owner_id
            and creator.role in ('owner','staff')
            and creator.status in ('active','inactive','removed')
        ))
      )
  );
$$;

revoke all on function public.can_access_receipt(uuid) from public, anon;
grant execute on function public.can_access_receipt(uuid) to authenticated;

create or replace function public.set_receipt_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select coalesce(nullif(p.full_name,''), p.email, 'Business owner')
    into v_name
  from public.profiles p
  where p.id = auth.uid()
    and p.status = 'active'
    and p.role in ('owner','staff');

  if auth.uid() is null or v_name is null then
    raise exception 'An active owner or staff profile is required to create receipts';
  end if;

  new.created_by := auth.uid();
  new.created_by_name := v_name;
  return new;
end;
$$;

drop trigger if exists receipts_set_creator on public.receipts;
create trigger receipts_set_creator
before insert on public.receipts
for each row execute function public.set_receipt_creator();

-- 6. Ensure business_settings and receipts RLS policies
alter table public.business_settings enable row level security;
alter table public.receipts enable row level security;

drop policy if exists "owner reads own settings" on public.business_settings;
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
        and (
          (actor.role = 'owner' and actor.id = business_settings.id)
          or (actor.role = 'staff' and actor.owner_id = business_settings.id)
        )
    )
  );

create policy "owner inserts own settings" on public.business_settings
  for insert to authenticated
  with check (
    id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.status = 'active')
  );

create policy "owner updates own settings" on public.business_settings
  for update to authenticated
  using (id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.status = 'active'))
  with check (id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.status = 'active'));

drop policy if exists "owner reads own receipts" on public.receipts;
drop policy if exists "owner creates receipts" on public.receipts;
drop policy if exists "owner updates own receipts" on public.receipts;
drop policy if exists "owner deletes own receipts" on public.receipts;
drop policy if exists "active workspace reads receipts" on public.receipts;
drop policy if exists "active workspace creates receipts" on public.receipts;
drop policy if exists "active workspace shares receipts" on public.receipts;
drop policy if exists "owner deletes workspace receipts" on public.receipts;

create policy "active workspace reads receipts" on public.receipts
  for select to authenticated using (public.can_access_receipt(created_by));

create policy "active workspace creates receipts" on public.receipts
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active' and p.role in ('owner','staff'))
  );

create policy "active workspace shares receipts" on public.receipts
  for update to authenticated
  using (public.can_access_receipt(created_by))
  with check (public.can_access_receipt(created_by));

create policy "owner deletes workspace receipts" on public.receipts
  for delete to authenticated
  using (
    public.can_access_receipt(created_by)
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.status = 'active')
  );

-- 7. Ensure table and sequence grants for authenticated role
grant select on table public.profiles to authenticated;
grant select, insert, update on table public.business_settings to authenticated;
grant select, insert, update, delete on table public.receipts to authenticated;
grant update (is_public, public_token) on table public.receipts to authenticated;

revoke all on sequence public.receipt_number_seq from public, anon;
grant usage on sequence public.receipt_number_seq to authenticated;

-- 8. Fix ambiguous column references in ensure_own_profile(text)
create or replace function public.ensure_own_profile(p_email text)
returns table (
  id uuid,
  owner_id uuid,
  email text,
  role text,
  full_name text,
  phone text,
  status text,
  created_at timestamptz,
  joined_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    return query
    select p.id, p.owner_id, p.email, p.role, p.full_name, p.phone, p.status, p.created_at, p.joined_at
    from public.profiles p
    where p.id = auth.uid();
    return;
  end if;

  insert into public.profiles as p (id, owner_id, email, role, full_name, phone, status, joined_at)
  values (auth.uid(), auth.uid(), p_email, 'staff', nullif(p_email, ''), null, 'invited', now())
  returning p.*
  into v_row;

  return query
  select v_row.id, v_row.owner_id, v_row.email, v_row.role, v_row.full_name, v_row.phone, v_row.status, v_row.created_at, v_row.joined_at;
end;
$$;

revoke all on function public.ensure_own_profile(text) from public, anon;
grant execute on function public.ensure_own_profile(text) to authenticated;
