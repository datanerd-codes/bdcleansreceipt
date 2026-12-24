import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

const validUrl = Boolean(url && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) && !url.includes('your-project'))
const validKey = Boolean(key && key.length > 20 && !/service_role/i.test(key))

export const configured = validUrl && validKey

export const configurationDiagnostic = import.meta.env.PROD
  ? 'Supabase credentials are missing for this production build. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel Project Settings and redeploy.'
  : 'Supabase credentials are missing locally. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local and restart Vite.'

const REMEMBER_KEY = 'brilla_remember_session'

export function setRememberSessionPreference(remember) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(REMEMBER_KEY, remember ? 'true' : 'false')
}

export function getRememberSessionPreference() {
  if (typeof window === 'undefined') return true
  return window.localStorage.getItem(REMEMBER_KEY) !== 'false'
}

const dynamicStorage = {
  getItem(k) {
    if (typeof window === 'undefined') return null
    return window.sessionStorage.getItem(k) ?? window.localStorage.getItem(k)
  },
  setItem(k, v) {
    if (typeof window === 'undefined') return
    if (getRememberSessionPreference()) {
      window.sessionStorage.removeItem(k)
      window.localStorage.setItem(k, v)
    } else {
      window.localStorage.removeItem(k)
      window.sessionStorage.setItem(k, v)
    }
  },
  removeItem(k) {
    if (typeof window === 'undefined') return
    window.localStorage.removeItem(k)
    window.sessionStorage.removeItem(k)
  },
}

export const supabase = createClient(
  url && validUrl ? url : 'https://placeholder.supabase.co',
  key && validKey ? key : 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: dynamicStorage,
    },
  }
)

export function assertSupabaseOk(error, fallbackMessage = 'Database request failed.') {
  if (error) {
    throw new Error(error.message || fallbackMessage)
  }
}
