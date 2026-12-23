import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Clipboard,
  Eye,
  EyeOff,
  FileCheck2,
  FilePlus2,
  FileText,
  Filter,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  PauseCircle,
  Plus,
  Search,
  Settings as SettingsIcon,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import {
  blankSettings,
  createReceiptPdfFile,
  downloadReceiptPdf,
  generatePublicToken,
  getReceiptUrl,
  isBaidenCleansSettings,
  makePdf,
  money,
  Receipt,
  resolveOrgLogoSrc,
  resolveOrgTagline,
  Settings as BusinessSettings,
  statusFor,
  whatsapp,
  whatsappMessage,
} from './lib/receipt'
import { configurationDiagnostic, configured, supabase } from './lib/supabase'
import Team from './Team'
import { OrganisationRecord, StaffProfile, manageStaff } from './lib/team'
import PlatformAdmin from './PlatformAdmin'
import { PlatformAdminRecord, resolvePlatformAdminAccess } from './lib/platformAdmin'

type SessionUser = { id: string; email?: string; user_metadata?: Record<string, unknown> }
type AuthErrorKind = 'query-error' | 'no-profile' | 'inactive' | 'invited' | 'active'

const ORG_TYPES = [
  'Cleaning Services',
  'Consulting & Professional Services',
  'Retail & Commerce',
  'Logistics & Delivery',
  'Maintenance & Technical Services',
  'Events & Hospitality',
  'Healthcare & Wellness',
  'Education & Training',
  'Other',
]

const CLEANING_SERVICES = [
  'Residential Cleaning',
  'Deep Cleaning',
  'Office Cleaning',
  'Commercial Cleaning',
  'Post-Construction Cleaning',
  'Carpet Cleaning',
  'Upholstery Cleaning',
  'Pressure Washing',
  'Event Cleaning',
  'Other',
]

const GENERAL_SERVICES = [
  'Professional Services',
  'Consulting',
  'Maintenance & Repairs',
  'Installation & Setup',
  'Delivery & Logistics',
  'Design & Creative',
  'Event Services',
  'Product Sale',
  'Cleaning Services',
  'Other',
]

function BrandIcon({ settings, className = '' }: { settings: Partial<BusinessSettings>; className?: string }) {
  return (
    <img
      className={`brand-image ${className}`}
      src={resolveOrgLogoSrc(settings)}
      alt={`${settings.business_name || 'Swift Receipt'} logo`}
    />
  )
}

function SwiftLogo({ size = 36 }: { size?: number }) {
  return (
    <img
      src="/swift-receipt/swift-receipt-logo.png"
      alt="Swift Receipt logo"
      width={size}
      height={size}
      className="swift-logo-img"
      style={{ width: size, height: size }}
    />
  )
}

function classifyProfileError(error: any, data: any): AuthErrorKind {
  if (error) return 'query-error'
  if (!data) return 'no-profile'
  if (data.status === 'invited') return 'invited'
  if (data.status === 'active') return 'active'
  return 'inactive'
}

function userFacingMessage(kind: AuthErrorKind, data: any | null, error: any | null): string {
  switch (kind) {
    case 'query-error': {
      const detail = error?.message ? ` (${error.message})` : ''
      return `Could not verify your account. The profile lookup failed${detail} — please contact support.`
    }
    case 'no-profile':
      return 'Your email signed in, but no Swift Receipt organisation or administrator profile is linked to this account. Register an organisation or contact your workspace owner.'
    case 'inactive':
      return data
        ? 'This account is inactive. Contact your organisation owner to reactivate it.'
        : 'Your account is not active. Contact your organisation owner.'
    case 'invited':
      return 'Your staff invitation is awaiting acceptance. Complete the invitation setup to continue.'
    default:
      return ''
  }
}

