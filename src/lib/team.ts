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

/**
 * Ensure a profile exists for the currently authenticated user.
 * Only creates a profile when none exists; never overwrites an existing profile.
 * The new profile is created as a staff member with 'invited' status so the
 * owner must explicitly activate it. This never grants administrative privileges.
 */
export async function ensureProfile(): Promise<StaffProfile | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  // First check whether a profile already exists
  const { data: existing } = await supabase
    .from('profiles')
    .select('id,owner_id,email,role,full_name,phone,status,created_at,joined_at')
    .eq('id', user.id)
    .maybeSingle()

  if (existing) return existing as StaffProfile

  // No profile exists — attempt to create one via a server-secured RPC
  const { data, error } = await supabase.rpc('ensure_own_profile', {
    p_email: user.email || null,
  })

  if (error) {
    console.error('[Auth] ensureProfile RPC failed:', error)
    return null
  }

  if (!data) return null

  return {
    id: data.id,
    owner_id: data.owner_id,
    email: data.email,
    role: data.role,
    full_name: data.full_name,
    phone: data.phone,
    status: data.status,
    created_at: data.created_at,
    joined_at: data.joined_at,
  } as StaffProfile
}
