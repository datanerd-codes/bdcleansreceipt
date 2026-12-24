import { assertSupabaseOk, supabase } from './supabase'

export const DEFAULT_COMPANY_SETTINGS = {
  company_name: 'BrillaAgency',
  logo_url: '/brand/brilla-logo.jpg',
  email: 'brillaagency@gmail.com',
  phone: '+233 00 000 0000',
  address: 'Accra, Ghana',
  website: 'www.brillaagency.com',
  registration_number: '',
  currency: 'GHS',
  brand_color: '#0A2E57',
  accent_color: '#AF6F1F',
  receipt_footer:
    'Thank you for choosing BrillaAgency — Your Comfort, Our Priority. Official receipt for real estate financial transaction.',
  signature_url: '',
  signatory_name: '',
  signatory_title: 'Managing Director',
  watermark_opacity: 0.08,
}

export async function getCompanySettings() {
  const { data, error } = await supabase
    .from('company_settings')
    .select('*')
    .limit(1)
    .maybeSingle()
  assertSupabaseOk(error, 'Failed to load company settings.')
  return data ? { ...DEFAULT_COMPANY_SETTINGS, ...data } : DEFAULT_COMPANY_SETTINGS
}

export async function updateCompanySettings(id, payload) {
  const clean = {
    company_name: payload.company_name?.trim() || 'BrillaAgency',
    logo_url: payload.logo_url || null,
    email: payload.email?.trim() || null,
    phone: payload.phone?.trim() || null,
    address: payload.address?.trim() || null,
    website: payload.website?.trim() || null,
    registration_number: payload.registration_number?.trim() || null,
    currency: payload.currency || 'GHS',
    brand_color: payload.brand_color || '#0A2E57',
    accent_color: payload.accent_color || '#AF6F1F',
    receipt_footer: payload.receipt_footer?.trim() || DEFAULT_COMPANY_SETTINGS.receipt_footer,
    signature_url: payload.signature_url || null,
    signatory_name: payload.signatory_name?.trim() || null,
    signatory_title: payload.signatory_title?.trim() || 'Managing Director',
    watermark_opacity: Number(payload.watermark_opacity ?? 0.08),
  }

  let res
  if (id) {
    res = await supabase
      .from('company_settings')
      .update(clean)
      .eq('id', id)
      .select()
      .single()
  } else {
    res = await supabase
      .from('company_settings')
      .insert({ ...clean, is_primary: true })
      .select()
      .single()
  }

  assertSupabaseOk(res.error, 'Could not save company settings.')

  await supabase.rpc('log_audit_event', {
    p_action: 'company_settings_updated',
    p_entity_type: 'company_settings',
    p_entity_id: res.data.id,
    p_description: 'Updated BrillaAgency company & receipt branding settings',
    p_metadata: { company_name: clean.company_name, currency: clean.currency },
  })

  return { ...DEFAULT_COMPANY_SETTINGS, ...res.data }
}

export async function uploadBrandingAsset(kind, file) {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const path = `branding/${kind}-${Date.now()}.${ext}`
  const { error: uploadError } = await supabase.storage
    .from('company-assets')
    .upload(path, file, { upsert: true, contentType: file.type })
  assertSupabaseOk(uploadError, `Failed to upload ${kind} asset.`)

  const { data } = supabase.storage.from('company-assets').getPublicUrl(path)
  return data.publicUrl
}
