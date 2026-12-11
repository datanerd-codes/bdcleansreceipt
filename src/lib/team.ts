import { supabase } from './supabase'

export type StaffProfile = {
  id: string
  owner_id: string
  email: string
  role: 'owner' | 'staff'
  full_name: string | null
  phone: string | null
  status: 'invited' | 'active' | 'inactive' | 'removed'
  created_at: string
  joined_at: string | null
}

export async function manageStaff(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-staff', { body })
  if (error) throw new Error('Staff request failed. Check your connection and try again.')
  if (data?.error) throw new Error(data.error)
  return data
}
