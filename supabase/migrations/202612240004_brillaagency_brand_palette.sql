-- 202612240004_brillaagency_brand_palette.sql
-- Align company_settings defaults and primary record with the official BrillaAgency logo
-- (#0A2E57 Deep Navy and #AF6F1F Warm Ochre Gold, plus default /brand/brilla-logo.jpg).

alter table public.company_settings
  alter column brand_color set default '#0A2E57',
  alter column accent_color set default '#AF6F1F',
  alter column receipt_footer set default 'Thank you for choosing BrillaAgency — Your Comfort, Our Priority. Official receipt for real estate financial transaction.';

update public.company_settings
set brand_color = '#0A2E57',
    accent_color = '#AF6F1F',
    logo_url = coalesce(logo_url, '/brand/brilla-logo.jpg'),
    receipt_footer = 'Thank you for choosing BrillaAgency — Your Comfort, Our Priority. Official receipt for real estate financial transaction.'
where is_primary = true;
