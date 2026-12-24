import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { DEFAULT_COMPANY_SETTINGS, getCompanySettings } from '../services/settingsService'
import { useAuth } from './AuthContext'

const CompanyContext = createContext(null)

export function CompanyProvider({ children }) {
  const { user, profile } = useAuth()
  const [company, setCompany] = useState(DEFAULT_COMPANY_SETTINGS)
  const [loading, setLoading] = useState(false)

  const refreshCompany = useCallback(async () => {
    if (!user || !profile || profile.status !== 'active') {
      setCompany(DEFAULT_COMPANY_SETTINGS)
      return
    }
    setLoading(true)
    try {
      const data = await getCompanySettings()
      setCompany(data)
    } catch {
      // Keep defaults if settings query fails before activation
    } finally {
      setLoading(false)
    }
  }, [user, profile])

  useEffect(() => {
    refreshCompany()
  }, [refreshCompany])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.style.setProperty('--brand-primary', company.brand_color || '#0A2E57')
    document.documentElement.style.setProperty('--brand-accent', company.accent_color || '#AF6F1F')
  }, [company.brand_color, company.accent_color])

  return (
    <CompanyContext.Provider
      value={{
        company,
        setCompany,
        loading,
        refreshCompany,
        logoUrl: company.logo_url || '/brand/brilla-logo.jpg',
      }}
    >
      {children}
    </CompanyContext.Provider>
  )
}

export function useCompany() {
  const ctx = useContext(CompanyContext)
  if (!ctx) throw new Error('useCompany must be used within CompanyProvider')
  return ctx
}
