-- 202612240002_brillaagency_schema.sql
-- BrillaAgency Real Estate Financial & Transaction Management System
-- Core single-company schema, constraints, indexes, atomic sequences, triggers, and storage buckets.

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Staff Profiles (OWNER, ADMIN, STAFF)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null,
  phone text,
  avatar_url text,
  role text not null check (role in ('OWNER', 'ADMIN', 'STAFF')),
  status text not null default 'active' check (status in ('invited', 'active', 'inactive')),
  permissions jsonb not null default '{"can_record_payments":true,"can_view_reports":false,"can_manage_properties":false}'::jsonb,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_lower_uidx on public.profiles (lower(email));
create index profiles_role_status_idx on public.profiles (role, status);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Clients
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  phone text not null check (length(trim(phone)) > 0),
  email text,
  address text,
  identification_type text check (
    identification_type is null
    or identification_type in ('Ghana Card', 'Passport', 'Driver License', 'Voter ID', 'Other')
  ),
  identification_number text,
  notes text,
  is_archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent accidental duplicate client records by normalized phone or email (among active clients)
create unique index clients_active_phone_uidx
  on public.clients (regexp_replace(lower(trim(phone)), '[^0-9+]', '', 'g'))
  where not is_archived;
create unique index clients_active_email_uidx
  on public.clients (lower(trim(email)))
  where email is not null and length(trim(email)) > 0 and not is_archived;
create index clients_name_idx on public.clients (full_name);
create index clients_created_at_idx on public.clients (created_at desc);

create trigger clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

-- 3. Properties
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  property_reference text not null unique,
  title text not null check (length(trim(title)) > 0),
  property_type text not null check (
    property_type in ('Residential', 'Commercial', 'Land', 'Apartment', 'Office space', 'Shop', 'Warehouse', 'Other')
  ),
  location text not null check (length(trim(location)) > 0),
  description text,
  price numeric(14,2) not null default 0 check (price >= 0),
  status text not null default 'Available' check (
    status in ('Available', 'Reserved', 'Occupied', 'Sold', 'Rented', 'Under maintenance')
  ),
  owner_contact_name text,
  owner_contact_phone text,
  owner_contact_email text,
  images jsonb not null default '[]'::jsonb,
  notes text,
  assigned_staff_id uuid references public.profiles(id) on delete set null,
  is_archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index properties_status_idx on public.properties (status) where not is_archived;
create index properties_location_idx on public.properties (location);
create index properties_assigned_staff_idx on public.properties (assigned_staff_id);
create index properties_created_at_idx on public.properties (created_at desc);

create trigger properties_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();

-- 4. Transactions
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_reference text not null unique,
  client_id uuid not null references public.clients(id) on delete restrict,
  property_id uuid references public.properties(id) on delete restrict,
  transaction_type text not null check (
    transaction_type in ('Property Sale', 'Property Rental', 'Property Lease', 'Land Sale', 'Property Deposit', 'Other')
  ),
  total_amount numeric(14,2) not null check (total_amount > 0),
  initial_deposit numeric(14,2) not null default 0 check (initial_deposit >= 0 and initial_deposit <= total_amount),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  outstanding_balance numeric(14,2) generated always as (greatest(total_amount - amount_paid, 0)) stored,
  payment_status text not null default 'Unpaid' check (
    payment_status in ('Unpaid', 'Partially Paid', 'Fully Paid', 'Overdue')
  ),
  transaction_status text not null default 'Pending' check (
    transaction_status in ('Pending', 'Active', 'Completed', 'Cancelled')
  ),
  assigned_to uuid references public.profiles(id) on delete set null,
  transaction_date date not null default current_date,
  due_date date,
  notes text,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id) on delete set null,
  deletion_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_client_idx on public.transactions (client_id);
create index transactions_property_idx on public.transactions (property_id);
create index transactions_assigned_idx on public.transactions (assigned_to);
create index transactions_date_idx on public.transactions (transaction_date desc, created_at desc);
create index transactions_status_idx on public.transactions (payment_status, transaction_status) where not is_deleted;

