import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

type AdminRecord = {
  user_id: string
  email: string
  full_name: string | null
  role: 'super_admin' | 'platform_admin'
  status: 'active' | 'suspended' | 'revoked'
  is_primary: boolean
  permissions: Record<string, boolean>
  appointed_by: string | null
  appointed_at: string
}

const DEFAULT_PLATFORM_ADMIN_PERMISSIONS: Record<string, boolean> = {
  view_organisations: true,
  manage_organisations: true,
  view_users: true,
  view_analytics: true,
  view_activity_logs: true,
  manage_platform_settings: false,
}

const FULL_SUPER_ADMIN_PERMISSIONS: Record<string, boolean> = {
  view_organisations: true,
  manage_organisations: true,
  view_users: true,
  view_analytics: true,
  view_activity_logs: true,
  manage_platform_settings: true,
  manage_admins: true,
}

function hasPerm(actor: AdminRecord, perm: string) {
  if (actor.role === 'super_admin') return true
  return Boolean(actor.permissions?.[perm])
}

async function listAllAuthUsers(admin: ReturnType<typeof createClient>) {
  const users: Array<{
    id: string
    email?: string
    created_at: string
    last_sign_in_at?: string | null
    email_confirmed_at?: string | null
    user_metadata?: Record<string, unknown>
  }> = []
  let page = 1
  const perPage = 200
  while (page <= 25) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    const batch = data?.users || []
    users.push(...batch)
    if (batch.length < perPage) break
    page += 1
  }
  return users
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const auth = req.headers.get('Authorization') || ''
  const jwt = auth.replace(/^Bearer\s+/i, '')

  const caller = createClient(url, anon, {
    auth: { persistSession: false },
    global: { headers: { Authorization: auth } },
  })
  const {
    data: { user },
    error: userError,
  } = await caller.auth.getUser(jwt)
  if (userError || !user) return json({ error: 'Authentication required.' }, 401)
  if (!service) return json({ error: 'Server administration credentials are not configured.' }, 500)

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const body = await req.json()
    const action = typeof body.action === 'string' ? body.action : ''

    if (action === 'bootstrap') {
      const { data: existingAdmin } = await admin
        .from('platform_admins')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()

      if (existingAdmin) {
        return json({ admin: existingAdmin })
      }

      const configuredEmail = Deno.env.get('INITIAL_SUPER_ADMIN_EMAIL')?.trim().toLowerCase()
      const callerEmail = user.email?.trim().toLowerCase()

      if (configuredEmail && callerEmail && configuredEmail === callerEmail && user.email_confirmed_at) {
        const { data: existingPrimary } = await admin
          .from('platform_admins')
          .select('user_id')
          .eq('is_primary', true)
          .maybeSingle()

        if (!existingPrimary) {
          const fullName =
            typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
              ? user.user_metadata.full_name.trim()
              : callerEmail

          const { data: inserted, error: insertError } = await admin
            .from('platform_admins')
            .insert({
              user_id: user.id,
              email: callerEmail,
              full_name: fullName,
              role: 'super_admin',
              status: 'active',
              is_primary: true,
              permissions: FULL_SUPER_ADMIN_PERMISSIONS,
              appointed_by: user.id,
            })
            .select()
            .single()

          if (insertError) throw insertError

          await admin.from('platform_activity_logs').insert({
            action: 'super_admin_bootstrapped',
            actor_id: user.id,
            actor_email: callerEmail,
            actor_role: 'super_admin',
            target_user_id: user.id,
            target_label: callerEmail,
            details: { method: 'configured_secret' },
          })

          return json({ admin: inserted })
        }
      }

      return json({ admin: null })
    }

    const { data: actorData } = await admin
      .from('platform_admins')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()

    const actor = actorData as AdminRecord | null
    if (!actor || actor.status !== 'active') {
      return json({ error: 'Platform administrator access required.' }, 403)
    }

    if (action === 'overview') {
      const [{ data: orgs, error: orgErr }, { data: receipts, error: recErr }, { data: profiles, error: profErr }, authUsers] =
        await Promise.all([
          admin.from('organisations').select('*').order('created_at', { ascending: false }),
          admin.from('receipts').select('id,organisation_id,total_amount,amount_paid,payment_status,created_at'),
          admin.from('profiles').select('id,organisation_id,role,status'),
          listAllAuthUsers(admin),
        ])

      if (orgErr) throw orgErr
      if (recErr) throw recErr
      if (profErr) throw profErr

      const now = Date.now()
      const thirtyDaysAgo = now - 30 * 864e5
      const orgList = orgs || []
      const recList = receipts || []
      const profList = profiles || []

      const receiptCountsByOrg = new Map<string, number>()
      const volumeByOrg = new Map<string, number>()
      for (const r of recList) {
        if (!r.organisation_id) continue
        receiptCountsByOrg.set(r.organisation_id, (receiptCountsByOrg.get(r.organisation_id) || 0) + 1)
        volumeByOrg.set(r.organisation_id, (volumeByOrg.get(r.organisation_id) || 0) + Number(r.total_amount || 0))
      }

      const staffCountsByOrg = new Map<string, number>()
      for (const p of profList) {
        if (!p.organisation_id) continue
        staffCountsByOrg.set(p.organisation_id, (staffCountsByOrg.get(p.organisation_id) || 0) + 1)
      }

      // Build last 6 months series
      const months: { key: string; label: string; organisations: number; receipts: number; volume: number }[] = []
      const cursor = new Date()
      cursor.setDate(1)
      cursor.setHours(0, 0, 0, 0)
      cursor.setMonth(cursor.getMonth() - 5)
      for (let i = 0; i < 6; i += 1) {
        const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
        const label = cursor.toLocaleDateString('en-GB', { month: 'short' })
        months.push({ key, label, organisations: 0, receipts: 0, volume: 0 })
        cursor.setMonth(cursor.getMonth() + 1)
      }
      const monthMap = new Map(months.map((m) => [m.key, m]))
      for (const o of orgList) {
        const key = String(o.created_at).slice(0, 7)
        const bucket = monthMap.get(key)
        if (bucket) bucket.organisations += 1
      }
      for (const r of recList) {
        const key = String(r.created_at).slice(0, 7)
        const bucket = monthMap.get(key)
        if (bucket) {
          bucket.receipts += 1
          bucket.volume += Number(r.total_amount || 0)
        }
      }

      const totalVolume = recList.reduce((acc, r) => acc + Number(r.total_amount || 0), 0)
      const totalCollected = recList.reduce((acc, r) => acc + Number(r.amount_paid || 0), 0)

      return json({
        stats: {
          totalOrganisations: orgList.length,
          activeOrganisations: orgList.filter((o) => o.status === 'active').length,
          suspendedOrganisations: orgList.filter((o) => o.status === 'suspended').length,
          newOrganisationsRecent: orgList.filter((o) => new Date(o.created_at).getTime() >= thirtyDaysAgo).length,
          totalUsers: authUsers.length,
          totalReceipts: recList.length,
          totalVolume,
          totalCollected,
        },
        recentOrganisations: orgList.slice(0, 6).map((o) => ({
          ...o,
          receipt_count: receiptCountsByOrg.get(o.id) || 0,
          member_count: staffCountsByOrg.get(o.id) || 0,
          total_volume: volumeByOrg.get(o.id) || 0,
        })),
        monthlySeries: months,
        topOrganisations: orgList
          .map((o) => ({
            id: o.id,
            name: o.name,
            organisation_type: o.organisation_type,
            status: o.status,
            receipt_count: receiptCountsByOrg.get(o.id) || 0,
            total_volume: volumeByOrg.get(o.id) || 0,
          }))
          .sort((a, b) => b.receipt_count - a.receipt_count)
          .slice(0, 6),
      })
    }

    if (action === 'list-organisations') {
      if (!hasPerm(actor, 'view_organisations')) return json({ error: 'Permission denied.' }, 403)
      const [{ data: orgs, error: orgErr }, { data: receipts, error: recErr }, { data: profiles, error: profErr }] =
        await Promise.all([
          admin.from('organisations').select('*').order('created_at', { ascending: false }),
          admin.from('receipts').select('organisation_id,total_amount'),
          admin.from('profiles').select('organisation_id,status'),
        ])
      if (orgErr) throw orgErr
      if (recErr) throw recErr
      if (profErr) throw profErr

      const receiptCounts = new Map<string, number>()
      const receiptVolume = new Map<string, number>()
      for (const r of receipts || []) {
        if (!r.organisation_id) continue
        receiptCounts.set(r.organisation_id, (receiptCounts.get(r.organisation_id) || 0) + 1)
        receiptVolume.set(r.organisation_id, (receiptVolume.get(r.organisation_id) || 0) + Number(r.total_amount || 0))
      }

      const memberCounts = new Map<string, number>()
      for (const p of profiles || []) {
        if (!p.organisation_id || p.status === 'removed') continue
        memberCounts.set(p.organisation_id, (memberCounts.get(p.organisation_id) || 0) + 1)
      }

      return json({
        organisations: (orgs || []).map((o) => ({
          ...o,
          receipt_count: receiptCounts.get(o.id) || 0,
          total_volume: receiptVolume.get(o.id) || 0,
          member_count: memberCounts.get(o.id) || 0,
        })),
      })
    }

    if (action === 'get-organisation') {
      if (!hasPerm(actor, 'view_organisations')) return json({ error: 'Permission denied.' }, 403)
      const organisationId = typeof body.organisationId === 'string' ? body.organisationId : ''
      if (!organisationId) return json({ error: 'Organisation ID is required.' }, 400)

      const [{ data: org, error: orgErr }, { data: settings }, { data: members }, { data: receipts }, { data: logs }] =
        await Promise.all([
          admin.from('organisations').select('*').eq('id', organisationId).maybeSingle(),
          admin.from('business_settings').select('*').eq('organisation_id', organisationId).maybeSingle(),
          admin
            .from('profiles')
            .select('id,email,full_name,phone,role,status,created_at,joined_at')
            .eq('organisation_id', organisationId)
            .order('created_at', { ascending: true }),
          admin
            .from('receipts')
            .select('id,receipt_number,service_type,total_amount,amount_paid,payment_status,created_at')
            .eq('organisation_id', organisationId)
            .order('created_at', { ascending: false })
            .limit(10),
          admin
            .from('platform_activity_logs')
            .select('*')
            .eq('target_organisation_id', organisationId)
            .order('created_at', { ascending: false })
            .limit(25),
        ])

      if (orgErr) throw orgErr
      if (!org) return json({ error: 'Organisation not found.' }, 404)

      const { count: receiptCount } = await admin
        .from('receipts')
        .select('id', { count: 'exact', head: true })
        .eq('organisation_id', organisationId)

      return json({
        organisation: org,
        settings: settings || null,
        members: members || [],
        recentReceipts: receipts || [],
        receiptCount: receiptCount || 0,
        activityLogs: logs || [],
      })
    }

    if (action === 'set-organisation-status') {
      if (!hasPerm(actor, 'manage_organisations')) return json({ error: 'Permission denied.' }, 403)
      const organisationId = typeof body.organisationId === 'string' ? body.organisationId : ''
      const nextStatus = body.status === 'active' || body.status === 'suspended' ? body.status : null
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : ''
      if (!organisationId || !nextStatus) return json({ error: 'Valid organisation and status are required.' }, 400)

      const { data: existingOrg } = await admin
        .from('organisations')
        .select('id,name,status')
        .eq('id', organisationId)
        .maybeSingle()

      if (!existingOrg) return json({ error: 'Organisation not found.' }, 404)

      const updatePayload =
        nextStatus === 'suspended'
          ? {
              status: 'suspended',
              suspended_reason: reason || 'Suspended by platform administration',
              suspended_at: new Date().toISOString(),
              suspended_by: actor.user_id,
            }
          : {
              status: 'active',
              suspended_reason: null,
              suspended_at: null,
              suspended_by: null,
            }

      const { data: updated, error: updateErr } = await admin
        .from('organisations')
        .update(updatePayload)
        .eq('id', organisationId)
        .select()
        .single()

      if (updateErr) throw updateErr

      await admin.from('platform_activity_logs').insert({
        action: nextStatus === 'suspended' ? 'organisation_suspended' : 'organisation_reactivated',
        actor_id: actor.user_id,
        actor_email: actor.email,
        actor_role: actor.role,
        target_organisation_id: organisationId,
        target_label: existingOrg.name,
        details: reason ? { reason } : {},
      })

      return json({ organisation: updated })
    }

    if (action === 'list-admins') {
      const [{ data: admins, error: adminErr }, { data: logs }] = await Promise.all([
        admin.from('platform_admins').select('*').order('is_primary', { ascending: false }).order('appointed_at', { ascending: false }),
        admin
          .from('platform_activity_logs')
          .select('id,action,actor_id,target_label,created_at,details')
          .in('action', [
            'admin_appointed',
            'admin_updated',
            'admin_suspended',
            'admin_reactivated',
            'admin_revoked',
            'organisation_suspended',
            'organisation_reactivated',
            'platform_settings_updated',
            'super_admin_bootstrapped',
          ])
          .order('created_at', { ascending: false })
          .limit(100),
      ])

      if (adminErr) throw adminErr
      const adminList = (admins || []) as AdminRecord[]
      const emailById = new Map(adminList.map((a) => [a.user_id, a.email]))

      return json({
        admins: adminList.map((a) => ({
          ...a,
          appointed_by_email: a.appointed_by ? emailById.get(a.appointed_by) || null : null,
          recent_actions: (logs || []).filter((l) => l.actor_id === a.user_id).slice(0, 5),
        })),
      })
    }

    if (action === 'appoint-admin') {
      if (actor.role !== 'super_admin') {
        return json({ error: 'Only the Super Admin can appoint platform administrators.' }, 403)
      }
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const role = body.role === 'super_admin' ? 'super_admin' : 'platform_admin'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Enter a valid registered email address.' }, 400)
      }

      const authUsers = await listAllAuthUsers(admin)
      const matched = authUsers.find((u) => u.email?.toLowerCase() === email)
      if (!matched) {
        return json(
          { error: 'No registered user found with that email. They must create a Swift Receipt account first.' },
          404
        )
      }

      const { data: existing } = await admin
        .from('platform_admins')
        .select('user_id,is_primary,status')
        .eq('user_id', matched.id)
        .maybeSingle()

      if (existing?.is_primary) {
        return json({ error: 'The primary Super Admin cannot be modified.' }, 403)
      }

      const requestedPerms =
        body.permissions && typeof body.permissions === 'object' ? (body.permissions as Record<string, unknown>) : {}
      const permissions =
        role === 'super_admin'
          ? FULL_SUPER_ADMIN_PERMISSIONS
          : Object.fromEntries(
              Object.keys(DEFAULT_PLATFORM_ADMIN_PERMISSIONS).map((k) => [
                k,
                typeof requestedPerms[k] === 'boolean' ? Boolean(requestedPerms[k]) : DEFAULT_PLATFORM_ADMIN_PERMISSIONS[k],
              ])
            )

      const fullName =
        typeof matched.user_metadata?.full_name === 'string' && matched.user_metadata.full_name.trim()
          ? matched.user_metadata.full_name.trim()
          : email

      const { data: appointed, error: appointErr } = await admin
        .from('platform_admins')
        .upsert(
          {
            user_id: matched.id,
            email,
            full_name: fullName,
            role,
            status: 'active',
            is_primary: false,
            permissions,
            appointed_by: actor.user_id,
            appointed_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
        .select()
        .single()

      if (appointErr) throw appointErr

      await admin.from('platform_activity_logs').insert({
        action: 'admin_appointed',
        actor_id: actor.user_id,
        actor_email: actor.email,
        actor_role: actor.role,
        target_user_id: matched.id,
        target_label: email,
        details: { role, permissions },
      })

      return json({ admin: appointed })
    }

    if (action === 'update-admin') {
      if (actor.role !== 'super_admin') {
        return json({ error: 'Only the Super Admin can manage platform administrators.' }, 403)
      }
      const targetUserId = typeof body.userId === 'string' ? body.userId : ''
      if (!targetUserId) return json({ error: 'Administrator ID is required.' }, 400)
      if (targetUserId === actor.user_id) {
        return json({ error: 'You cannot modify your own administrator role or status.' }, 403)
      }

      const { data: target } = await admin
        .from('platform_admins')
        .select('*')
        .eq('user_id', targetUserId)
        .maybeSingle()

      if (!target) return json({ error: 'Administrator not found.' }, 404)
      if (target.is_primary) {
        return json({ error: 'The primary Super Admin cannot be modified or removed.' }, 403)
      }

      const nextStatus =
        body.status && ['active', 'suspended', 'revoked'].includes(body.status) ? body.status : target.status
      const nextRole =
        body.role && ['platform_admin', 'super_admin'].includes(body.role) ? body.role : target.role

      const requestedPerms =
        body.permissions && typeof body.permissions === 'object' ? (body.permissions as Record<string, unknown>) : null
      const nextPermissions =
        nextRole === 'super_admin'
          ? FULL_SUPER_ADMIN_PERMISSIONS
          : requestedPerms
          ? Object.fromEntries(
              Object.keys(DEFAULT_PLATFORM_ADMIN_PERMISSIONS).map((k) => [
                k,
                typeof requestedPerms[k] === 'boolean'
                  ? Boolean(requestedPerms[k])
                  : Boolean(target.permissions?.[k] ?? DEFAULT_PLATFORM_ADMIN_PERMISSIONS[k]),
              ])
            )
          : target.permissions

      const { data: updated, error: updateErr } = await admin
        .from('platform_admins')
        .update({
          status: nextStatus,
          role: nextRole,
          permissions: nextPermissions,
        })
        .eq('user_id', targetUserId)
        .select()
        .single()

      if (updateErr) throw updateErr

      const logAction =
        nextStatus !== target.status
          ? nextStatus === 'suspended'
            ? 'admin_suspended'
            : nextStatus === 'revoked'
            ? 'admin_revoked'
            : 'admin_reactivated'
          : 'admin_updated'

      await admin.from('platform_activity_logs').insert({
        action: logAction,
        actor_id: actor.user_id,
        actor_email: actor.email,
        actor_role: actor.role,
        target_user_id: targetUserId,
        target_label: target.email,
        details: { role: nextRole, status: nextStatus, permissions: nextPermissions },
      })

      return json({ admin: updated })
    }

    if (action === 'list-users') {
      if (!hasPerm(actor, 'view_users')) return json({ error: 'Permission denied.' }, 403)
      const [authUsers, { data: profiles }, { data: orgs }, { data: admins }] = await Promise.all([
        listAllAuthUsers(admin),
        admin.from('profiles').select('id,organisation_id,role,full_name,phone,status,created_at,joined_at'),
        admin.from('organisations').select('id,name,status'),
        admin.from('platform_admins').select('user_id,role,status,is_primary'),
      ])

      const profileById = new Map((profiles || []).map((p) => [p.id, p]))
      const orgById = new Map((orgs || []).map((o) => [o.id, o]))
      const adminById = new Map((admins || []).map((a) => [a.user_id, a]))

      return json({
        users: authUsers
          .map((u) => {
            const p = profileById.get(u.id)
            const org = p?.organisation_id ? orgById.get(p.organisation_id) : null
            const adm = adminById.get(u.id)
            return {
              id: u.id,
              email: u.email || p?.email || '',
              full_name:
                p?.full_name ||
                (typeof u.user_metadata?.full_name === 'string' ? u.user_metadata.full_name : null) ||
                null,
              organisation_id: p?.organisation_id || null,
              organisation_name: org?.name || null,
              organisation_status: org?.status || null,
              org_role: p?.role || null,
              org_status: p?.status || null,
              admin_role: adm?.role || null,
              admin_status: adm?.status || null,
              is_primary_admin: Boolean(adm?.is_primary),
              created_at: u.created_at,
              last_sign_in_at: u.last_sign_in_at || null,
            }
          })
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      })
    }

    if (action === 'list-logs') {
      if (!hasPerm(actor, 'view_activity_logs')) return json({ error: 'Permission denied.' }, 403)
      const { data: logs, error: logsErr } = await admin
        .from('platform_activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (logsErr) throw logsErr
      return json({ logs: logs || [] })
    }

    if (action === 'get-settings') {
      const { data: settings, error: settingsErr } = await admin
        .from('platform_settings')
        .select('*')
        .eq('id', 1)
        .single()
      if (settingsErr) throw settingsErr
      return json({ settings })
    }

    if (action === 'update-settings') {
      if (!hasPerm(actor, 'manage_platform_settings')) {
        return json({ error: 'You do not have permission to modify platform settings.' }, 403)
      }
      const patch = {
        platform_name:
          typeof body.platform_name === 'string' && body.platform_name.trim()
            ? body.platform_name.trim().slice(0, 80)
            : 'Swift Receipt',
        support_email:
          typeof body.support_email === 'string' && body.support_email.trim()
            ? body.support_email.trim().slice(0, 120)
            : 'support@swiftreceipt.app',
        support_phone: typeof body.support_phone === 'string' ? body.support_phone.trim().slice(0, 40) || null : null,
        allow_new_registrations: Boolean(body.allow_new_registrations),
        maintenance_mode: Boolean(body.maintenance_mode),
        default_receipt_footer:
          typeof body.default_receipt_footer === 'string' && body.default_receipt_footer.trim()
            ? body.default_receipt_footer.trim().slice(0, 300)
            : 'Thank you for your business.',
        updated_by: actor.user_id,
      }

      const { data: settings, error: updateErr } = await admin
        .from('platform_settings')
        .update(patch)
        .eq('id', 1)
        .select()
        .single()
      if (updateErr) throw updateErr

      await admin.from('platform_activity_logs').insert({
        action: 'platform_settings_updated',
        actor_id: actor.user_id,
        actor_email: actor.email,
        actor_role: actor.role,
        target_label: settings.platform_name,
        details: {
          allow_new_registrations: settings.allow_new_registrations,
          maintenance_mode: settings.maintenance_mode,
        },
      })

      return json({ settings })
    }

    return json({ error: 'Unsupported platform administration action.' }, 400)
  } catch (error) {
    console.error('platform-admin failed', error)
    return json({ error: 'The platform administration request could not be completed.' }, 500)
  }
})
