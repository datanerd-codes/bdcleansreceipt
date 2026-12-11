import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const validUrl = Boolean(url && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) && !url.includes('your-project'))
const validKey = Boolean(key && key.length > 20 && !/service_role/i.test(key))

export const configured = validUrl && validKey
export const configurationDiagnostic = import.meta.env.PROD
  ? 'This production build was created without valid Supabase browser credentials. In Vercel → Project Settings → Environment Variables, add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for the Production environment, then redeploy. Local .env files are not included in Vercel builds.'
  : 'Supabase is not configured for this local build. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local, then restart the development server.'

// Keep the module safe to import when configuration is missing. The app checks
// `configured` before making auth requests, so these placeholders are never used.
export const supabase = createClient(url && validUrl ? url : 'https://placeholder.supabase.co', key && validKey ? key : 'placeholder-anon-key')