function App() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [organisation, setOrganisation] = useState<OrganisationRecord | null>(null)
  const [platformAdmin, setPlatformAdmin] = useState<PlatformAdminRecord | null>(null)
  const [boot, setBoot] = useState(true)
  const [settings, setSettings] = useState<BusinessSettings>(blankSettings)
  const [supportEmail, setSupportEmail] = useState('support@swiftreceipt.app')
  const [menu, setMenu] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; type?: 'error' }>>([])
  const loc = useLocation()

  useEffect(() => {
    if (!configured) {
      setBoot(false)
      return
    }

    supabase
      .from('platform_settings')
      .select('support_email')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.support_email) setSupportEmail(data.support_email)
      })

    let active = true

    const accept = async (rawUser: any) => {
      if (!rawUser) {
        if (active) {
          setUser(null)
          setProfile(null)
          setOrganisation(null)
          setPlatformAdmin(null)
          setSettings(blankSettings)
        }
        return
      }

      const u = rawUser as SessionUser

      const [profileRes, adminAccess] = await Promise.all([
        supabase
          .from('profiles')
          .select('id,owner_id,organisation_id,email,role,full_name,phone,status,created_at,joined_at')
          .eq('id', u.id)
          .maybeSingle(),
        resolvePlatformAdminAccess(u.id),
      ])

      if (!active) return

      let profileData = profileRes.data as StaffProfile | null
      let profileError = profileRes.error

      // Complete pending self-service organisation registration after email confirmation
      const pendingOrgName =
        typeof u.user_metadata?.pending_org_name === 'string' ? u.user_metadata.pending_org_name.trim() : ''
      if (!profileError && !profileData && pendingOrgName) {
        const pendingOrgType =
          typeof u.user_metadata?.pending_org_type === 'string'
            ? u.user_metadata.pending_org_type
            : 'Services'
        const pendingOwnerName =
          typeof u.user_metadata?.full_name === 'string' ? u.user_metadata.full_name : u.email || 'Owner'
        const regRes = await supabase.rpc('register_organisation_v2', {
          p_org_name: pendingOrgName,
          p_org_type: pendingOrgType,
          p_owner_name: pendingOwnerName,
          p_email: u.email || '',
        })
        if (!regRes.error) {
          const reloaded = await supabase
            .from('profiles')
            .select('id,owner_id,organisation_id,email,role,full_name,phone,status,created_at,joined_at')
            .eq('id', u.id)
            .maybeSingle()
          profileData = reloaded.data as StaffProfile | null
          profileError = reloaded.error
        }
      }

      if (!active) return

      const hasActiveAdmin = Boolean(adminAccess && adminAccess.status === 'active')
      const hasBlockedAdmin = Boolean(adminAccess && adminAccess.status !== 'active')

      if (profileError) {
        setUser(null)
        setProfile(null)
        setOrganisation(null)
        setPlatformAdmin(null)
        setAuthNotice(userFacingMessage('query-error', null, profileError))
        console.error('[Auth] Profile lookup error:', profileError)
        await supabase.auth.signOut()
        return
      }

      // Platform admin without an organisation workspace
      if (!profileData && hasActiveAdmin) {
        setUser(u)
        setProfile(null)
        setOrganisation(null)
        setPlatformAdmin(adminAccess)
        setAuthNotice('')
        return
      }

      if (!profileData && hasBlockedAdmin) {
        setUser(null)
        setProfile(null)
        setOrganisation(null)
        setPlatformAdmin(null)
        setAuthNotice('Your platform administrator access has been suspended or revoked.')
        await supabase.auth.signOut()
        return
      }

      const kind = classifyProfileError(profileError, profileData)
      if (kind === 'active' || kind === 'invited') {
        let orgRow: OrganisationRecord | null = null
        if (profileData?.organisation_id) {
          const { data: orgData } = await supabase
            .from('organisations')
            .select('*')
            .eq('id', profileData.organisation_id)
            .maybeSingle()
          orgRow = (orgData as OrganisationRecord) || null
        }
        if (!active) return
        setUser(u)
        setProfile(profileData)
        setOrganisation(orgRow)
        setPlatformAdmin(hasActiveAdmin ? adminAccess : null)
        setAuthNotice(kind === 'invited' ? userFacingMessage(kind, profileData, null) : '')
        return
      }

      setUser(null)
      setProfile(null)
      setOrganisation(null)
      setPlatformAdmin(null)
      setAuthNotice(userFacingMessage(kind, profileData, null))
      await supabase.auth.signOut()
    }

    supabase.auth.getSession().then(async ({ data }) => {
      await accept(data.session?.user)
      if (active) setBoot(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => {
      void accept(s?.user)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!user || !profile?.organisation_id) return
    supabase
      .from('business_settings')
      .select('*')
      .eq('organisation_id', profile.organisation_id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setSettings(data as BusinessSettings)
        } else if (organisation) {
          setSettings({
            ...blankSettings,
            organisation_id: organisation.id,
            business_name: organisation.name,
            organisation_type: organisation.organisation_type,
            logo_url: organisation.logo_url,
          })
        }
      })
  }, [user, profile?.organisation_id, organisation])

  useEffect(() => {
    if (loc.pathname.startsWith('/platform-admin')) {
      document.title = 'Swift Receipt · Platform Administration'
    } else if (loc.pathname.startsWith('/r/') || loc.pathname.startsWith('/public/')) {
      document.title = 'Swift Receipt · Verified Receipt'
    } else if (user && (settings.business_name || organisation?.name)) {
      document.title = `${settings.business_name || organisation?.name} · Swift Receipt`
    } else {
      document.title = 'Swift Receipt · Receipt Management Platform'
    }
  }, [loc.pathname, user, settings.business_name, organisation?.name])

  const logout = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setOrganisation(null)
    setPlatformAdmin(null)
  }

  const showToast = (message: string, type?: 'error') => {
    const id = Date.now()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000)
  }

  if (boot) {
    return (
      <div className="center-screen boot-screen">
        <SwiftLogo size={42} />
        <LoaderCircle className="spin" size={22} />
        <span>Loading Swift Receipt…</span>
      </div>
    )
  }

  const isActiveAdmin = Boolean(platformAdmin && platformAdmin.status === 'active')
  const hasOrg = Boolean(profile)
  const defaultAuthedHome = isActiveAdmin ? '/platform-admin' : '/dashboard'

  return (
    <>
      <Routes>
        <Route path="/r/:token" element={<PublicReceipt />} />
        <Route path="/public/:token" element={<PublicReceipt />} />

      <Route
        path="/"
        element={user ? <Navigate to={defaultAuthedHome} replace /> : <LandingPage />}
      />

      <Route
        path="/login"
        element={
          user ? (
            <Navigate to={defaultAuthedHome} replace />
          ) : (
            <Login notice={authNotice} onClearNotice={() => setAuthNotice('')} />
          )
        }
      />

      <Route
        path="/register"
        element={user ? <Navigate to={defaultAuthedHome} replace /> : <Register />}
      />

      <Route
        path="/platform-admin/*"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : isActiveAdmin ? (
            <PlatformAdmin admin={platformAdmin!} hasOrgWorkspace={hasOrg} onLogout={logout} />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />

      <Route
        path="/*"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : !profile ? (
            <Navigate to="/platform-admin" replace />
          ) : organisation?.status === 'suspended' ? (
            <SuspendedWorkspace
              organisation={organisation}
              supportEmail={supportEmail}
              isAdmin={isActiveAdmin}
              onLogout={logout}
            />
          ) : (
            <Shell
              email={user.email || ''}
              profile={profile}
              organisation={organisation}
              settings={settings}
              isAdmin={isActiveAdmin}
              menu={menu}
              setMenu={setMenu}
              logout={logout}
            >
              <Routes>
                <Route
                  index
                  element={
                    profile.status === 'invited' ? (
                      <Navigate to="/accept-invite" replace />
                    ) : (
                      <Dashboard settings={settings} organisation={organisation} />
                    )
                  }
                />
                <Route
                  path="dashboard"
                  element={
                    profile.status === 'invited' ? (
                      <Navigate to="/accept-invite" replace />
                    ) : (
                      <Dashboard settings={settings} organisation={organisation} />
                    )
                  }
                />
                <Route
                  path="accept-invite"
                  element={
                    profile.status === 'invited' ? (
                      <AcceptInvitation
                        profile={profile}
                        organisationName={organisation?.name || settings.business_name || 'your organisation'}
                        onAccepted={async () => {
                          const { data } = await supabase
                            .from('profiles')
                            .select('id,owner_id,organisation_id,email,role,full_name,phone,status,created_at,joined_at')
                            .eq('id', user.id)
                            .single()
                          if (data) setProfile(data as StaffProfile)
                        }}
                      />
                    ) : (
                      <Navigate to="/dashboard" replace />
                    )
                  }
                />
                <Route
                  path="team"
                  element={
                    profile.role === 'owner' && profile.organisation_id ? (
                      <Team
                        organisationId={profile.organisation_id}
                        organisationName={organisation?.name || settings.business_name || 'your organisation'}
                      />
                    ) : (
                      <Navigate to="/dashboard" replace />
                    )
                  }
                />
                <Route path="receipts" element={<History settings={settings} />} />
                <Route path="receipts/new" element={<Create settings={settings} organisation={organisation} />} />
                <Route path="receipts/:id" element={<Details settings={settings} />} />
                <Route
                  path="settings"
                  element={
                    profile.role === 'owner' ? (
                      <SettingsPage
                        settings={settings}
                        organisation={organisation}
                        onSave={(saved) => {
                          setSettings(saved)
                          if (organisation) {
                            setOrganisation({
                              ...organisation,
                              name: saved.business_name,
                              logo_url: saved.logo_url,
                              organisation_type: saved.organisation_type || organisation.organisation_type,
                            })
                          }
                        }}
                      />
                    ) : (
                      <Navigate to="/dashboard" replace />
                    )
                  }
                />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Shell>
          )
        }
      />
    </Routes>
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.type === 'error' ? ' error' : ''}`}>
          {t.type === 'error' ? <X size={16} /> : <Check size={16} />}
          {t.message}
        </div>
      ))}
    </div>
    </>
  )
}

function LandingPage() {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-nav">
          <Link to="/" className="landing-brand">
            <SwiftLogo size={32} />
            <div>
              <b>SwiftReceipts</b>
              <small>RECEIPT MANAGEMENT PLATFORM</small>
            </div>
          </Link>
          <nav className="landing-links">
            <Link to="/features" className="text-link">Features</Link>
            <Link to="/how-it-works" className="text-link">How it works</Link>
            <Link to="/about" className="text-link">About</Link>
            <Link to="/contact" className="text-link">Contact</Link>
          </nav>
          <div className="landing-nav-actions">
            <Link to="/login" className="button secondary">Sign in</Link>
            <Link to="/register" className="button primary">
              Get started <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      <main className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-badge">
            <ShieldCheck size={14} /> Built for multi-organisation financial clarity
          </div>
          <h1>Receipts Made Simple. Business Made Smarter.</h1>
          <p className="landing-sub">
            Create, manage, and share professional receipts for your organisation from one secure platform.
          </p>
          <div className="landing-cta">
            <Link to="/register" className="button primary">
              Create organisation workspace <ArrowRight size={16} />
            </Link>
            <Link to="/login" className="button secondary">
              Sign in to portal
            </Link>
          </div>
        </div>
        <div className="showcase-wrap">
          <div className="showcase-shell">
            <div className="showcase-bar">
              <div className="showcase-dots">
                <span>
                  <i /> Receipts · Activity
                </span>
              </div>
              <div className="showcase-tabs">
                <span className="showcase-tab active">Dashboard</span>
                <span className="showcase-tab">Receipts</span>
              </div>
            </div>
            <div className="showcase-grid">
              <div className="showcase-workspace">
                <div className="showcase-ws-head">
                  <div>
                    <b>Horizon Logistics</b>
                    <small>Workspace · Active</small>
                  </div>
                </div>
                <div className="showcase-metrics">
                  <div>
                    <small>Total receipts</small>
                    <strong>1,247</strong>
                  </div>
                  <div>
                    <small>Total value</small>
                    <strong>GH₵84,250.00</strong>
                  </div>
                  <div>
                    <small>Outstanding</small>
                    <strong>GH₵12,400.00</strong>
                  </div>
                </div>
                <div className="showcase-rows">
                  <div className="showcase-row">
                    <span>INV-2026-001</span>
                    <span>Customer payment</span>
                    <strong>GH₵1,250.00</strong>
                  </div>
                  <div className="showcase-row highlighted">
                    <span>INV-2026-002</span>
                    <span>Service completion</span>
                    <strong>GH₵3,400.00</strong>
                  </div>
                  <div className="showcase-row">
                    <span>INV-2026-003</span>
                    <span>Consulting fee</span>
                    <strong>GH₵875.00</strong>
                  </div>
                </div>
              </div>
              <div className="showcase-receipt">
                <div className="showcase-rec-top">
                  <div>
                    <h4>Receipt INV-2026-002</h4>
                    <small>Horizon Logistics · Paid</small>
                  </div>
                </div>
                <div className="showcase-rec-rows">
                  <div>
                    <span>Commercial deep cleaning</span>
                    <b>GH₵3,400.00</b>
                  </div>
                  <div>
                    <span>Amount paid</span>
                    <b>GH₵3,400.00</b>
                  </div>
                  <div>
                    <span>Payment method</span>
                    <b>Bank transfer</b>
                  </div>
                  <div>
                    <span>Customer</span>
                    <b>Accra Mall Holdings Ltd</b>
                  </div>
                </div>
                <div className="showcase-rec-total">
                  <span>Total</span>
                  <b>GH₵3,400.00</b>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <section className="landing-section">
        <div className="section-intro">
          <h2>Everything your organisation needs to manage receipts</h2>
          <p>
            Professional receipt generation, multi-organisation workspaces, and secure customer sharing — built for
            businesses that value financial clarity.
          </p>
        </div>
        <div className="cap-grid">
          <div className="cap-card">
            <div className="cap-icon">
              <FileCheck2 size={20} />
            </div>
            <h3>Professional receipt generation</h3>
            <p>
              Create branded A4 receipts with automatic numbering, balance tracking, and instant PDF export.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <Building2 size={20} />
            </div>
            <h3>Multi-organisation management</h3>
            <p>
              Run multiple organisations from one account with independent workspaces and isolated data.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <Share2 size={20} />
            </div>
            <h3>WhatsApp &amp; digital sharing</h3>
            <p>
              Share verified receipt links with customers via WhatsApp or email in seconds.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <Users size={20} />
            </div>
            <h3>Staff &amp; administrator management</h3>
            <p>
              Invite team members, assign roles, and control access to receipts and settings.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <ShieldCheck size={20} />
            </div>
            <h3>Custom organisation branding</h3>
            <p>
              Upload your logo, set your business details, and personalise every receipt issued.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <FileText size={20} />
            </div>
            <h3>Receipt history &amp; tracking</h3>
            <p>
              Search, filter, and track every receipt with full audit history and status indicators.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <Activity size={20} />
            </div>
            <h3>Business analytics &amp; reporting</h3>
            <p>
              View receipt volumes, outstanding balances, and financial trends for your organisation.
            </p>
          </div>
          <div className="cap-card">
            <div className="cap-icon">
              <LockKeyhole size={20} />
            </div>
            <h3>Secure organisational workspaces</h3>
            <p>
              Database-enforced isolation, role-based access, and revocable customer links.
            </p>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="section-intro">
          <h2>How SwiftReceipts works</h2>
          <p>Get your organisation up and running in three simple steps.</p>
        </div>
        <div className="steps-grid">
          <div className="step-card">
            <span className="step-num">01</span>
            <h3>Create your organisation</h3>
            <p>Register your business and set up your workspace with your details.</p>
          </div>
          <div className="step-card">
            <span className="step-num">02</span>
            <h3>Configure and invite staff</h3>
            <p>Add your branding, configure receipt settings, and invite your team.</p>
          </div>
          <div className="step-card">
            <span className="step-num">03</span>
            <h3>Generate and share receipts</h3>
            <p>Create professional receipts and share them with customers instantly.</p>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ borderTop: 'none' }}>
        <div className="security-band">
          <div className="security-inner">
            <div className="eyebrow" style={{ color: '#5eead4' }}>
              Built for trust and security
            </div>
            <h2>Your organisation’s data stays isolated and secure</h2>
            <p>
              Every organisation runs in its own database-enforced workspace with Row Level Security, staff role
              permissions, and revocable customer links.
            </p>
            <div className="security-grid">
              <div className="security-card">
                <ShieldCheck size={20} />
                <h3>Organisation isolation</h3>
                <p>Database-enforced separation between workspaces.</p>
              </div>
              <div className="security-card">
                <LockKeyhole size={20} />
                <h3>Role-based access</h3>
                <p>Staff and administrator permissions with clear boundaries.</p>
              </div>
              <div className="security-card">
                <Activity size={20} />
                <h3>Verified receipt links</h3>
                <p>Unguessable public tokens that can be revoked at any time.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ borderTop: 'none' }}>
        <div className="section-intro">
          <h2>Trusted by organisations of every kind</h2>
          <p>
            From small businesses to institutions, SwiftReceipts scales with your receipt management needs.
          </p>
        </div>
        <div className="audience-grid">
          <div className="audience-card">
            <h3>Small businesses</h3>
            <p>Simple receipt creation and tracking for growing teams.</p>
          </div>
          <div className="audience-card">
            <h3>Companies &amp; institutions</h3>
            <p>Multi-organisation workspaces with staff management.</p>
          </div>
          <div className="audience-card">
            <h3>Schools &amp; hospitals</h3>
            <p>Professional receipts for service-based organisations.</p>
          </div>
          <div className="audience-card">
            <h3>Service professionals</h3>
            <p>Branded receipts for consultants, cleaners, contractors.</p>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ borderTop: 'none', paddingBottom: 48 }}>
        <div className="section-intro" style={{ maxWidth: 'none', textAlign: 'center' }}>
          <h2>Ready to organise your receipts?</h2>
          <p style={{ margin: '0 auto 24px', maxWidth: '560px' }}>
            Join organisations that trust SwiftReceipts for their financial documentation.
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          <Link to="/register" className="button primary">
            Get started free <ArrowRight size={16} />
          </Link>
          <Link to="/login" className="button secondary">
            Sign in
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div>
            <div className="landing-brand" style={{ marginBottom: 10 }}>
              <SwiftLogo size={32} />
              <div>
                <b>SwiftReceipts</b>
                <small>RECEIPT MANAGEMENT PLATFORM</small>
              </div>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--sr-text-muted)', lineHeight: '1.6' }}>
              Receipts made simple. Business made smarter.
            </p>
          </div>
          <div className="landing-footer-links">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: '13px', color: 'var(--sr-text)' }}>Platform</b>
              <Link to="/features" style={{ color: 'inherit' }}>
                Features
              </Link>
              <Link to="/how-it-works" style={{ color: 'inherit' }}>
                How it works
              </Link>
              <Link to="/about" style={{ color: 'inherit' }}>
                About
              </Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: '13px', color: 'var(--sr-text)' }}>Company</b>
              <Link to="/contact" style={{ color: 'inherit' }}>
                Contact
              </Link>
              <Link to="#" style={{ color: 'inherit' }}>
                Privacy Policy
              </Link>
              <Link to="#" style={{ color: 'inherit' }}>
                Terms of Service
              </Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: '13px', color: 'var(--sr-text)' }}>Resources</b>
              <Link to="/login" style={{ color: 'inherit' }}>
                Sign in
              </Link>
              <Link to="/register" style={{ color: 'inherit' }}>
                Get started
              </Link>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--sr-text-muted)' }}>
            © {new Date().getFullYear()} SwiftReceipts. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

function SuspendedWorkspace({
  organisation,
  supportEmail,
  isAdmin,
  onLogout,
}: {
  organisation: OrganisationRecord
  supportEmail: string
  isAdmin: boolean
  onLogout: () => Promise<void>
}) {
  return (
    <main className="center-screen" style={{ padding: 24 }}>
      <div className="panel suspended-card">
        <div className="suspended-icon">
          <PauseCircle size={26} />
        </div>
        <div className="eyebrow">SWIFT RECEIPT · WORKSPACE SUSPENDED</div>
        <h1>{organisation.name} is currently suspended</h1>
        <p className="muted">
          Workspace operations such as creating, updating, or sharing receipts are temporarily disabled. All existing
          receipts, customer records, and team settings remain safely preserved.
        </p>
        {organisation.suspended_reason && (
          <div className="alert" style={{ textAlign: 'left' }}>
            <b>Reason:</b> {organisation.suspended_reason}
          </div>
        )}
        <p className="muted" style={{ fontSize: 13 }}>
          Contact Swift Receipt support at <b>{supportEmail}</b> to review and reactivate this organisation.
        </p>
        <div className="suspended-actions">
          {isAdmin && (
            <Link to="/platform-admin" className="button primary">
              Open Platform Admin
            </Link>
          )}
          <button className="button secondary" onClick={() => void onLogout()}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    </main>
  )
}

function AcceptInvitation({
  profile,
  organisationName,
  onAccepted,
}: {
  profile: StaffProfile
  organisationName: string
  onAccepted: () => Promise<void>
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    try {
      await manageStaff({ action: 'accept-invite' })
      await onAccepted()
      nav('/dashboard', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not activate this account.')
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <div className="login-panel">
        <div className="swift-login-brand">
          <SwiftLogo size={40} />
          <div>
            <b>Swift Receipt</b>
            <small>STAFF INVITATION</small>
          </div>
        </div>
        <p className="eyebrow">TEAM ONBOARDING · {organisationName.toUpperCase()}</p>
        <h1>Set your password</h1>
        <p className="muted">
          Create a secure password to join <b>{organisationName}</b> as {profile.full_name || profile.email}.
        </p>
        <form className="login-form" onSubmit={submit}>
          <label>
            Password
            <span className="password-input-wrap">
              <input
                required
                minLength={8}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                className="password-visibility"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          <label>
            Confirm password
            <span className="password-input-wrap">
              <input
                required
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Enter password again"
              />
              <button
                type="button"
                className="password-visibility"
                aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
                aria-pressed={showConfirm}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowConfirm((v) => !v)}
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && <div className="alert">{error}</div>}
          <button className="button primary wide" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Activate account
          </button>
        </form>
      </div>
      <div className="login-aside">
        <div className="aside-logo">
          <SwiftLogo size={32} />
          <span>SWIFT RECEIPT</span>
        </div>
        <div className="aside-note">
          <ShieldCheck size={20} />
          <p>Your account access is protected by Swift Receipt’s organisation security policies.</p>
        </div>
        <span className="aside-copy">Simple receipts. Financial clarity.</span>
      </div>
    </main>
  )
}

function Login({ notice, onClearNotice }: { notice: string; onClearNotice: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [forgot, setForgot] = useState(false)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    onClearNotice()
    if (!configured) {
      setError(configurationDiagnostic)
      setLoading(false)
      return
    }
    const result = forgot
      ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/login' })
      : await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (result.error) setError(result.error.message)
    else if (forgot) setError('Password reset link sent. Check your email.')
  }

  return (
    <main className="login-page">
      <div className="login-panel">
        <Link to="/" className="swift-login-brand">
          <SwiftLogo size={40} />
          <div>
            <b>Swift Receipt</b>
            <small>RECEIPT MANAGEMENT</small>
          </div>
        </Link>
        <p className="eyebrow">SWIFT RECEIPT · SECURE PORTAL</p>
        <h1>{forgot ? 'Reset your password' : 'Welcome back.'}</h1>
        <p className="muted">
          {forgot
            ? 'We’ll email you a secure password reset link.'
            : 'Sign in to manage your organisation receipts or platform workspace.'}
        </p>
        {notice && !forgot && <div className="alert">{notice}</div>}
        <form onSubmit={submit} className="login-form">
          <label>
            Email address
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </label>
          {!forgot && (
            <label>
              Password
              <span className="password-input-wrap">
                <input
                  ref={passwordRef}
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="password-visibility"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const start = passwordRef.current?.selectionStart
                    const end = passwordRef.current?.selectionEnd
                    setShowPassword((v) => !v)
                    requestAnimationFrame(() => {
                      passwordRef.current?.focus()
                      if (start !== null && start !== undefined && end !== null && end !== undefined) {
                        passwordRef.current?.setSelectionRange(start, end)
                      }
                    })
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
          )}
          {error && <div className="alert">{error}</div>}
          <button className="button primary wide" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : null}
            <span>{forgot ? 'Send reset link' : 'Sign in'}</span>
            <ArrowRight className="login-arrow" size={16} />
          </button>
        </form>
        <div className="auth-links-row">
          <button
            className="text-button"
            onClick={() => {
              setForgot(!forgot)
              setError('')
            }}
          >
            {forgot ? 'Back to sign in' : 'Forgot your password?'}
          </button>
          <Link to="/register" className="text-button">
            Register an organisation
          </Link>
        </div>
        <div className="login-foot">
          <LockKeyhole size={14} /> Protected multi-organisation access
        </div>
      </div>
      <div className="login-aside">
        <div className="aside-logo">
          <SwiftLogo size={32} />
          <span>SWIFT RECEIPT</span>
        </div>
        <div className="aside-note">
          <ShieldCheck size={20} />
          <p>Every organisation’s receipts, customer records, and team settings stay isolated and secure.</p>
        </div>
        <span className="aside-copy">Trust. Efficiency. Financial organisation.</span>
      </div>
    </main>
  )
}

function Register() {
  const [orgName, setOrgName] = useState('')
  const [orgType, setOrgType] = useState(ORG_TYPES[0])
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [registrationsOpen, setRegistrationsOpen] = useState(true)

  useEffect(() => {
    if (!configured) return
    supabase
      .from('platform_settings')
      .select('allow_new_registrations')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.allow_new_registrations === false) {
          setRegistrationsOpen(false)
        }
      })
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!registrationsOpen) {
      setError('New organisation registrations are currently paused.')
      return
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (!configured) {
      setError(configurationDiagnostic)
      return
    }

    setLoading(true)
    setError('')
    setNotice('')

    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${location.origin}/login`,
        data: {
          full_name: ownerName.trim(),
          pending_org_name: orgName.trim(),
          pending_org_type: orgType,
        },
      },
    })

    if (signUpErr) {
      setError(signUpErr.message)
      setLoading(false)
      return
    }

    const { error: regErr } = await supabase.rpc('register_organisation_v2', {
      p_org_name: orgName.trim(),
      p_org_type: orgType,
      p_owner_name: ownerName.trim(),
      p_email: email.trim().toLowerCase(),
    })

    if (regErr) {
      setError(regErr.message)
      setLoading(false)
      return
    }

    if (signUpData.session) {
      window.location.assign('/dashboard')
      return
    }

    setLoading(false)
    setNotice(
      'Account created! Check your email to confirm your address, then sign in to open your Swift Receipt workspace.'
    )
  }

  return (
    <main className="login-page">
      <div className="login-panel">
        <Link to="/" className="swift-login-brand">
          <SwiftLogo size={40} />
          <div>
            <b>Swift Receipt</b>
            <small>ORGANISATION SIGN UP</small>
          </div>
        </Link>
        <p className="eyebrow">GET STARTED · SWIFT RECEIPT</p>
        <h1>Create your workspace.</h1>
        <p className="muted">Set up your business on Swift Receipt in under a minute.</p>
        {!registrationsOpen && (
          <div className="alert">New organisation registrations are currently paused by platform administration.</div>
        )}
        {notice ? (
          <div className="success" style={{ marginTop: 22 }}>
            {notice}
            <div style={{ marginTop: 14 }}>
              <Link to="/login" className="button primary">
                Go to sign in
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="login-form">
            <label>
              Organisation name
              <input
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Horizon Logistics"
              />
            </label>
            <label>
              Organisation type
              <select value={orgType} onChange={(e) => setOrgType(e.target.value)}>
                {ORG_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Owner full name
              <input
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Kwame Boateng"
              />
            </label>
            <label>
              Work email address
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@company.com"
              />
            </label>
            <label>
              Password
              <span className="password-input-wrap">
                <input
                  required
                  minLength={8}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  className="password-visibility"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {error && <div className="alert">{error}</div>}
            <button className="button primary wide" disabled={loading || !registrationsOpen}>
              {loading ? <LoaderCircle size={16} className="spin" /> : null}
              <span>Create organisation</span>
              <ArrowRight className="login-arrow" size={16} />
            </button>
          </form>
        )}
        <div className="auth-links-row">
          <Link to="/login" className="text-button">
            Already have an account? Sign in
          </Link>
        </div>
        <div className="login-foot">
          <LockKeyhole size={14} /> Powered by Swift Receipt
        </div>
      </div>
      <div className="login-aside">
        <div className="aside-logo">
          <SwiftLogo size={32} />
          <span>SWIFT RECEIPT</span>
        </div>
        <div className="aside-note">
          <ShieldCheck size={20} />
          <p>Issue branded receipts, manage team members, and track balances from one clean dashboard.</p>
        </div>
        <span className="aside-copy">Built for reliability and financial clarity.</span>
      </div>
    </main>
  )
}

