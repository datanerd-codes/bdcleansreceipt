import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const auth = req.headers.get('Authorization') || ''
  const jwt = auth.replace(/^Bearer\s+/i, '')
  const caller = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })
  const { data: { user }, error: userError } = await caller.auth.getUser(jwt)
  if (userError || !user) return json({ error: 'Sign in to manage staff.' }, 401)
  if (!service) return json({ error: 'Staff management is not configured on the server.' }, 500)
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: actor } = await admin.from('profiles').select('id,role,status,owner_id,organisation_id,email').eq('id', user.id).maybeSingle()
  if (!actor || (actor.status !== 'active' && !(actor.role === 'staff' && actor.status === 'invited'))) return json({ error: 'This account is inactive or has no active profile.' }, 403)
  if (!actor.organisation_id) return json({ error: 'No organisation is linked to this account.' }, 403)
  const { data: org } = await admin.from('organisations').select('id,name,status').eq('id', actor.organisation_id).maybeSingle()
  if (!org || org.status !== 'active') return json({ error: 'This organisation is currently suspended. Contact Swift Receipt support.' }, 403)

  try {
    const body = await req.json()
    const action = body.action
    if (action === 'accept-invite') {
      if (actor.role !== 'staff' || actor.status !== 'invited' || !user.email_confirmed_at) return json({ error: 'This invitation is invalid or has expired.' }, 403)
      const { error } = await admin.from('profiles').update({ status: 'active', joined_at: new Date().toISOString() }).eq('id', user.id).eq('status', 'invited')
      if (error) throw error
      return json({ ok: true })
    }
    if (actor.role !== 'owner') return json({ error: 'Only the business owner can manage staff.' }, 403)
    const staffId = typeof body.staffId === 'string' ? body.staffId : ''
    if (action === 'invite') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const full_name = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !full_name || full_name.length > 120 || phone.length > 32) return json({ error: 'Enter a valid email, name, and phone number.' }, 400)
      const { data: existing } = await admin.from('profiles').select('id,status').eq('organisation_id', actor.organisation_id).ilike('email', email).maybeSingle()
      if (existing) return json({ error: 'A team profile in this organisation already uses this email.' }, 409)
      const appUrl = Deno.env.get('APP_URL')?.replace(/\/$/, '')
      if (!appUrl) return json({ error: 'Invitation email is not configured. Set APP_URL in the Supabase function secrets.' }, 500)
      const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name, organisation_name: org.name }, redirectTo: `${appUrl}/accept-invite` })
      if (inviteError) {
        // The email may already have a Supabase account. Look it up and, if no
        // profile exists, create one so the owner can then activate it.
        const { data: usersList } = await admin.auth.admin.listUsers()
        const existingUser = usersList?.users.find(u => u.email?.toLowerCase() === email)
        if (existingUser) {
          const { data: otherOrgProfile } = await admin.from('profiles').select('id,organisation_id').eq('id', existingUser.id).maybeSingle()
          if (otherOrgProfile) return json({ error: 'This email is already associated with an existing organisation.' }, 409)
          const { error: profileError } = await admin.from('profiles').insert({
            id: existingUser.id,
            owner_id: actor.id,
            organisation_id: actor.organisation_id,
            email,
            full_name,
            phone: phone || null,
            role: 'staff',
            status: 'invited',
          })
          if (profileError) throw profileError
          return json({ ok: true, note: 'Existing auth account linked to a new staff profile.' })
        }
        return json({ error: 'Could not invite this email. It may already have a Swift Receipt account.' }, 409)
      }
      if (!invited.user) return json({ error: 'Could not invite this email.' }, 409)
      const { error: profileError } = await admin.from('profiles').insert({ id: invited.user.id, owner_id: actor.id, organisation_id: actor.organisation_id, email, full_name, phone: phone || null, role: 'staff', status: 'invited' })
      if (profileError) { await admin.auth.admin.deleteUser(invited.user.id); throw profileError }
      return json({ ok: true })
    }
    if (action === 'repair-profile') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400)
      const { data: existing } = await admin.from('profiles').select('id').eq('organisation_id', actor.organisation_id).ilike('email', email).maybeSingle()
      if (existing) return json({ error: 'A team profile already uses this email.' }, 409)
      const { data: usersList } = await admin.auth.admin.listUsers()
      const existingUser = usersList?.users.find(u => u.email?.toLowerCase() === email)
      if (!existingUser) return json({ error: 'No Supabase account found for this email.' }, 404)
      const { data: otherOrgProfile } = await admin.from('profiles').select('id').eq('id', existingUser.id).maybeSingle()
      if (otherOrgProfile) return json({ error: 'This account already belongs to an organisation.' }, 409)
      const { error: profileError } = await admin.from('profiles').insert({
        id: existingUser.id,
        owner_id: actor.id,
        organisation_id: actor.organisation_id,
        email,
        full_name: existingUser.user_metadata?.full_name || email,
        phone: null,
        role: 'staff',
        status: 'invited',
      })
      if (profileError) throw profileError
      return json({ ok: true, note: 'Profile created for existing auth account.' })
    }
    const { data: target } = await admin.from('profiles').select('id,status,role').eq('id', staffId).eq('organisation_id', actor.organisation_id).maybeSingle()
    if (!target || target.role !== 'staff') return json({ error: 'Staff profile not found.' }, 404)
    if (action === 'resend') {
      if (target.status !== 'invited') return json({ error: 'Only pending invitations can be resent.' }, 400)
      const appUrl = Deno.env.get('APP_URL')?.replace(/\/$/, '')
      if (!appUrl) return json({ error: 'Invitation email is not configured.' }, 500)
      const mailer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
      const { error } = await mailer.auth.resend({ type: 'signup', email: String(body.email || ''), options: { emailRedirectTo: `${appUrl}/accept-invite` } })
      if (error) throw error
    } else if (action === 'edit') {
      const full_name = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      if (!full_name || full_name.length > 120 || phone.length > 32) return json({ error: 'Enter a name and valid phone number.' }, 400)
      const { error } = await admin.from('profiles').update({ full_name, phone: phone || null }).eq('id', target.id).eq('organisation_id', actor.organisation_id)
      if (error) throw error
    } else if (action === 'status') {
      const status = body.status
      if (!['active', 'inactive', 'removed'].includes(status) || (status === 'active' && target.status === 'invited')) return json({ error: 'Invalid status change.' }, 400)
      const { error } = await admin.from('profiles').update({ status }).eq('id', target.id).eq('organisation_id', actor.organisation_id)
      if (error) throw error
      const { error: authError } = await admin.auth.admin.updateUserById(target.id, { ban_duration: status === 'active' ? 'none' : '876000h' })
      if (authError) return json({ error: 'Profile status changed, but sign-in restrictions could not be updated. Contact support.' }, 500)
    } else return json({ error: 'Unsupported staff action.' }, 400)
    return json({ ok: true })
  } catch (error) {
    console.error('manage-staff action failed', error)
    return json({ error: 'The staff change could not be completed.' }, 500)
  }
})
