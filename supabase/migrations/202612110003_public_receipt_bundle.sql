-- Return the explicitly public receipt and the business fields printed on it
-- in one token-gated response. This avoids exposing the settings table itself
-- to anonymous users and keeps the public template consistent with owner PDFs.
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
        'business_name', s.business_name,
        'logo_url', s.logo_url,
        'phone', s.phone,
        'email', s.email,
        'address', s.address,
        'website', s.website,
        'footer_message', s.footer_message,
        'currency', s.currency
      )
      from public.business_settings s
      join public.profiles p on p.id = s.id and p.role = 'owner'
      limit 1
    ), '{}'::jsonb)
  )
  from public.receipts r
  where r.public_token = p_token and r.is_public = true
  limit 1;
$$;

revoke all on function public.get_public_receipt_bundle(text) from public;
grant execute on function public.get_public_receipt_bundle(text) to anon, authenticated;
