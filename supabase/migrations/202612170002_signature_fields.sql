-- 202612170002_signature_fields.sql
-- Additive support for authorised signature image and signatory details per organisation.
-- Safe and idempotent; preserves all existing business_settings rows.

alter table public.business_settings
  add column if not exists signature_url text,
  add column if not exists signatory_name text,
  add column if not exists signatory_title text;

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
        'currency', s.currency,
        'signature_url', s.signature_url,
        'signatory_name', s.signatory_name,
        'signatory_title', s.signatory_title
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
