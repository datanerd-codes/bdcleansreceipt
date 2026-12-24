import { assertSupabaseOk, setRememberSessionPreference, supabase } from './supabase'

export async function signInWithEmail({ email, password, remember = true }) {
  setRememberSessionPreference(remember)
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  assertSupabaseOk(error, 'Unable to sign in with these credentials.')
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  assertSupabaseOk(error, 'Could not sign out cleanly.')
}

export async function sendPasswordReset(email) {
  const appUrl = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, '')
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${appUrl}/reset-password`,
  })
  assertSupabaseOk(error, 'Could not send password recovery email.')
}

export async function updatePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  assertSupabaseOk(error, 'Could not update password.')
}

export async function fetchMyProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  assertSupabaseOk(error, 'Failed to load staff profile.')
  return data
}

export async function updateMyProfile({ full_name, phone, avatar_url }) {
  const { data, error } = await supabase.rpc('update_own_profile', {
    p_full_name: full_name,
    p_phone: phone || null,
    p_avatar_url: avatar_url || null,
  })
  assertSupabaseOk(error, 'Could not update profile.')
  return data
}

export async function uploadMyAvatar(userId, file) {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const path = `avatars/${userId}/avatar-${Date.now()}.${ext}`
  const { error: uploadError } = await supabase.storage
    .from('company-assets')
    .upload(path, file, { upsert: true, contentType: file.type })
  assertSupabaseOk(uploadError, 'Failed to upload profile photo.')

  const { data } = supabase.storage.from('company-assets').getPublicUrl(path)
  return data.publicUrl
}
