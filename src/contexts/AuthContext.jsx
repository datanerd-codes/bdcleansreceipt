import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { configured, supabase } from '../services/supabase'
import { fetchMyProfile, signOut as authSignOut } from '../services/authService'
import { ROLES } from '../utils/constants'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  const loadProfileForSession = useCallback(async (nextSession) => {
    if (!nextSession?.user) {
      setProfile(null)
      setAuthError('')
      setLoading(false)
      return
    }

    try {
      const prof = await fetchMyProfile(nextSession.user.id)
      if (!prof) {
        setProfile(null)
        setAuthError(
          'Your account does not have an active BrillaAgency staff profile. Contact the Business Owner.'
        )
      } else if (prof.status === 'inactive') {
        setProfile(prof)
        setAuthError('Your BrillaAgency staff account has been deactivated. Contact the Business Owner.')
      } else {
        setProfile(prof)
        setAuthError('')
      }
    } catch (err) {
      setProfile(null)
      setAuthError(err.message || 'Unable to verify your BrillaAgency staff profile.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!configured) {
      setLoading(false)
      return
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const cur = data?.session || null
      setSession(cur)
      loadProfileForSession(cur)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      loadProfileForSession(nextSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadProfileForSession])

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null
    const prof = await fetchMyProfile(session.user.id)
    setProfile(prof)
    return prof
  }, [session])

  const signOut = useCallback(async () => {
    await authSignOut()
    setSession(null)
    setProfile(null)
    setAuthError('')
  }, [])

  const role = profile?.role || null
  const isActive = profile?.status === 'active'
  const isOwner = isActive && role === ROLES.OWNER
  const isAdmin = isActive && role === ROLES.ADMIN
  const isAdminOrOwner = isOwner || isAdmin
  const canRecordPayment =
    isActive &&
    (isAdminOrOwner || Boolean(profile?.permissions?.can_record_payments ?? true))
  const canViewReports =
    isActive && (isAdminOrOwner || Boolean(profile?.permissions?.can_view_reports))

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        profile,
        role,
        isActive,
        isOwner,
        isAdmin,
        isAdminOrOwner,
        canRecordPayment,
        canViewReports,
        loading,
        authError,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