const fallbackNav = [
  ['Overview', '/dashboard', 'grid'],
  ['Create Receipt', '/receipts/new', 'plus'],
  ['All Receipts', '/receipts', 'list'],
  ['Customers', '/customers', 'users'],
  ['Staff Management', '/team', 'team'],
  ['Reports & Analytics', '/reports', 'activity'],
  ['Organisation Settings', '/settings', 'settings'],
  ['Help & Support', '/help', 'shield'],
]

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const C: Record<string, any> = {
    grid: LayoutDashboard,
    plus: FilePlus2,
    list: FileText,
    team: Users,
    settings: SettingsIcon,
  }
  const I = C[name] || FileText
  return <I size={size} strokeWidth={1.8} />
}

function Shell({
  email,
  profile,
  organisation,
  settings,
  isAdmin,
  menu,
  setMenu,
  logout,
  children,
}: {
  email: string
  profile: StaffProfile
  organisation: OrganisationRecord | null
  settings: BusinessSettings
  isAdmin: boolean
  menu: boolean
  setMenu: (v: boolean) => void
  logout: () => void
  children: React.ReactNode
}) {
  const loc = useLocation()
  const [accountOpen, setAccountOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const wasMenuOpen = useRef(false)

  useEffect(() => {
    if (menu) {
      sidebarRef.current?.querySelector<HTMLElement>('.nav-item')?.focus()
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setMenu(false)
      }
      window.addEventListener('keydown', onKey)
      wasMenuOpen.current = true
      return () => window.removeEventListener('keydown', onKey)
    }
    if (wasMenuOpen.current) menuButton.current?.focus()
    wasMenuOpen.current = false
  }, [menu, setMenu])

  const orgName = settings.business_name || organisation?.name || 'Workspace'
  const nav = fallbackNav.filter(([, path]) => profile.role === 'owner' || (path !== '/team' && path !== '/settings'))
  const title =
    fallbackNav.find(([, p]) => p === loc.pathname || (p === '/dashboard' && loc.pathname === '/'))?.[0] ||
    (loc.pathname.startsWith('/receipts/') ? 'Receipt details' : 'Workspace')

  return (
    <div className="app-shell">
      <aside ref={sidebarRef} className={`sidebar ${menu ? 'open' : ''}`}>
        <Link to="/dashboard" className="brand" onClick={() => setMenu(false)}>
          <div className="brand-mark">
            <BrandIcon settings={{ ...settings, business_name: orgName, logo_url: settings.logo_url || organisation?.logo_url }} />
          </div>
          <div>
            <b>{orgName}</b>
            <small>SWIFT RECEIPT</small>
          </div>
        </Link>
        <div className="side-label">WORKSPACE</div>
        <nav id="primary-navigation">
          {nav.map(([navTitle, path, icon]) => {
            const active =
              (path === '/dashboard' && (loc.pathname === '/' || loc.pathname === '/dashboard')) ||
              loc.pathname === path ||
              (path === '/receipts' && loc.pathname.startsWith('/receipts') && loc.pathname !== '/receipts/new')
            return (
              <Link key={path} onClick={() => setMenu(false)} className={`nav-item ${active ? 'active' : ''}`} to={path}>
                <Icon name={icon} />
                <span>{navTitle}</span>
                {navTitle === 'Create Receipt' && <span className="nav-add">+</span>}
              </Link>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          {isAdmin && (
            <Link to="/platform-admin" className="pa-switch-link" onClick={() => setMenu(false)}>
              <ShieldCheck size={15} />
              <span>Platform Admin</span>
              <ArrowRight size={14} />
            </Link>
          )}
          <div className="user-card">
            <div className="avatar">{email[0]?.toUpperCase() || 'U'}</div>
            <div className="user-meta">
              <b>{profile.role === 'owner' ? 'Workspace owner' : 'Staff member'}</b>
              <small>{email}</small>
            </div>
            <button className="icon-btn logout" aria-label="Log out" onClick={logout}>
              <LogOut size={16} />
            </button>
          </div>
          <div className="side-secure">
            <ShieldCheck size={15} /> Isolated workspace
          </div>
        </div>
      </aside>
      {menu && <div className="mobile-scrim" onClick={() => setMenu(false)} />}
      <div className="main-column">
        <header className="topbar">
          <button
            ref={menuButton}
            className="mobile-menu icon-btn"
            onClick={() => setMenu(!menu)}
            aria-label="Open navigation menu"
            aria-expanded={menu}
            aria-controls="primary-navigation"
          >
            {menu ? <X /> : <Menu />}
          </button>
          <div className="crumb">
            <span>{orgName}</span>
            <span className="slash">/</span>
            <b>{title}</b>
          </div>
          <div className="top-right">
            <span className="secure-tag">
              <span /> Swift Receipt
            </span>
            <div className="account-wrap">
              <button
                className="avatar small-avatar account-trigger"
                aria-label="Open account menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
              >
                {email[0]?.toUpperCase() || 'U'}
              </button>
              {accountOpen && (
                <div className="account-menu">
                  <b>{profile.role === 'owner' ? 'Business owner' : 'Staff member'}</b>
                  <span>{email}</span>
                  <button onClick={logout}>
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}

function PageHead({
  kicker,
  title,
  subtitle,
  action,
}: {
  kicker: string
  title: string
  subtitle: string
  action?: React.ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{kicker}</div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

async function getReceipts() {
  return supabase.from('receipts').select('*').order('created_at', { ascending: false })
}

function Dashboard({
  settings,
  organisation,
}: {
  settings: BusinessSettings
  organisation: OrganisationRecord | null
}) {
  const [rows, setRows] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getReceipts().then(({ data, error }) => {
      if (error) setError(error.message)
      setRows((data || []) as Receipt[])
      setLoading(false)
    })
  }, [])

  const totals = useMemo(
    () =>
      rows.reduce(
        (a, r) => ({
          total: a.total + Number(r.total_amount),
          paid: a.paid + Number(r.amount_paid),
          due: a.due + Number(r.outstanding_balance),
        }),
        { total: 0, paid: 0, due: 0 }
      ),
    [rows]
  )

  return (
    <>
      <PageHead
        kicker={(settings.business_name || organisation?.name || 'OVERVIEW').toUpperCase()}
        title="Overview"
        subtitle="A clear summary of your organisation's service receipts and payments."
        action={
          <Link className="button primary" to="/receipts/new">
            <Plus size={17} /> Create receipt
          </Link>
        }
      />
      {error && <div className="alert">{error}</div>}
      <div className="pa-stat-grid pa-stat-grid-4">
        <div className="stat-card">
          <span className="stat-label">Total receipts</span>
          <strong>{rows.length}</strong>
          <small>All receipts issued</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total value recorded</span>
          <strong>{money(totals.total)}</strong>
          <small>Service value across all receipts</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Amount paid</span>
          <strong className="good">{money(totals.paid)}</strong>
          <small>Payments received</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Outstanding balance</span>
          <strong>{money(totals.due)}</strong>
          <small>Remaining balance due</small>
        </div>
      </div>
      <section className="panel recent-panel">
        <div className="panel-head">
          <div>
            <h2>Recent receipts</h2>
            <p>Keep track of your latest customer transactions.</p>
          </div>
          <Link to="/receipts" className="subtle-link">
            View all <ArrowRight size={15} />
          </Link>
        </div>
        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading receipts…
          </div>
        ) : rows.length ? (
          <ReceiptTable rows={rows.slice(0, 5)} settings={settings} />
        ) : (
          <Empty
            icon={<FileText />}
            title="No receipts yet"
            body="Create your first receipt to start keeping track of your customer transactions."
            action={
              <Link className="button primary" to="/receipts/new">
                <Plus size={16} /> Create receipt
              </Link>
            }
          />
        )}
      </section>
    </>
  )
}

function Status({ status }: { status: string }) {
  return (
    <span className={`status status-${status === 'Paid' ? 'paid' : status === 'Unpaid' ? 'unpaid' : 'partial'}`}>
      <span />
      {status}
    </span>
  )
}

function ReceiptTable({ rows, settings }: { rows: Receipt[]; settings: BusinessSettings }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Receipt</th>
            <th>Customer</th>
            <th>Service</th>
            <th>Date</th>
            <th>Amount</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link className="receipt-id" to={`/receipts/${r.id}`}>
                  {r.receipt_number}
                </Link>
              </td>
              <td>
                <b>{r.customer_name}</b>
                <small>{r.customer_phone || '—'}</small>
              </td>
              <td>{r.service_type}</td>
              <td>{new Date(r.created_at).toLocaleDateString('en-GB')}</td>
              <td className="amount">{money(Number(r.total_amount))}</td>
              <td>
                <Status status={r.payment_status} />
              </td>
              <td>
                <div className="row-actions">
                  <Link title="View receipt" aria-label={`View ${r.receipt_number}`} className="icon-btn" to={`/receipts/${r.id}`}>
                    <ArrowRight size={16} />
                  </Link>
                  <button
                    title="Download PDF"
                    aria-label={`Download ${r.receipt_number} as PDF`}
                    className="icon-btn"
                    onClick={() => void makePdf(r, settings)}
                  >
                    <ArrowDownToLine size={16} />
                  </button>
                  <button
                    title="Share on WhatsApp"
                    aria-label={`Share ${r.receipt_number} on WhatsApp`}
                    className="icon-btn"
                    onClick={() => {
                      const target = getReceiptUrl(r.public_token)
                      if (!r.is_public) {
                        window.alert('Enable the customer receipt link before sharing.')
                        return
                      }
                      if (!target.publicReady || !target.url) {
                        window.alert(target.reason || 'Set VITE_APP_URL to the deployed HTTPS app address first.')
                        return
                      }
                      window.open(whatsapp(r, target.url, settings), '_blank', 'noopener,noreferrer')
                    }}
                  >
                    <Share2 size={16} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode
  title: string
  body: string
  action?: React.ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  )
}

function History({ settings }: { settings: BusinessSettings }) {
  const [rows, setRows] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [range, setRange] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)

  useEffect(() => {
    getReceipts().then(({ data, error }) => {
      if (error) setError(error.message)
      setRows((data || []) as Receipt[])
      setLoading(false)
    })
  }, [])

  const filtered = useMemo(
    () =>
      rows
        .filter((r) => {
          const q = query.toLowerCase()
          const match = !q || [r.receipt_number, r.customer_name, r.customer_phone || ''].some((v) => v.toLowerCase().includes(q))
          const sm = status === 'All statuses' || r.payment_status === status
          const age = Date.now() - new Date(r.created_at).getTime()
          const rm = range === 'all' || (range === '30' && age < 30 * 864e5) || (range === '90' && age < 90 * 864e5)
          return match && sm && rm
        })
        .sort((a, b) => (sort === 'newest' ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at))),
    [rows, query, status, range, sort]
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 10))

  return (
    <>
      <PageHead
        kicker="RECEIPT MANAGEMENT"
        title="All receipts"
        subtitle="Search, filter, and manage your service records."
        action={
          <Link className="button primary" to="/receipts/new">
            <Plus size={17} /> New receipt
          </Link>
        }
      />
      {error && <div className="alert">Could not load receipts: {error}</div>}
      <section className="panel history-panel">
        <div className="filters">
          <div className="searchbox">
            <Search size={17} />
            <input
              placeholder="Search receipt, customer or phone…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>All statuses</option>
            <option>Paid</option>
            <option>Partially Paid</option>
            <option>Unpaid</option>
          </select>
          <select value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="all">Any date</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <div className="filter-count">
            <Filter size={15} />
            {filtered.length} records
          </div>
        </div>
        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading receipts…
          </div>
        ) : error ? null : filtered.length ? (
          <>
            <ReceiptTable rows={filtered.slice((page - 1) * 10, page * 10)} settings={settings} />
            <div className="pagination">
              <span>
                Showing {Math.min((page - 1) * 10 + 1, filtered.length)}–{Math.min(page * 10, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div>
                <button className="button secondary small" disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <button className="button secondary small" disabled={page === pages} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <Empty
            icon={<Search />}
            title={rows.length ? 'No matching receipts' : 'No receipts yet'}
            body={rows.length ? 'Try adjusting your search or filters.' : 'Create a receipt to see it appear here.'}
            action={
              !rows.length ? (
                <Link className="button primary" to="/receipts/new">
                  <Plus size={16} /> Create receipt
                </Link>
              ) : undefined
            }
          />
        )}
      </section>
    </>
  )
}

function Create({
  settings,
  organisation,
}: {
  settings: BusinessSettings
  organisation: OrganisationRecord | null
}) {
  const isCleaningOrg =
    isBaidenCleansSettings(settings) ||
    (organisation?.organisation_type || settings.organisation_type || '').toLowerCase().includes('clean')
  const serviceOptions = isCleaningOrg ? CLEANING_SERVICES : GENERAL_SERVICES

  const nav = useNavigate()
  const [step, setStep] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [custom, setCustom] = useState(false)
  const [data, setData] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    customer_address: '',
    service_type: serviceOptions[0],
    service_description: '',
    service_location: '',
    service_date: '',
    total_amount: '',
    amount_paid: '0',
    payment_method: 'Cash',
    payment_date: new Date().toISOString().slice(0, 10),
    additional_notes: '',
  })

  const set = (k: keyof typeof data, v: string) => setData((o) => ({ ...o, [k]: v }))
  const total = Number(data.total_amount) || 0
  const paid = Number(data.amount_paid) || 0
  const balance = total - paid
  const ok1 = data.customer_name.trim()
  const ok2 = data.service_description.trim() && data.service_type
  const ok3 = total > 0 && paid >= 0 && paid <= total

  async function save() {
    setBusy(true)
    setError('')
    const { data: row, error } = await supabase
      .from('receipts')
      .insert({
        ...data,
        organisation_id: organisation?.id || settings.organisation_id || null,
        total_amount: total,
        amount_paid: paid,
        customer_phone: data.customer_phone || null,
        customer_email: data.customer_email || null,
        customer_address: data.customer_address || null,
        service_location: data.service_location || null,
        service_date: data.service_date || null,
        payment_date: data.payment_date || null,
        additional_notes: data.additional_notes || null,
      })
      .select()
      .single()
    setBusy(false)
    if (error) {
      setError(error.message)
      return
    }
    nav(`/receipts/${row.id}`)
  }

  const orgName = settings.business_name || organisation?.name || 'Swift Receipt'

  return (
    <>
      <PageHead
        kicker="NEW RECEIPT"
        title="Create a receipt"
        subtitle="Add customer and service details, then review before issuing."
        action={
          <Link className="button secondary" to="/receipts">
            <ArrowLeft size={16} /> Back to receipts
          </Link>
        }
      />
        <div className="create-studio">
        <div className="form-main">
          <div className="stepper">
            <div className={`step ${step === 1 ? 'current' : step > 1 ? 'done' : ''}`}>
              <span>{step > 1 ? <Check size={15} /> : 1}</span>
              <div>
                <b>Customer &amp; service</b>
                <small>Who and what the receipt is for</small>
              </div>
            </div>
            <div className="step-line" />
            <div className={`step ${step === 2 ? 'current' : ''}`}>
              <span>2</span>
              <div>
                <b>Payment &amp; review</b>
                <small>Amounts and confirmation</small>
              </div>
            </div>
          </div>
          {error && <div className="alert">{error}</div>}
          {step === 1 ? (
            <div className="panel form-panel">
              <section className="form-section">
                <div className="section-title">
                  <span>01</span>
                  <div>
                    <h2>Customer information</h2>
                    <p>Who received your service?</p>
                  </div>
                </div>
                <div className="field-grid">
                  <label className="full">
                    Customer full name <em>Required</em>
                    <input
                      value={data.customer_name}
                      onChange={(e) => set('customer_name', e.target.value)}
                      placeholder="e.g. Ama Mensah"
                    />
                  </label>
                  <label>
                    Phone number
                    <input
                      type="tel"
                      value={data.customer_phone}
                      onChange={(e) => set('customer_phone', e.target.value)}
                      placeholder="+233 24 000 0000"
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      type="email"
                      value={data.customer_email}
                      onChange={(e) => set('customer_email', e.target.value)}
                      placeholder="customer@email.com"
                    />
                  </label>
                  <label className="full">
                    Customer address <small>Optional</small>
                    <input
                      value={data.customer_address}
                      onChange={(e) => set('customer_address', e.target.value)}
                      placeholder="Street, area, city"
                    />
                  </label>
                </div>
              </section>
              <section className="form-section">
                <div className="section-title">
                  <span>02</span>
                  <div>
                    <h2>Service information</h2>
                    <p>Describe the work completed.</p>
                  </div>
                </div>
                <div className="field-grid">
                  <label>
                    Service type
                    <select
                      value={custom ? 'Other' : data.service_type}
                      onChange={(e) => {
                        setCustom(e.target.value === 'Other')
                        set('service_type', e.target.value)
                      }}
                    >
                      {serviceOptions.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  {custom && (
                    <label>
                      Custom service name
                      <input
                        value={data.service_type === 'Other' ? '' : data.service_type}
                        onChange={(e) => set('service_type', e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    Service date
                    <input type="date" value={data.service_date} onChange={(e) => set('service_date', e.target.value)} />
                  </label>
                  <label className="full">
                    Service description
                    <textarea
                      rows={3}
                      value={data.service_description}
                      onChange={(e) => set('service_description', e.target.value)}
                      placeholder="Briefly describe the service provided"
                    />
                  </label>
                  <label className="full">
                    Service location
                    <input
                      value={data.service_location}
                      onChange={(e) => set('service_location', e.target.value)}
                      placeholder="Location where service was performed"
                    />
                  </label>
                </div>
              </section>
              <div className="form-footer">
                <span>Details are saved securely to {orgName}’s workspace.</span>
                <button
                  className="button primary"
                  disabled={!ok1 || !ok2}
                  onClick={() => {
                    setStep(2)
                    window.scrollTo(0, 0)
                  }}
                >
                  Continue to payment <ArrowRight size={16} />
                </button>
              </div>
            </div>
          ) : (
            <div className="panel form-panel">
              <section className="form-section">
                <div className="section-title">
                  <span>03</span>
                  <div>
                    <h2>Payment information</h2>
                    <p>Enter the service amount and any payment received.</p>
                  </div>
                </div>
                <div className="field-grid">
                  <label>
                    Total service amount <em>GHS</em>
                    <div className="money-field">
                      <span>GH₵</span>
                      <input
                        min="0.01"
                        step="0.01"
                        type="number"
                        value={data.total_amount}
                        onChange={(e) => set('total_amount', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                  </label>
                  <label>
                    Amount paid <em>GHS</em>
                    <div className="money-field">
                      <span>GH₵</span>
                      <input
                        min="0"
                        step="0.01"
                        max={data.total_amount}
                        type="number"
                        value={data.amount_paid}
                        onChange={(e) => set('amount_paid', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                  </label>
                  <label>
                    Payment method
                    <select value={data.payment_method} onChange={(e) => set('payment_method', e.target.value)}>
                      {['Cash', 'Mobile Money', 'Bank Transfer', 'Other'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Payment date
                    <input type="date" value={data.payment_date} onChange={(e) => set('payment_date', e.target.value)} />
                  </label>
                  <label className="full">
                    Additional notes <small>Optional</small>
                    <textarea
                      rows={2}
                      value={data.additional_notes}
                      onChange={(e) => set('additional_notes', e.target.value)}
                      placeholder="Anything else to include on the receipt"
                    />
                  </label>
                </div>
              </section>
              <div className="summary-box">
                <div className="summary-top">
                  <div>
                    <small>PAYMENT STATUS</small>
                    <Status status={total ? statusFor(total, paid) : 'Unpaid'} />
                  </div>
                  <div>
                    <small>OUTSTANDING BALANCE</small>
                    <strong>{money(balance >= 0 ? balance : 0)}</strong>
                  </div>
                </div>
                <div className="summary-bottom">
                  <span>Customer</span>
                  <b>{data.customer_name}</b>
                  <span>Service</span>
                  <b>{data.service_type}</b>
                </div>
              </div>
              <article className="receipt-preview">
                <div className="receipt-preview-head">
                  <BrandIcon settings={{ ...settings, business_name: orgName, logo_url: settings.logo_url || organisation?.logo_url }} />
                  <div>
                    <b>{orgName}</b>
                    <small>RECEIPT PREVIEW</small>
                  </div>
                  <strong>{money(total)}</strong>
                </div>
                <div className="receipt-preview-body">
                  <div className="receipt-preview-row">
                    <span className="receipt-preview-label">Receipt number</span>
                    <span className="receipt-preview-value">INV-2026-0001</span>
                  </div>
                  <div className="receipt-preview-row">
                    <span className="receipt-preview-label">Customer</span>
                    <span className="receipt-preview-value">{data.customer_name || 'Customer name'}</span>
                  </div>
                  <div className="receipt-preview-row">
                    <span className="receipt-preview-label">Service</span>
                    <span className="receipt-preview-value">{data.service_type}</span>
                  </div>
                  <div className="receipt-preview-row">
                    <span className="receipt-preview-label">Description</span>
                    <span className="receipt-preview-value">{data.service_description || 'Service description'}</span>
                  </div>
                  <div className="receipt-preview-row">
                    <span className="receipt-preview-label">Amount paid</span>
                    <span className="receipt-preview-value">{money(paid)}</span>
                  </div>
                  <div className="receipt-preview-row receipt-preview-row-balance">
                    <span className="receipt-preview-label">Balance due</span>
                    <span className="receipt-preview-value">{money(balance >= 0 ? balance : 0)}</span>
                  </div>
                </div>
                <div className="receipt-preview-foot">
                  <span className="receipt-preview-small">Payment method: {data.payment_method}</span>
                  <span className="receipt-preview-small">Status: {total ? statusFor(total, paid) : 'Unpaid'}</span>
                </div>
              </article>
              <div className="form-footer">
                <button className="button secondary" onClick={() => setStep(1)}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button className="button primary" disabled={!ok3 || busy} onClick={save}>
                  {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />} Issue receipt
                </button>
              </div>
            </div>
          )}
        </div>
        <aside className="form-aside">
          <div className="aside-card">
            <div className="aside-card-icon">
              <ShieldCheck size={19} />
            </div>
            <h3>Private by default</h3>
            <p>Receipts are visible only inside your workspace. You can enable a secure customer link after issuing.</p>
          </div>
          <div className="aside-card">
            <div className="aside-card-icon muted-icon">
              <Sparkles size={19} />
            </div>
            <h3>Ready to share</h3>
            <p>After creation, share the receipt through WhatsApp or download and print the A4 PDF.</p>
          </div>
          <div className="aside-tip">
            <b>Quick tip</b>
            <p>Include a clear service description so your customer has a useful record of the work.</p>
          </div>
        </aside>
      </div>
    </>
  )
}

function Details({ settings }: { settings: BusinessSettings }) {
  const { id } = useParams()
  const [r, setR] = useState<Receipt | null>(null)
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preparingPdf, setPreparingPdf] = useState(false)
  const [showSharePanel, setShowSharePanel] = useState(false)

  useEffect(() => {
    let active = true
    supabase
      .from('receipts')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setError('Could not load this receipt. Please refresh and try again.')
        else setR(data as Receipt)
      })
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (!r) return
    let active = true
    setPdfFile(null)
    setPreparingPdf(true)
    createReceiptPdfFile(r, settings)
      .then((file) => {
        if (active) setPdfFile(file)
      })
      .catch(() => {
        if (active) setError('The PDF could not be prepared. Use Download PDF to try again.')
      })
      .finally(() => {
        if (active) setPreparingPdf(false)
      })
    return () => {
      active = false
    }
  }, [r, settings])

  async function setPublicAccess(enabled: boolean) {
    if (!r) return
    setBusy(true)
    setError('')
    setNotice('')
    const token = r.public_token || generatePublicToken()
    const { data, error } = await supabase
      .from('receipts')
      .update({ is_public: enabled, public_token: token })
      .eq('id', r.id)
      .select()
      .single()
    setBusy(false)
    if (error) {
      setError(
        enabled ? 'Could not enable the customer link. Please try again.' : 'Could not revoke the customer link. Please try again.'
      )
      return
    }
    setR(data as Receipt)
    setNotice(enabled ? 'Customer link is active.' : 'Customer link access was revoked.')
  }

  async function copyLink() {
    if (!r?.is_public) return
    const target = getReceiptUrl(r.public_token)
    if (!target.url || !target.publicReady) {
      setNotice(target.reason || 'A production HTTPS address is required for customer links.')
      return
    }
    try {
      await navigator.clipboard.writeText(target.url)
      setCopied(true)
      setNotice('Receipt link copied.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setNotice('Copy the receipt address from the link field above.')
    }
  }

  function shareLink() {
    if (!r?.is_public) {
      setNotice('Enable the customer link before sharing it.')
      return
    }
    const target = getReceiptUrl(r.public_token)
    if (!target.url || !target.publicReady) {
      setNotice(target.reason || 'A production HTTPS address is required for customer links.')
      return
    }
    window.open(whatsapp(r, target.url, settings), '_blank', 'noopener,noreferrer')
    setNotice('WhatsApp opened with the receipt link. Review the message and send it when ready.')
  }

  function shareReceipt() {
    if (!r) return
    if (!pdfFile) {
      setNotice(preparingPdf ? 'Preparing the receipt PDF. Please try again in a moment.' : 'The PDF is not ready yet. Please try again.')
      return
    }
    const target = getReceiptUrl(r.public_token)
    const publicUrl = r.is_public && target.publicReady ? target.url : null
    const shareText = whatsappMessage(r, publicUrl, settings)
    const orgName = settings.business_name || 'Swift Receipt'
    try {
      if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] })) {
        const sharePromise = navigator.share({
          files: [pdfFile],
          title: `${orgName} receipt ${r.receipt_number}`,
          text: shareText,
        })
        setNotice('Choose an available app, then confirm sending the receipt PDF.')
        void sharePromise
          .then(() => setNotice('The share sheet closed. Check the selected app to confirm the receipt was sent.'))
          .catch((e) => {
            if (e instanceof DOMException && e.name === 'AbortError') setNotice('Sharing cancelled.')
            else setError('The device share sheet could not be opened. Use the sharing options or download the PDF.')
          })
        return
      }
    } catch {
      setError('The device share sheet could not be opened. Use the sharing options or download the PDF.')
      return
    }
    setShowSharePanel(true)
  }

  function openWhatsApp() {
    if (!r) return
    const target = getReceiptUrl(r.public_token)
    if (!r.is_public || !target.publicReady || !target.url) {
      setNotice(target.reason || 'Enable the public receipt link before sharing it.')
      return
    }
    window.open(whatsapp(r, target.url, settings), '_blank', 'noopener,noreferrer')
    setShowSharePanel(false)
    setNotice('WhatsApp opened with a prepared message. Review it and send when ready. Attach the downloaded PDF manually if needed.')
  }

  function openEmail() {
    if (!r) return
    const target = getReceiptUrl(r.public_token)
    if (!r.is_public || !target.publicReady || !target.url) {
      setNotice(target.reason || 'Enable the public receipt link before sharing it.')
      return
    }
    const orgName = settings.business_name || 'Swift Receipt'
    const recipient = encodeURIComponent(r.customer_email || '')
    const subject = encodeURIComponent(`${orgName} receipt ${r.receipt_number}`)
    const body = encodeURIComponent(
      whatsappMessage(r, target.url, settings) + '\n\nAttach the downloaded receipt PDF if you would also like to send the document.'
    )
    window.location.href = `mailto:${recipient}?subject=${subject}&body=${body}`
    setShowSharePanel(false)
    setNotice('Your email app opened with the customer address and receipt details. Attach the downloaded PDF if needed, then send it yourself.')
  }

  if (error && !r) {
    return (
      <>
        <Link to="/receipts" className="back-link">
          <ArrowLeft size={15} /> All receipts
        </Link>
        <div className="alert">{error}</div>
      </>
    )
  }
  if (!r) {
    return (
      <div className="loading-row">
        <LoaderCircle className="spin" /> Loading receipt…
      </div>
    )
  }
  const link = getReceiptUrl(r.public_token)
  return (
    <>
      <Link to="/receipts" className="back-link">
        <ArrowLeft size={15} /> All receipts
      </Link>
      <PageHead
        kicker={r.receipt_number}
        title={r.customer_name}
        subtitle={`Issued ${new Date(r.created_at).toLocaleDateString('en-GB')} · ${r.service_type}${
          r.created_by_name ? ` · Created by ${r.created_by_name}` : ''
        }`}
        action={
          <div className="actions-wrap">
            <button
              className="button secondary"
              onClick={async () => {
                try {
                  await makePdf(r, settings)
                } catch {
                  setError('Could not generate the PDF. Please try again.')
                }
              }}
            >
              <ArrowDownToLine size={16} /> Download PDF
            </button>
            <button className="button secondary" onClick={() => window.print()}>
              <Activity size={16} /> Print
            </button>
            <button className="button primary" onClick={shareReceipt} disabled={preparingPdf}>
              {preparingPdf ? <LoaderCircle className="spin" size={16} /> : <Share2 size={16} />} Share receipt
            </button>
          </div>
        }
      />
      {(error || notice) && <div className={error ? 'alert' : 'success'}>{error || notice}</div>}
      <div className="detail-layout">
        <section className="detail-receipt">
          <PublicDocument r={r} settings={settings} />
        </section>
        <aside className="panel public-panel">
          <div className="public-icon">
            <Share2 size={19} />
          </div>
          <h3>Customer viewing link</h3>
          {!r.is_public ? (
            <>
              <div className="public-status">
                <span className="dot" /> Private by default
              </div>
              <p>This receipt is currently private. Enable a secure customer link to share it.</p>
              <button className="button primary wide" onClick={() => void setPublicAccess(true)} disabled={busy}>
                {busy ? <LoaderCircle className="spin" size={16} /> : null}Enable customer link
              </button>
            </>
          ) : (
            <>
              <div className="public-status">
                <span className="dot active-dot" /> Public link active
              </div>
              {link.publicReady && link.url ? (
                <div className="copy-field">
                  <span>{link.url}</span>
                </div>
              ) : (
                <p className="share-url-notice">
                  {link.reason || 'Configure a production HTTPS URL before sharing with customers.'}
                  {link.url && (
                    <>
                      <br />
                      <a href={link.url} target="_blank" rel="noreferrer">
                        Open local preview on this device
                      </a>
                    </>
                  )}
                </p>
              )}
              <div className="link-management-actions">
                {link.publicReady && link.url && (
                  <>
                    <button className="button secondary" onClick={() => void copyLink()}>
                      {copied ? <Check size={16} /> : <Clipboard size={16} />} {copied ? 'Copied' : 'Copy link'}
                    </button>
                    <button className="button primary" onClick={shareLink}>
                      <Share2 size={16} /> Share via WhatsApp
                    </button>
                  </>
                )}
                <button className="button secondary wide" onClick={() => void setPublicAccess(false)} disabled={busy}>
                  {busy ? <LoaderCircle className="spin" size={16} /> : <LockKeyhole size={16} />} Revoke access
                </button>
              </div>
            </>
          )}
          <div className="public-hint">
            <LockKeyhole size={14} /> Access can be revoked at any time.
          </div>
          <div className="pdf-share-option">
            <h4>Share PDF document</h4>
            <p>
              {preparingPdf
                ? 'Preparing the PDF…'
                : 'Share the receipt file using your device, or download it and attach it manually.'}
            </p>
            <button className="button secondary wide" onClick={shareReceipt} disabled={preparingPdf}>
              {preparingPdf ? <LoaderCircle className="spin" size={16} /> : <Share2 size={16} />} Share PDF
            </button>
          </div>
        </aside>
      </div>
      {showSharePanel && (
        <ShareFallbackPanel
          receipt={r}
          pdfFile={pdfFile}
          link={r.is_public && link.publicReady ? link.url : null}
          onClose={() => setShowSharePanel(false)}
          onWhatsApp={openWhatsApp}
          onEmail={openEmail}
          onCopy={copyLink}
          onNotice={setNotice}
        />
      )}
    </>
  )
}

function ShareFallbackPanel({
  receipt,
  pdfFile,
  link,
  onClose,
  onWhatsApp,
  onEmail,
  onCopy,
  onNotice,
}: {
  receipt: Receipt
  pdfFile: File | null
  link: string | null
  onClose: () => void
  onWhatsApp: () => void
  onEmail: () => void
  onCopy: () => void
  onNotice: (message: string) => void
}) {
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('keydown', close)
      previouslyFocused?.focus()
    }
  }, [onClose])

  return (
    <div className="share-dialog-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="share-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)'))
            const first = items[0]
            const last = items[items.length - 1]
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault()
              last?.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault()
              first?.focus()
            }
          }
        }}
      >
        <div className="share-dialog-head">
          <div>
            <small>RECEIPT SHARING</small>
            <h2 id="share-dialog-title">Share receipt</h2>
            <p>
              {receipt.receipt_number} · {receipt.customer_name}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close sharing options">
            <X size={19} />
          </button>
        </div>
        {link ? (
          <p className="share-dialog-intro">
            Choose how to share the secure receipt link. Attach the downloaded PDF yourself if you want to send the
            document too.
          </p>
        ) : (
          <p className="share-dialog-intro">
            No public customer link is available. Enable one from Customer viewing link. You can still download or print
            the receipt.
          </p>
        )}
        <div className="share-dialog-actions">
          <button className="button secondary" onClick={onWhatsApp} disabled={!link}>
            <Share2 size={17} /> WhatsApp
          </button>
          <button className="button secondary" onClick={onEmail} disabled={!link}>
            <Activity size={17} /> Email
          </button>
          <button
            className="button secondary"
            onClick={() => {
              void onCopy()
              if (link) onClose()
            }}
            disabled={!link}
          >
            <Clipboard size={17} /> Copy receipt link
          </button>
          <button
            className="button secondary"
            onClick={() => {
              if (pdfFile) downloadReceiptPdf(pdfFile)
              else onNotice('The PDF is still being prepared. Try again in a moment.')
            }}
            disabled={!pdfFile}
          >
            <ArrowDownToLine size={17} /> Download PDF
          </button>
          <button
            className="button secondary"
            onClick={() => {
              onClose()
              window.print()
            }}
          >
            <Activity size={17} /> Print receipt
          </button>
        </div>
        <p className="share-dialog-foot">
          Messages are prepared for you to review. WhatsApp and email do not attach the PDF automatically.
        </p>
      </section>
    </div>
  )
}