create trigger transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- 5. Payments (immutable financial ledger; reversals preserve original row)
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_reference text not null unique,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null check (
    payment_method in ('Cash', 'Mobile Money', 'Bank Transfer', 'Cheque', 'Other')
  ),
  payment_date date not null default current_date,
  description text not null check (length(trim(description)) > 0),
  recorded_by uuid references public.profiles(id) on delete set null,
  status text not null default 'completed' check (status in ('completed', 'reversed', 'adjustment')),
  reversed_payment_id uuid references public.payments(id) on delete restrict,
  reversal_reason text,
  reversed_by uuid references public.profiles(id) on delete set null,
  reversed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index payments_transaction_idx on public.payments (transaction_id, created_at desc);
create index payments_date_idx on public.payments (payment_date desc, created_at desc);
create index payments_method_idx on public.payments (payment_method, status);
create index payments_recorded_by_idx on public.payments (recorded_by);

-- 6. Receipts (strictly 1-to-1 with a legitimate payment)
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  outstanding_balance_after numeric(14,2) not null default 0 check (outstanding_balance_after >= 0),
  payment_method text not null check (
    payment_method in ('Cash', 'Mobile Money', 'Bank Transfer', 'Cheque', 'Other')
  ),
  payment_description text not null,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_by_name text not null,
  issued_at timestamptz not null default now(),
  receipt_status text not null default 'issued' check (receipt_status in ('issued', 'voided')),
  void_reason text,
  public_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create index receipts_transaction_idx on public.receipts (transaction_id);
create index receipts_client_idx on public.receipts (client_id);
create index receipts_issued_at_idx on public.receipts (issued_at desc);
create index receipts_issued_by_idx on public.receipts (issued_by);

-- 7. Company Settings (single-company singleton for BrillaAgency)
create table public.company_settings (
  id uuid primary key default gen_random_uuid(),
  is_primary boolean not null default true check (is_primary = true),
  company_name text not null default 'BrillaAgency' check (length(trim(company_name)) > 0),
  logo_url text,
  email text default 'info@brillaagency.com',
  phone text default '+233 00 000 0000',
  address text default 'Accra, Ghana',
  website text default 'www.brillaagency.com',
  registration_number text,
  currency text not null default 'GHS' check (currency in ('GHS', 'USD', 'EUR', 'GBP')),
  brand_color text not null default '#0F172A',
  accent_color text not null default '#B4833E',
  receipt_footer text not null default 'Thank you for choosing BrillaAgency. Official receipt for real estate financial transaction.',
  signature_url text,
  signatory_name text,
  signatory_title text default 'Managing Director',
  watermark_opacity numeric(3,2) not null default 0.08 check (watermark_opacity >= 0.02 and watermark_opacity <= 0.30),
  updated_at timestamptz not null default now()
);

create unique index company_settings_singleton_uidx on public.company_settings (is_primary);

create trigger company_settings_updated_at
  before update on public.company_settings
  for each row execute function public.set_updated_at();

insert into public.company_settings (company_name, currency)
values ('BrillaAgency', 'GHS')
on conflict (is_primary) do nothing;

-- 8. Activity Logs (immutable audit trail)
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  user_name text,
  user_role text,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_logs_created_idx on public.activity_logs (created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);
create index activity_logs_user_idx on public.activity_logs (user_id, created_at desc);

-- 9. Staff Invitations
create table public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text,
  phone text,
  role text not null check (role in ('ADMIN', 'STAFF')),
  invited_by uuid references public.profiles(id) on delete set null,
  invitation_status text not null default 'pending' check (
    invitation_status in ('pending', 'accepted', 'expired', 'revoked')
  ),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

create index staff_invitations_email_idx on public.staff_invitations (lower(email), invitation_status);

-- 10. Atomic document numbering sequences (concurrency-safe)
create table public.document_sequences (
  doc_type text not null,
  doc_year int not null,
  last_seq bigint not null default 0,
  primary key (doc_type, doc_year)
);

-- Storage buckets for company branding, staff avatars, and property media
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('company-assets', 'company-assets', true, 5242880, array['image/png','image/jpeg','image/webp','image/svg+xml']),
  ('property-images', 'property-images', true, 8388608, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
