import { assertSupabaseOk, supabase } from './supabase'

async function invokeManageStaff(payload) {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData?.session?.access_token
  if (!token) {
    throw new Error('Your session has expired. Please sign in again.')
  }

  const { data, error } = await supabase.functions.invoke('manage-staff', {
    body: payload,
    headers: { Authorization: `Bearer ${token}` },
  })

  if (error) {
    throw new Error(error.message || 'Staff management request failed.')
  }
  if (data?.error) {
    throw new Error(data.error)
  }
  return data
}

export async function listStaffProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true })
  assertSupabaseOk(error, 'Failed to load staff roster.')
  return data || []
}

export async function listStaffInvitations() {
  const { data, error } = await supabase
    .from('staff_invitations')
    .select('*, inviter:profiles!staff_invitations_invited_by_fkey(id, full_name)')
    .order('created_at', { ascending: false })
  assertSupabaseOk(error, 'Failed to load staff invitations.')
  return data || []
}

export async function listActivityLogs(limit = 120) {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  assertSupabaseOk(error, 'Failed to load activity logs.')
  return data || []
}

export function inviteStaff(payload) {
  return invokeManageStaff({ action: 'invite', ...payload })
}

export function createStaffAccount(payload) {
  return invokeManageStaff({ action: 'create', ...payload })
}

export function updateStaffMember(staffId, payload) {
  return invokeManageStaff({ action: 'edit', staffId, ...payload })
}

export function setStaffStatus(staffId, status) {
  return invokeManageStaff({ action: 'status', staffId, status })
}

export function resetStaffAccess(staffId, newPassword = '') {
  return invokeManageStaff({ action: 'reset-access', staffId, new_password: newPassword })
}

export function resendStaffInvite(staffId) {
  return invokeManageStaff({ action: 'resend-invite', staffId })
}

export function acceptStaffInvite() {
  return invokeManageStaff({ action: 'accept-invite' })
}