function PublicReceipt() {
  const { token } = useParams()
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [publicSettings, setPublicSettings] = useState<BusinessSettings>(blankSettings)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      const bundle = await supabase.rpc('get_public_receipt_bundle', { p_token: token })
      if (!active) return
      if (!bundle.error && bundle.data) {
        const payload = bundle.data as { receipt?: Receipt; settings?: Partial<BusinessSettings> }
        if (payload.receipt) {
          setReceipt(payload.receipt)
          setPublicSettings({ ...blankSettings, ...payload.settings })
          setLoading(false)
          return
        }
      }
      const fallback = await supabase.rpc('get_public_receipt', { p_token: token })
      if (!active) return
      if (fallback.error) setError(fallback.error.message)
      else if (fallback.data && Array.isArray(fallback.data) && fallback.data[0]) {
        setReceipt(fallback.data[0] as Receipt)
      }
      setLoading(false)
    }
    void load()
    return () => {
      active = false
    }
  }, [token])

  const orgName = publicSettings.business_name || 'Swift Receipt'
  const tagline = resolveOrgTagline(publicSettings)

  return (
    <div className="public-page">
      <div className="public-top">
        <Link to="/" className="brand">
          <div className="brand-mark">
            <BrandIcon settings={publicSettings} />
          </div>
          <div>
            <b>{orgName}</b>
            <small>{tagline.toUpperCase()}</small>
          </div>
        </Link>
        <span className="secure-tag">
          <span /> Verified via Swift Receipt
        </span>
      </div>
      {loading ? (
        <div className="loading-row">
          <LoaderCircle className="spin" /> Loading receipt…
        </div>
      ) : error ? (
        <div className="panel public-missing">
          <div className="empty-icon">
            <FileText />
          </div>
          <h2>This receipt isn’t available</h2>
          <p>The receipt service could not load this link.</p>
        </div>
      ) : !receipt ? (
        <div className="panel public-missing">
          <div className="empty-icon">
            <FileText />
          </div>
          <h2>This receipt isn’t available</h2>
          <p>The link may have expired or public access may have been turned off.</p>
        </div>
      ) : (
        <PublicDocument r={receipt} settings={publicSettings} showActions />
      )}
      <footer className="public-footer">
        {publicSettings.phone && <span>{publicSettings.phone}</span>}
        {publicSettings.email && <span>{publicSettings.email}</span>}
        {publicSettings.website && <span>{publicSettings.website}</span>}
        <span>Powered by Swift Receipt</span>
      </footer>
    </div>
  )
}

