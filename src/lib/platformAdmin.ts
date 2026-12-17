import { supabase } from './supabase'

export type PlatformAdminRole = 'super_admin' | 'platform_admin'
export type PlatformAdminStatus = 'active' | 'suspended' | 'revoked'

export type AdminPermissions = {
  view_organisations: boolean
  manage_organisations: boolean
  view_users: boolean
  view_analytics: boolean
  view_activity_logs: boolean
  manage_platform_settings: boolean
  manage_admins?: boolean
}

export type PlatformAdminRecord = {
  user_id: string
  email: string
  full_name: string | null
  role: PlatformAdminRole
  status: PlatformAdminStatus
  is_primary: boolean
  permissions: AdminPermissions
  appointed_by: string | null
  appointed_by_email?: string | null
  appointed_at: string
  recent_actions?: Array<{
    id: string
    action: string
    target_label: string | null
    created_at: string
  }>
}

export type PlatformOrganisation = {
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
  receipt_count: number
  member_count: number
  total_volume: number
}

export type PlatformOverview = {
  stats: {
    totalOrganisations: number
    activeOrganisations: number
    suspendedOrganisations: number
    newOrganisationsRecent: number
    totalUsers: number
    totalReceipts: number
    totalVolume: number
    totalCollected: number
  }
  recentOrganisations: PlatformOrganisation[]
  monthlySeries: Array<{
    key: string
    label: string
    organisations: number
    receipts: number
    volume: number
  }>
  topOrganisations: Array<{
    id: string
    name: string
    organisation_type: string
    status: 'active' | 'suspended'
    receipt_count: number
    total_volume: number
  }>
}

export type PlatformUserRow = {
  id: string
  email: string
  full_name: string | null
  organisation_id: string | null
  organisation_name: string | null
  organisation_status: 'active' | 'suspended' | null
  org_role: 'owner' | 'staff' | null
  org_status: string | null
  admin_role: PlatformAdminRole | null
  admin_status: PlatformAdminStatus | null
  is_primary_admin: boolean
  created_at: string
  last_sign_in_at: string | null
}

export type PlatformActivityLog = {
  id: string
  action: string
  actor_id: string | null
  actor_email: string | null
  actor_role: string | null
  target_organisation_id: string | null
  target_user_id: string | null
  target_label: string | null
  details: Record<string, unknown>
  created_at: string
}

export type PlatformSettingsRecord = {
  id: number
  platform_name: string
  support_email: string
  support_phone: string | null
  default_currency: string
  allow_new_registrations: boolean
  maintenance_mode: boolean
  default_receipt_footer: string
  updated_at: string
}

export async function callPlatformAdmin<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('platform-admin', { body })
  if (error) {
    throw new Error(error.message || 'Platform administration request failed.')
  }
  if (data?.error) {
    throw new Error(data.error)
  }
  return data as T
}

export async function resolvePlatformAdminAccess(userId: string): Promise<PlatformAdminRecord | null> {
  const { data, error } = await supabase
    .from('platform_admins')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (!error && data) {
    return data as PlatformAdminRecord
  }

  try {
    const res = await callPlatformAdmin<{ admin: PlatformAdminRecord | null }>({ action: 'bootstrap' })
    return res.admin || null
  } catch {
    return null
  }
}
