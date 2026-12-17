import { supabase } from './supabase'

export type StaffProfile = {
  id: string
  owner_id: string
  organisation_id: string | null
  email: string
  role: 'owner' | 'staff'
  full_name: string | null
  phone: string | null
  status: 'invited' | 'active' | 'inactive' | 'removed'
  created_at: string
  joined_at: string | null
}

export type OrganisationRecord = {
  id: string
  name: string
  slug: string | null
  organisation_type: string
  owner_id: string | null
  owner_name: string
  registration_email: string
  logo_url: string | null
  status: 'active' | 'suspended'
  suspended_reason: string | null
  suspended_at: string | null
  receipt_prefix: string
  created_at: string
}

export async function manageStaff(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-staff', { body })
  if (error) throw new Error('Staff request failed. Check your connection and try again.')
  if (data?.error) throw new Error(data.error)
  return data
}