function PublicDocument({
  r,
  settings,
  showActions = false,
}: {
  r: Receipt
  settings: BusinessSettings
  showActions?: boolean
}) {
  const [downloadError, setDownloadError] = useState('')
  const orgName = settings.business_name || 'Swift Receipt'
  const tagline = resolveOrgTagline(settings)
  const logoSrc = resolveOrgLogoSrc(settings)

  async function download() {
    try {
      downloadReceiptPdf(await createReceiptPdfFile(r, settings))
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : 'Could not generate the PDF receipt.')
    }
  }

  function sharePublicLink() {
    if (typeof navigator.share !== 'function') return
    try {
      const promise = navigator.share({
        title: `${orgName} receipt ${r.receipt_number}`,
        text: `Your ${orgName} receipt ${r.receipt_number} is ready.`,
        url: window.location.href,
      })
      void promise.catch((e) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) {
          setDownloadError('Could not open the device sharing menu. Copy the page address to share this receipt.')
        }
      })
    } catch {
      setDownloadError('Could not open the device sharing menu. Copy the page address to share this receipt.')
    }
  }

  return (
    <>
      {showActions && (
        <div className="receipt-document-actions">
          <button className="button secondary" onClick={download}>
            <ArrowDownToLine size={16} /> Download PDF
          </button>
          <button className="button secondary" onClick={() => window.print()}>
            <Activity size={16} /> Print receipt
          </button>
          {typeof navigator.share === 'function' && (
            <button className="button primary" onClick={sharePublicLink}>
              <Share2 size={16} /> Share receipt
            </button>
          )}
        </div>
      )}
      {downloadError && <div className="alert">{downloadError}</div>}
      <article className="receipt-document">
        <div className="receipt-document-header">
          <div className="receipt-company">
            <div className="brand-mark">
              <BrandIcon settings={settings} />
            </div>
            <div>
              <h2>{orgName}</h2>
              <p>{tagline}</p>
            </div>
          </div>
          <div className="receipt-reference">
            <span>RECEIPT</span>
            <b>{r.receipt_number}</b>
            <small>Issued {new Date(r.created_at).toLocaleDateString('en-GB')}</small>
          </div>
        </div>
        <div className="receipt-business-contact">
          {settings.phone && <span>{settings.phone}</span>}
          {settings.email && <span>{settings.email}</span>}
          {settings.address && <span>{settings.address}</span>}
          {settings.website && <span>{settings.website}</span>}
        </div>
        <div className="receipt-parties">
          <section>
            <small>RECEIVED FROM</small>
            <h3>{r.customer_name}</h3>
            {r.customer_phone && <p>{r.customer_phone}</p>}
            {r.customer_email && <p>{r.customer_email}</p>}
            {r.customer_address && <p>{r.customer_address}</p>}
          </section>
          <section>
            <small>SERVICE DETAILS</small>
            <h3>{r.service_type}</h3>
            <p>{r.service_description}</p>
            {r.service_location && <p>{r.service_location}</p>}
            {r.service_date && <p>Service date: {new Date(r.service_date + 'T00:00:00').toLocaleDateString('en-GB')}</p>}
          </section>
        </div>
        <section className="receipt-payment">
          <h3>Payment summary</h3>
          <div>
            <span>Total service amount</span>
            <b>{money(Number(r.total_amount))}</b>
          </div>
          <div>
            <span>Amount paid</span>
            <b>{money(Number(r.amount_paid))}</b>
          </div>
          <div className="receipt-balance">
            <span>Outstanding balance</span>
            <b>{money(Number(r.outstanding_balance))}</b>
          </div>
          <div>
            <span>Payment method</span>
            <b>{r.payment_method}</b>
          </div>
          <div>
            <span>Payment status</span>
            <Status status={r.payment_status} />
          </div>
          {r.payment_date && (
            <div>
              <span>Payment date</span>
              <b>{new Date(r.payment_date + 'T00:00:00').toLocaleDateString('en-GB')}</b>
            </div>
          )}
        </section>
        {r.additional_notes && (
          <section className="receipt-notes">
            <small>ADDITIONAL NOTES</small>
            <p>{r.additional_notes}</p>
          </section>
        )}
        <footer className="receipt-document-footer">
          <p>{settings.footer_message}</p>
          <div>
            <span />
            <small>Authorised signature</small>
          </div>
          <small className="receipt-contact-line">
            {[settings.phone, settings.email, settings.address, settings.website].filter(Boolean).join('  ·  ')}
          </small>
        </footer>
        <img className="receipt-watermark" src={logoSrc} alt="" aria-hidden="true" />
      </article>
    </>
  )
}

