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

async function invokeAdminRpc<T>(body: Record<string, unknown>): Promise<T | null> {
  const action = String(body.action || '')
  let rpcCall: { data: any; error: any } | null = null

  switch (action) {
    case 'overview':
      rpcCall = await supabase.rpc('admin_overview')
      break
    case 'list-organisations':
      rpcCall = await supabase.rpc('admin_list_organisations')
      break
    case 'get-organisation':
      rpcCall = await supabase.rpc('admin_get_organisation', {
        p_organisation_id: body.organisationId,
      })
      break
    case 'set-organisation-status':
      rpcCall = await supabase.rpc('admin_set_organisation_status', {
        p_organisation_id: body.organisationId,
        p_status: body.status,
        p_reason: body.reason || null,
      })
      break
    case 'list-admins':
      rpcCall = await supabase.rpc('admin_list_admins')
      break
    case 'appoint-admin':
      rpcCall = await supabase.rpc('admin_appoint_admin', {
        p_email: body.email,
        p_role: body.role || 'platform_admin',
        p_permissions: body.permissions || {},
      })
      break
    case 'update-admin':
      rpcCall = await supabase.rpc('admin_update_admin', {
        p_user_id: body.userId,
        p_status: body.status || null,
        p_role: body.role || null,
        p_permissions: body.permissions || null,
      })
      break
    case 'list-users':
      rpcCall = await supabase.rpc('admin_list_users')
      break
    case 'list-logs':
      rpcCall = await supabase.rpc('admin_list_logs')
      break
    case 'get-settings':
      rpcCall = await supabase.rpc('admin_get_settings')
      break
    case 'update-settings':
      rpcCall = await supabase.rpc('admin_update_settings', {
        p_platform_name: body.platform_name,
        p_support_email: body.support_email,
        p_support_phone: body.support_phone || null,
        p_allow_new_registrations: Boolean(body.allow_new_registrations),
        p_maintenance_mode: Boolean(body.maintenance_mode),
        p_default_receipt_footer: body.default_receipt_footer,
      })
      break
    default:
      return null
  }

  if (rpcCall.error) {
    throw new Error(rpcCall.error.message || 'Platform administration request failed.')
  }
  return rpcCall.data as T
}

async function extractEdgeError(error: any): Promise<{ status: number; message: string }> {
  const ctx = error?.context
  const status = typeof ctx?.status === 'number' ? ctx.status : 0
  let message = error?.message || 'Platform administration request failed.'
  if (ctx && typeof ctx.clone === 'function') {
    try {
      const payload = await ctx.clone().json()
      if (payload?.error) message = String(payload.error)
      else if (payload?.msg) message = String(payload.msg)
      else if (payload?.message) message = String(payload.message)
    } catch {
      try {
        const text = await ctx.clone().text()
        if (text) message = text
      } catch {
        // ignore body parse failure
      }
    }
  }
  return { status, message }
}

export async function callPlatformAdmin<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('platform-admin', { body })
  if (!error) {
    if (data?.error) throw new Error(data.error)
    return data as T
  }

  const parsed = await extractEdgeError(error)

  // Fall back to secure database RPCs when the Edge Function is not deployed (404/network)
  // or rejected at the gateway before reaching Deno (401/5xx).
  if (String(body.action || '') !== 'bootstrap') {
    try {
      const rpcResult = await invokeAdminRpc<T>(body)
      if (rpcResult !== null) return rpcResult
    } catch (rpcErr) {
      throw rpcErr instanceof Error ? rpcErr : new Error(parsed.message)
    }
  }

  throw new Error(parsed.status ? `${parsed.message} (HTTP ${parsed.status})` : parsed.message)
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
