-- Add staff membership to the existing single-owner receipt application.
-- Existing owner profiles and receipts are retained and backfilled in place.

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

update public.profiles
set owner_id = id,
    joined_at = coalesce(joined_at, created_at),
    full_name = coalesce(nullif(full_name,''), email)
where role = 'owner';

create unique index if not exists profiles_email_lower_idx
  on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_owner_status_idx
  on public.profiles (owner_id, role, status);

alter table public.receipts
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_by_name text;

update public.receipts r
set created_by = p.id,
    created_by_name = coalesce(nullif(p.full_name,''), p.email, 'Business owner')
from public.profiles p
where p.role = 'owner' and r.created_by is null;

create index if not exists receipts_created_by_idx on public.receipts(created_by);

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

  -- Never accept creator identity or name supplied by the browser.
  new.created_by := auth.uid();
  new.created_by_name := v_name;
  return new;
end;
$$;

drop trigger if exists receipts_set_creator on public.receipts;
create trigger receipts_set_creator
before insert on public.receipts
for each row execute function public.set_receipt_creator();

-- SECURITY DEFINER helper avoids exposing other staff profiles to staff while
-- still allowing database policies to check whether a receipt belongs to the
-- caller's owner workspace.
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

alter table public.profiles enable row level security;
alter table public.business_settings enable row level security;
alter table public.receipts enable row level security;

drop policy if exists "owner can read own profile" on public.profiles;
drop policy if exists "owner reads team profiles" on public.profiles;
create or replace function public.is_active_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.status = 'active');
$$;
revoke all on function public.is_active_owner() from public, anon;
grant execute on function public.is_active_owner() to authenticated;
create policy "owner reads team profiles" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or (public.is_active_owner() and profiles.owner_id = auth.uid())
  );

drop policy if exists "owner reads own settings" on public.business_settings;
drop policy if exists "owner inserts own settings" on public.business_settings;
drop policy if exists "owner updates own settings" on public.business_settings;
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

-- Profile writes and staff administration are server-only. Staff can only
-- update receipt sharing columns; all receipt content stays immutable here.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
revoke update on table public.receipts from authenticated;
grant update (is_public, public_token) on table public.receipts to authenticated;

