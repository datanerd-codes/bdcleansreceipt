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

const VALID_ASSIGNABLE_ROLES = ['ADMIN', 'STAFF'] as const

const DEFAULT_PERMISSIONS_BY_ROLE: Record<string, Record<string, boolean>> = {
  ADMIN: {
    can_record_payments: true,
    can_view_reports: true,
    can_manage_properties: true,
  },
  STAFF: {
    can_record_payments: true,
    can_view_reports: false,
    can_manage_properties: false,
  },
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

  if (userError || !user) return json({ error: 'Sign in to manage BrillaAgency staff.' }, 401)
  if (!service) return json({ error: 'Staff management service key is not configured.' }, 500)

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: actor } = await admin
    .from('profiles')
    .select('id, full_name, email, role, status')
    .eq('id', user.id)
    .maybeSingle()

  if (!actor) return json({ error: 'No BrillaAgency staff profile is linked to this account.' }, 403)

  try {
    const body = await req.json()
    const action = typeof body.action === 'string' ? body.action : ''

    // Allow invited staff to accept their invitation once email is confirmed
    if (action === 'accept-invite') {
      if (actor.status !== 'invited') {
        return json({ error: 'This account has already been activated or is inactive.' }, 400)
      }
      const { error: updErr } = await admin
        .from('profiles')
        .update({ status: 'active', joined_at: new Date().toISOString() })
        .eq('id', user.id)
        .eq('status', 'invited')
      if (updErr) throw updErr

      await admin
        .from('staff_invitations')
        .update({ invitation_status: 'accepted' })
        .ilike('email', actor.email)
        .eq('invitation_status', 'pending')

      await admin.from('activity_logs').insert({
        user_id: user.id,
        user_name: actor.full_name,
        user_role: actor.role,
        action: 'staff_joined',
        entity_type: 'profile',
        entity_id: user.id,
        description: `${actor.full_name} (${actor.role}) accepted their staff invitation`,
      })

      return json({ ok: true })
    }

    // All other staff administration actions require an active OWNER
    if (actor.status !== 'active' || actor.role !== 'OWNER') {
      return json({ error: 'Only an active BrillaAgency Owner can manage staff accounts.' }, 403)
    }

    const logActorAction = async (
      logAction: string,
      entityType: string,
      entityId: string | null,
      description: string,
      metadata: Record<string, unknown> = {}
    ) => {
      await admin.from('activity_logs').insert({
        user_id: actor.id,
        user_name: actor.full_name,
        user_role: actor.role,
        action: logAction,
        entity_type: entityType,
        entity_id: entityId,
        description,
        metadata,
      })
    }

    if (action === 'invite') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      const role = VALID_ASSIGNABLE_ROLES.includes(body.role) ? body.role : 'STAFF'
      const permissions =
        body.permissions && typeof body.permissions === 'object'
          ? { ...DEFAULT_PERMISSIONS_BY_ROLE[role], ...body.permissions }
          : DEFAULT_PERMISSIONS_BY_ROLE[role]

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || fullName.length > 120) {
        return json({ error: 'Enter a valid email address and full name.' }, 400)
      }

      const { data: existingProfile } = await admin
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .maybeSingle()
      if (existingProfile) {
        return json({ error: 'A BrillaAgency staff profile already exists for this email.' }, 409)
      }

      const appUrl = (Deno.env.get('APP_URL') || req.headers.get('origin') || '').replace(/\/$/, '')
      const redirectTo = appUrl ? `${appUrl}/accept-invite` : undefined

      const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, role },
        ...(redirectTo ? { redirectTo } : {}),
      })

      let targetUserId = invited?.user?.id || ''

      if (inviteErr) {
        // Check if user already exists in auth.users without a profile
        const { data: usersList } = await admin.auth.admin.listUsers({ perPage: 500 })
        const existingAuth = usersList?.users?.find((u) => u.email?.toLowerCase() === email)
        if (!existingAuth) {
          return json({ error: inviteErr.message || 'Could not send invitation email.' }, 400)
        }
        targetUserId = existingAuth.id
      }

      if (!targetUserId) {
        return json({ error: 'Could not provision invited staff account.' }, 500)
      }

      const { error: profErr } = await admin.from('profiles').insert({
        id: targetUserId,
        full_name: fullName,
        email,
        phone: phone || null,
        role,
        status: 'invited',
        permissions,
      })
      if (profErr) {
        if (invited?.user?.id) await admin.auth.admin.deleteUser(invited.user.id)
        throw profErr
      }

      await admin.from('staff_invitations').insert({
        email,
        full_name: fullName,
        phone: phone || null,
        role,
        invited_by: actor.id,
        invitation_status: 'pending',
      })

      await logActorAction('staff_invited', 'profile', targetUserId, `Invited ${fullName} (${email}) as ${role}`, {
        email,
        role,
      })

      return json({ ok: true, userId: targetUserId })
    }

    if (action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      const role = VALID_ASSIGNABLE_ROLES.includes(body.role) ? body.role : 'STAFF'
      const permissions =
        body.permissions && typeof body.permissions === 'object'
          ? { ...DEFAULT_PERMISSIONS_BY_ROLE[role], ...body.permissions }
          : DEFAULT_PERMISSIONS_BY_ROLE[role]

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || password.length < 8) {
        return json({ error: 'Provide a valid email, full name, and a password of at least 8 characters.' }, 400)
      }

      const { data: existingProfile } = await admin
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .maybeSingle()
      if (existingProfile) {
        return json({ error: 'A staff profile already uses this email.' }, 409)
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      })
      if (createErr || !created.user) {
        return json({ error: createErr?.message || 'Could not create staff auth account.' }, 400)
      }

      const { error: profErr } = await admin.from('profiles').insert({
        id: created.user.id,
        full_name: fullName,
        email,
        phone: phone || null,
        role,
        status: 'active',
        joined_at: new Date().toISOString(),
        permissions,
      })
      if (profErr) {
        await admin.auth.admin.deleteUser(created.user.id)
        throw profErr
      }

      await logActorAction('staff_created', 'profile', created.user.id, `Created active ${role} account for ${fullName} (${email})`, {
        email,
        role,
      })

      return json({ ok: true, userId: created.user.id })
    }

    const staffId = typeof body.staffId === 'string' ? body.staffId : ''
    if (!staffId) return json({ error: 'Staff ID is required.' }, 400)

    const { data: target } = await admin
      .from('profiles')
      .select('id, full_name, email, role, status, permissions')
      .eq('id', staffId)
      .maybeSingle()

    if (!target) return json({ error: 'Staff member not found.' }, 404)

    if (action === 'edit') {
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : target.full_name
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      const nextRole =
        target.role === 'OWNER'
          ? 'OWNER'
          : VALID_ASSIGNABLE_ROLES.includes(body.role)
          ? body.role
          : target.role
      const nextPerms =
        body.permissions && typeof body.permissions === 'object'
          ? { ...(target.permissions || {}), ...body.permissions }
          : target.permissions

      if (!fullName) return json({ error: 'Full name cannot be empty.' }, 400)

      const { error: updErr } = await admin
        .from('profiles')
        .update({
          full_name: fullName,
          phone: phone || null,
          role: nextRole,
          permissions: nextPerms,
        })
        .eq('id', target.id)
      if (updErr) throw updErr

      await logActorAction('staff_updated', 'profile', target.id, `Updated staff profile for ${fullName} (${nextRole})`, {
        role: nextRole,
        permissions: nextPerms,
      })
      return json({ ok: true })
    }

    if (action === 'status') {
      if (target.id === actor.id) {
        return json({ error: 'You cannot deactivate your own Owner account.' }, 400)
      }
      const nextStatus = body.status === 'active' || body.status === 'inactive' ? body.status : null
      if (!nextStatus) return json({ error: 'Invalid staff status.' }, 400)

      const { error: updErr } = await admin
        .from('profiles')
        .update({
          status: nextStatus,
          ...(nextStatus === 'active' ? { joined_at: new Date().toISOString() } : {}),
        })
        .eq('id', target.id)
      if (updErr) throw updErr

      const { error: banErr } = await admin.auth.admin.updateUserById(target.id, {
        ban_duration: nextStatus === 'active' ? 'none' : '876000h',
      })
      if (banErr) throw banErr

      await logActorAction(
        'staff_status_changed',
        'profile',
        target.id,
        `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} staff account for ${target.full_name}`,
        { status: nextStatus }
      )
      return json({ ok: true })
    }

    if (action === 'reset-access') {
      const newPassword = typeof body.new_password === 'string' ? body.new_password : ''
      if (newPassword) {
        if (newPassword.length < 8) {
          return json({ error: 'Temporary password must be at least 8 characters.' }, 400)
        }
        const { error: pwErr } = await admin.auth.admin.updateUserById(target.id, { password: newPassword })
        if (pwErr) throw pwErr
        await logActorAction('staff_password_reset', 'profile', target.id, `Set new temporary password for ${target.full_name}`)
        return json({ ok: true, mode: 'password_updated' })
      }

      const appUrl = (Deno.env.get('APP_URL') || req.headers.get('origin') || '').replace(/\/$/, '')
      const mailer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
      const { error: resetErr } = await mailer.auth.resetPasswordForEmail(target.email, {
        ...(appUrl ? { redirectTo: `${appUrl}/reset-password` } : {}),
      })
      if (resetErr) throw resetErr

      await logActorAction('staff_reset_link_sent', 'profile', target.id, `Sent password recovery link to ${target.email}`)
      return json({ ok: true, mode: 'email_sent' })
    }

    if (action === 'resend-invite') {
      if (target.status !== 'invited') {
        return json({ error: 'Only pending invitations can be resent.' }, 400)
      }
      const appUrl = (Deno.env.get('APP_URL') || req.headers.get('origin') || '').replace(/\/$/, '')
      const { error: resendErr } = await admin.auth.admin.inviteUserByEmail(target.email, {
        data: { full_name: target.full_name, role: target.role },
        ...(appUrl ? { redirectTo: `${appUrl}/accept-invite` } : {}),
      })
      if (resendErr) throw resendErr
      await logActorAction('staff_invite_resent', 'profile', target.id, `Resent invitation email to ${target.email}`)
      return json({ ok: true })
    }

    return json({ error: 'Unsupported staff action.' }, 400)
  } catch (error) {
    console.error('manage-staff error', error)
    return json({ error: error instanceof Error ? error.message : 'Staff management operation failed.' }, 500)
  }
})