function SettingsPage({
  settings,
  organisation,
  onSave,
}: {
  settings: BusinessSettings
  organisation: OrganisationRecord | null
  onSave: (s: BusinessSettings) => void
}) {
  const [d, setD] = useState(settings)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => setD(settings), [settings])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const uid = (await supabase.auth.getUser()).data.user?.id
    const { data, error } = await supabase
      .from('business_settings')
      .upsert(
        {
          ...d,
          id: uid,
          organisation_id: organisation?.id || d.organisation_id,
        },
        { onConflict: 'id' }
      )
      .select()
      .single()
    setBusy(false)
    if (error) setMessage(error.message)
    else {
      onSave(data as BusinessSettings)
      setMessage('Business settings saved.')
    }
  }

  const field = (key: keyof BusinessSettings, label: string, placeholder: string, type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        value={(d[key] as string) || ''}
        placeholder={placeholder}
        onChange={(e) => setD({ ...d, [key]: e.target.value })}
      />
    </label>
  )

  return (
    <>
      <PageHead
        kicker="PREFERENCES"
        title="Organisation settings"
        subtitle="These details appear on your customer receipts and PDFs."
      />
      <form className="panel settings-panel" onSubmit={save}>
        <div className="settings-section">
          <div className="section-title">
            <span>
              <SettingsIcon size={16} />
            </span>
            <div>
              <h2>Business identity</h2>
              <p>Set the name, category, and contact details shown on your receipts.</p>
            </div>
          </div>
          <div className="field-grid">
            {field('business_name', 'Organisation name', 'Your business name')}
            {field('organisation_type', 'Organisation type / tagline', 'e.g. Cleaning Services')}
            {field('phone', 'Business phone', 'Add official business phone', 'tel')}
            {field('email', 'Business email', 'Add official business email', 'email')}
            {field('website', 'Website', 'Add official website', 'url')}
            <label className="full">
              Business address
              <input
                value={d.address || ''}
                onChange={(e) => setD({ ...d, address: e.target.value || null })}
                placeholder="Add official business address"
              />
            </label>
            <label className="full">
              Logo image URL <small>Optional</small>
              <input
                value={d.logo_url || ''}
                onChange={(e) => setD({ ...d, logo_url: e.target.value || null })}
                placeholder="https://…"
              />
            </label>
          </div>
        </div>
        <div className="settings-section">
          <div className="section-title">
            <span>
              <FileText size={16} />
            </span>
            <div>
              <h2>Receipt preferences</h2>
              <p>Choose the default currency and receipt closing message.</p>
            </div>
          </div>
          <div className="field-grid">
            <label>
              Default currency
              <select value={d.currency} onChange={(e) => setD({ ...d, currency: e.target.value })}>
                <option value="GHS">GHS · Ghana Cedi (GH₵)</option>
              </select>
            </label>
            <label className="full">
              Footer message
              <textarea
                rows={3}
                value={d.footer_message}
                onChange={(e) => setD({ ...d, footer_message: e.target.value })}
              />
            </label>
          </div>
        </div>
        {message && <div className={message.includes('saved') ? 'success' : 'alert'}>{message}</div>}
        <div className="form-footer">
          <span>Changes affect new receipts and PDF exports for your organisation.</span>
          <button className="button primary" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Save settings
          </button>
        </div>
      </form>
    </>
  )
}

export default App
