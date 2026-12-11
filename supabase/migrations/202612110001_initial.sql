-- Apply in the existing Supabase project after confirming its current schema.
-- No project configuration existed in the supplied workspace.
create sequence if not exists public.receipt_number_seq;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'owner' check (role = 'owner'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_single_owner_idx on public.profiles(role) where role = 'owner';

create table if not exists public.business_settings (
  id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default 'Baiden Cleans',
  logo_url text,
  phone text,
  email text,
  address text,
  website text,
  footer_message text not null default 'Thank you for choosing Baiden Cleans. We appreciate your trust in our services.',
  currency text not null default 'GHS' check (currency = 'GHS'),
  updated_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text,
  customer_email text,
  customer_address text,
  service_type text not null check (length(trim(service_type)) > 0),
  service_description text not null check (length(trim(service_description)) > 0),
  service_location text,
  service_date date,
  total_amount numeric(12,2) not null check (total_amount > 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total_amount),
  outstanding_balance numeric(12,2) generated always as (total_amount - amount_paid) stored,
  payment_method text not null check (payment_method in ('Cash','Mobile Money','Bank Transfer','Other')),
  payment_date date,
  payment_status text generated always as (
    case when amount_paid = 0 then 'Unpaid' when amount_paid = total_amount then 'Paid' else 'Partially Paid' end
  ) stored,
  additional_notes text,
  public_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists receipts_created_at_idx on public.receipts(created_at desc);
create index if not exists receipts_status_idx on public.receipts(payment_status);
create index if not exists receipts_customer_name_idx on public.receipts using gin(to_tsvector('simple', customer_name));
create index if not exists receipts_phone_idx on public.receipts(customer_phone);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists business_settings_updated_at on public.business_settings;
create trigger business_settings_updated_at before update on public.business_settings for each row execute function public.set_updated_at();
drop trigger if exists receipts_updated_at on public.receipts;
create trigger receipts_updated_at before update on public.receipts for each row execute function public.set_updated_at();

create or replace function public.assign_receipt_number()
returns trigger language plpgsql set search_path = '' as $$
begin new.receipt_number := 'BC-' || extract(year from now())::int::text || '-' || lpad(nextval('public.receipt_number_seq')::text, 4, '0'); return new; end $$;
drop trigger if exists receipts_assign_number on public.receipts;
create trigger receipts_assign_number before insert on public.receipts for each row execute function public.assign_receipt_number();

alter table public.profiles enable row level security;
alter table public.business_settings enable row level security;
alter table public.receipts enable row level security;

-- Owner accounts are provisioned through Supabase Auth + the SQL editor only.
-- A newly created auth user has no access until its owner profile is inserted by admin.
drop policy if exists "owner can read own profile" on public.profiles;
create policy "owner can read own profile" on public.profiles for select to authenticated using (id = auth.uid() and role = 'owner');

drop policy if exists "owner reads own settings" on public.business_settings;
create policy "owner reads own settings" on public.business_settings for select to authenticated using (id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists "owner inserts own settings" on public.business_settings;
create policy "owner inserts own settings" on public.business_settings for insert to authenticated with check (id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists "owner updates own settings" on public.business_settings;
create policy "owner updates own settings" on public.business_settings for update to authenticated using (id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')) with check (id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

drop policy if exists "owner reads own receipts" on public.receipts;
create policy "owner reads own receipts" on public.receipts for select to authenticated using (exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists "owner creates receipts" on public.receipts;
create policy "owner creates receipts" on public.receipts for insert to authenticated with check (exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists "owner updates own receipts" on public.receipts;
create policy "owner updates own receipts" on public.receipts for update to authenticated using (exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')) with check (exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists "owner deletes own receipts" on public.receipts;
create policy "owner deletes own receipts" on public.receipts for delete to authenticated using (exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

create or replace function public.get_public_receipt(p_token text)
returns table (
 receipt_number text, customer_name text, customer_phone text, customer_email text, customer_address text,
 service_type text, service_description text, service_location text, service_date date,
 total_amount numeric, amount_paid numeric, outstanding_balance numeric,
 payment_method text, payment_date date, payment_status text, additional_notes text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
 select r.receipt_number,r.customer_name,r.customer_phone,r.customer_email,r.customer_address,
 r.service_type,r.service_description,r.service_location,r.service_date,r.total_amount,r.amount_paid,
 r.outstanding_balance,r.payment_method,r.payment_date,r.payment_status,r.additional_notes,r.created_at
 from public.receipts r where r.public_token = p_token and r.is_public = true limit 1;
$$;
revoke all on function public.get_public_receipt(text) from public;
grant execute on function public.get_public_receipt(text) to anon, authenticated;
revoke all on sequence public.receipt_number_seq from anon, authenticated;

-- Run once from the Supabase SQL editor, substituting the owner user's Auth UUID.
-- insert into public.profiles(id,email,role) values ('OWNER-AUTH-UUID','owner@example.com','owner');
-- insert into public.business_settings(id,phone,email,address,website)
-- values ('OWNER-AUTH-UUID','+233 25 603 7333','contact@baidencleans.com','Father Odai Kwabina Street, Accra, Ghana','www.baidencleans.com');
