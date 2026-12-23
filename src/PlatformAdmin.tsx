import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Clock3,
  FileText,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import {
  AdminPermissions,
  callPlatformAdmin,
  PlatformActivityLog,
  PlatformAdminRecord,
  PlatformOrganisation,
  PlatformOverview,
  PlatformSettingsRecord,
  PlatformUserRow,
} from './lib/platformAdmin'
import { money, resolveOrgLogoSrc } from './lib/receipt'

const ADMIN_NAV = [
  { label: 'Overview', path: '/platform-admin', icon: LayoutDashboard },
  { label: 'Organisations', path: '/platform-admin/organisations', icon: Building2 },
  { label: 'Administrators', path: '/platform-admin/administrators', icon: UserCog },
  { label: 'Users', path: '/platform-admin/users', icon: Users },
  { label: 'Platform Analytics', path: '/platform-admin/analytics', icon: BarChart3 },
  { label: 'Activity Logs', path: '/platform-admin/logs', icon: Activity },
  { label: 'Platform Settings', path: '/platform-admin/settings', icon: SettingsIcon },
]

const PERMISSION_LABELS: Array<{ key: keyof AdminPermissions; label: string; hint: string }> = [
  { key: 'view_organisations', label: 'View organisations', hint: 'Inspect organisation records and details' },
  { key: 'manage_organisations', label: 'Manage organisations', hint: 'Suspend and reactivate organisations' },
  { key: 'view_users', label: 'View users', hint: 'Access the platform user directory' },
  { key: 'view_analytics', label: 'View platform analytics', hint: 'View growth charts and volume metrics' },
  { key: 'view_activity_logs', label: 'View activity logs', hint: 'Inspect platform-wide audit records' },
  { key: 'manage_platform_settings', label: 'Manage platform settings', hint: 'Update global Swift Receipt configuration' },
]

const ACTION_LABELS: Record<string, string> = {
  organisation_registered: 'Organisation registered',
  organisation_suspended: 'Organisation suspended',
  organisation_reactivated: 'Organisation reactivated',
  admin_appointed: 'Administrator appointed',
  admin_updated: 'Administrator updated',
  admin_suspended: 'Administrator suspended',
  admin_reactivated: 'Administrator reactivated',
  admin_revoked: 'Administrator revoked',
  platform_settings_updated: 'Platform settings updated',
  super_admin_bootstrapped: 'Primary Super Admin activated',
}

function fmtDate(value: string | null | undefined) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtDateTime(value: string | null | undefined) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function OrgAvatar({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const src = resolveOrgLogoSrc({ business_name: name, logo_url: logoUrl })
  return (
    <span className="org-avatar">
      <img src={src} alt={`${name} logo`} />
    </span>
  )
}

function RoleBadge({ role, isPrimary }: { role: 'super_admin' | 'platform_admin'; isPrimary?: boolean }) {
  return (
    <span className={`pa-role ${role === 'super_admin' ? 'super' : 'standard'}`}>
      {role === 'super_admin' ? (isPrimary ? 'Primary Super Admin' : 'Super Admin') : 'Platform Admin'}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`staff-status ${status === 'active' ? 'active' : status === 'suspended' ? 'inactive' : 'removed'}`}>
      <i />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

export default function PlatformAdmin({
  admin,
  hasOrgWorkspace,
  onLogout,
}: {
  admin: PlatformAdminRecord
  hasOrgWorkspace: boolean
  onLogout: () => Promise<void>
}) {
  const loc = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const isSuperAdmin = admin.role === 'super_admin'

  const activeTitle =
    ADMIN_NAV.find((n) => n.path === loc.pathname)?.label ||
    (loc.pathname.startsWith('/platform-admin/organisations/') ? 'Organisation details' : 'Platform Admin')

  return (
    <div className="app-shell pa-shell">
      <aside className={`sidebar pa-sidebar ${menuOpen ? 'open' : ''}`}>
        <Link to="/platform-admin" className="brand" onClick={() => setMenuOpen(false)}>
          <div className="brand-mark pa-brand-mark">
            <img className="brand-image" src="/swift-receipt/swift-receipt-logo.png" alt="Swift Receipt logo" />
          </div>
          <div>
            <b>Swift Receipt</b>
            <small>PLATFORM ADMIN</small>
          </div>
        </Link>

        <div className="side-label">PLATFORM CONTROL</div>
        <nav aria-label="Platform administration navigation">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon
            const isActive =
              item.path === '/platform-admin'
                ? loc.pathname === '/platform-admin'
                : loc.pathname.startsWith(item.path)
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMenuOpen(false)}
                className={`nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          {hasOrgWorkspace && (
            <Link to="/workspace" className="pa-switch-link" onClick={() => setMenuOpen(false)}>
              <Building2 size={15} />
              <span>Open my organisation</span>
              <ArrowRight size={14} />
            </Link>
          )}
          <div className="user-card">
            <div className="avatar pa-avatar">{(admin.full_name || admin.email)[0]?.toUpperCase() || 'A'}</div>
            <div className="user-meta">
              <b>{isSuperAdmin ? 'Super Admin' : 'Platform Admin'}</b>
              <small>{admin.email}</small>
            </div>
            <button className="icon-btn logout" aria-label="Log out" onClick={() => void onLogout()}>
              <LogOut size={16} />
            </button>
          </div>
          <div className="side-secure">
            <ShieldCheck size={15} /> Isolated platform control plane
          </div>
        </div>
      </aside>

      {menuOpen && <div className="mobile-scrim" onClick={() => setMenuOpen(false)} />}

      <div className="main-column">
        <header className="topbar">
          <button
            className="mobile-menu icon-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Open platform admin menu"
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
          <div className="crumb">
            <span>Swift Receipt Admin</span>
            <span className="slash">/</span>
            <b>{activeTitle}</b>
          </div>
          <div className="top-right">
            <RoleBadge role={admin.role} isPrimary={admin.is_primary} />
            <button className="button secondary small" onClick={() => void onLogout()}>
              <LogOut size={14} /> Logout
            </button>
          </div>
        </header>

        <main className="content">
          <Routes>
            <Route index element={<AdminOverview admin={admin} />} />
            <Route path="organisations" element={<OrganisationsPage admin={admin} />} />
            <Route path="organisations/:id" element={<OrganisationDetailPage admin={admin} />} />
            <Route path="administrators" element={<AdministratorsPage admin={admin} />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="logs" element={<ActivityLogsPage />} />
            <Route path="settings" element={<PlatformSettingsPage admin={admin} />} />
            <Route path="*" element={<Navigate to="/platform-admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

function AdminOverview({ admin }: { admin: PlatformAdminRecord }) {
  const [data, setData] = useState<PlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [suspendTarget, setSuspendTarget] = useState<PlatformOrganisation | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await callPlatformAdmin<PlatformOverview>({ action: 'overview' })
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load platform overview.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const canManageOrgs = admin.role === 'super_admin' || Boolean(admin.permissions?.manage_organisations)

  async function toggleOrgStatus(org: PlatformOrganisation, reason?: string) {
    try {
      await callPlatformAdmin({
        action: 'set-organisation-status',
        organisationId: org.id,
        status: org.status === 'active' ? 'suspended' : 'active',
        reason,
      })
      setSuspendTarget(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update organisation status.')
    }
  }

  if (loading) {
    return (
      <div className="loading-row">
        <LoaderCircle className="spin" /> Loading Swift Receipt platform overview…
      </div>
    )
  }

  const s = data?.stats
  const maxReceipts = Math.max(1, ...(data?.monthlySeries || []).map((m) => m.receipts))

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">PLATFORM OVERVIEW</div>
          <h1>Swift Receipt Control Center</h1>
          <p className="muted">Monitor registered organisations, platform growth, receipts, and security activity.</p>
        </div>
        <div className="actions-wrap">
          <Link className="button secondary" to="/platform-admin/logs">
            <Activity size={16} /> Activity logs
          </Link>
          <Link className="button primary" to="/platform-admin/organisations">
            <Building2 size={16} /> Manage organisations
          </Link>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      {s && (
        <div className="pa-stat-grid pa-stat-grid-4">
          <div className="stat-card">
            <div className="stat-icon">
              <Building2 size={17} />
            </div>
            <span className="stat-label">Total organisations</span>
            <strong>{s.totalOrganisations}</strong>
            <small>All registered businesses</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon green">
              <Check size={17} />
            </div>
            <span className="stat-label">Active organisations</span>
            <strong>{s.activeOrganisations}</strong>
            <small>Issuing receipts normally</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon pa-warn-icon">
              <PauseCircle size={17} />
            </div>
            <span className="stat-label">Suspended organisations</span>
            <strong>{s.suspendedOrganisations}</strong>
            <small>Restricted access · data preserved</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <Users size={17} />
            </div>
            <span className="stat-label">Total registered users</span>
            <strong>{s.totalUsers}</strong>
            <small>Owners, staff &amp; administrators</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon green">
              <FileText size={17} />
            </div>
            <span className="stat-label">Receipts generated</span>
            <strong>{s.totalReceipts}</strong>
            <small>{money(s.totalVolume)} total recorded</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon">
              <Clock3 size={17} />
            </div>
            <span className="stat-label">New organisations (30d)</span>
            <strong>{s.newOrganisationsRecent}</strong>
            <small>Registered in last 30 days</small>
          </div>
        </div>
      )}

      <div className="pa-two-col">
        <section className="panel pa-chart-panel">
          <div className="panel-head">
            <div>
              <h2>Platform receipt velocity</h2>
              <p>Receipts generated per month over the last 6 months.</p>
            </div>
            <Link to="/platform-admin/analytics" className="subtle-link">
              Full analytics <ArrowRight size={15} />
            </Link>
          </div>
          <div className="pa-bars">
            {(data?.monthlySeries || []).map((m) => (
              <div className="pa-bar-col" key={m.key}>
                <span className="pa-bar-value">{m.receipts}</span>
                <div className="pa-bar-track">
                  <div
                    className="pa-bar-fill"
                    style={{ height: `${Math.max(8, Math.round((m.receipts / maxReceipts) * 100))}%` }}
                  />
                </div>
                <small>{m.label}</small>
                <em>+{m.organisations} orgs</em>
              </div>
            ))}
          </div>
        </section>

        <section className="panel pa-top-panel">
          <div className="panel-head">
            <div>
              <h2>Top organisations</h2>
              <p>By cumulative receipt volume.</p>
            </div>
          </div>
          <div className="pa-top-list">
            {(data?.topOrganisations || []).map((org) => (
              <Link key={org.id} to={`/platform-admin/organisations/${org.id}`} className="pa-top-row">
                <div>
                  <b>{org.name}</b>
                  <small>
                    {org.organisation_type} · {org.receipt_count} receipts
                  </small>
                </div>
                <strong>{money(org.total_volume)}</strong>
              </Link>
            ))}
            {!(data?.topOrganisations || []).length && <p className="muted pa-empty-inline">No organisations recorded yet.</p>}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent organisations</h2>
            <p>Latest businesses registered on Swift Receipt.</p>
          </div>
          <Link to="/platform-admin/organisations" className="subtle-link">
            View all <ArrowRight size={15} />
          </Link>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Organisation</th>
                <th>Type</th>
                <th>Owner</th>
                <th>Registered</th>
                <th>Receipts</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(data?.recentOrganisations || []).map((org) => (
                <tr key={org.id}>
                  <td>
                    <Link to={`/platform-admin/organisations/${org.id}`} className="pa-org-cell">
                      <OrgAvatar name={org.name} logoUrl={org.logo_url} />
                      <span>
                        <b>{org.name}</b>
                        <small>{org.registration_email}</small>
                      </span>
                    </Link>
                  </td>
                  <td>{org.organisation_type}</td>
                  <td>{org.owner_name}</td>
                  <td>{fmtDate(org.created_at)}</td>
                  <td className="amount">{org.receipt_count}</td>
                  <td>
                    <StatusBadge status={org.status} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link className="icon-btn" title="View organisation" to={`/platform-admin/organisations/${org.id}`}>
                        <ArrowRight size={16} />
                      </Link>
                      {canManageOrgs &&
                        (org.status === 'active' ? (
                          <button
                            className="icon-btn danger"
                            title="Suspend organisation"
                            onClick={() => setSuspendTarget(org)}
                          >
                            <PauseCircle size={16} />
                          </button>
                        ) : (
                          <button
                            className="icon-btn"
                            title="Reactivate organisation"
                            onClick={() => void toggleOrgStatus(org)}
                          >
                            <PlayCircle size={16} />
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {suspendTarget && (
        <SuspendOrgModal
          org={suspendTarget}
          onClose={() => setSuspendTarget(null)}
          onConfirm={(reason) => void toggleOrgStatus(suspendTarget, reason)}
        />
      )}
    </div>
  )
}

function OrganisationsPage({ admin }: { admin: PlatformAdminRecord }) {
  const [orgs, setOrgs] = useState<PlatformOrganisation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all')
  const [suspendTarget, setSuspendTarget] = useState<PlatformOrganisation | null>(null)

  const canManage = admin.role === 'super_admin' || Boolean(admin.permissions?.manage_organisations)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await callPlatformAdmin<{ organisations: PlatformOrganisation[] }>({
        action: 'list-organisations',
      })
      setOrgs(res.organisations || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load organisations.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = useMemo(
    () =>
      orgs.filter((o) => {
        const q = query.trim().toLowerCase()
        const matchQuery =
          !q ||
          [o.name, o.organisation_type, o.owner_name, o.registration_email].some((v) =>
            (v || '').toLowerCase().includes(q)
          )
        const matchStatus = status === 'all' || o.status === status
        return matchQuery && matchStatus
      }),
    [orgs, query, status]
  )

  async function toggleStatus(org: PlatformOrganisation, reason?: string) {
    try {
      await callPlatformAdmin({
        action: 'set-organisation-status',
        organisationId: org.id,
        status: org.status === 'active' ? 'suspended' : 'active',
        reason,
      })
      setSuspendTarget(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update organisation status.')
    }
  }

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">ORGANISATIONS</div>
          <h1>Registered organisations</h1>
          <p className="muted">Inspect every business using Swift Receipt and manage account access safely.</p>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      <section className="panel history-panel pa-panel">
        <div className="filters">
          <div className="searchbox">
            <Search size={17} />
            <input
              placeholder="Search organisation, owner, email or type…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value as 'all' | 'active' | 'suspended')}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <div className="filter-count">{filtered.length} organisations</div>
        </div>

        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading organisations…
          </div>
        ) : filtered.length === 0 ? (
          <div className="team-empty">
            <Building2 size={28} />
            <b>No organisations found</b>
            <span>Try another search query or filter.</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Organisation</th>
                  <th>Type</th>
                  <th>Owner</th>
                  <th>Registration email</th>
                  <th>Registered</th>
                  <th>Receipts</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((org) => (
                  <tr key={org.id}>
                    <td>
                      <Link to={`/platform-admin/organisations/${org.id}`} className="pa-org-cell">
                        <OrgAvatar name={org.name} logoUrl={org.logo_url} />
                        <span>
                          <b>{org.name}</b>
                          <small>Prefix {org.receipt_prefix} · {org.member_count} team</small>
                        </span>
                      </Link>
                    </td>
                    <td>{org.organisation_type}</td>
                    <td>{org.owner_name}</td>
                    <td>{org.registration_email}</td>
                    <td>{fmtDate(org.created_at)}</td>
                    <td className="amount">{org.receipt_count}</td>
                    <td>
                      <StatusBadge status={org.status} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link
                          className="icon-btn"
                          title="View details"
                          to={`/platform-admin/organisations/${org.id}`}
                        >
                          <ArrowRight size={16} />
                        </Link>
                        {canManage &&
                          (org.status === 'active' ? (
                            <button
                              className="icon-btn danger"
                              title="Suspend organisation"
                              onClick={() => setSuspendTarget(org)}
                            >
                              <PauseCircle size={16} />
                            </button>
                          ) : (
                            <button
                              className="icon-btn"
                              title="Reactivate organisation"
                              onClick={() => void toggleStatus(org)}
                            >
                              <PlayCircle size={16} />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {suspendTarget && (
        <SuspendOrgModal
          org={suspendTarget}
          onClose={() => setSuspendTarget(null)}
          onConfirm={(reason) => void toggleStatus(suspendTarget, reason)}
        />
      )}
    </div>
  )
}

function OrganisationDetailPage({ admin }: { admin: PlatformAdminRecord }) {
  const { id } = useParams()
  const [data, setData] = useState<{
    organisation: PlatformOrganisation
    settings: any
    members: any[]
    recentReceipts: any[]
    receiptCount: number
    activityLogs: PlatformActivityLog[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showSuspendModal, setShowSuspendModal] = useState(false)

  const canManage = admin.role === 'super_admin' || Boolean(admin.permissions?.manage_organisations)

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const res = await callPlatformAdmin<any>({ action: 'get-organisation', organisationId: id })
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load organisation details.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [id])

  async function updateStatus(nextStatus: 'active' | 'suspended', reason?: string) {
    if (!data?.organisation) return
    try {
      await callPlatformAdmin({
        action: 'set-organisation-status',
        organisationId: data.organisation.id,
        status: nextStatus,
        reason,
      })
      setShowSuspendModal(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update organisation status.')
    }
  }

  if (loading) {
    return (
      <div className="loading-row">
        <LoaderCircle className="spin" /> Loading organisation details…
      </div>
    )
  }

  if (error || !data?.organisation) {
    return (
      <>
        <Link to="/platform-admin/organisations" className="back-link">
          <ArrowLeft size={15} /> Back to organisations
        </Link>
        <div className="alert">{error || 'Organisation not found.'}</div>
      </>
    )
  }

  const org = data.organisation

  return (
    <div className="pa-page">
      <Link to="/platform-admin/organisations" className="back-link">
        <ArrowLeft size={15} /> All organisations
      </Link>

      <div className="page-head">
        <div className="pa-detail-title">
          <OrgAvatar name={org.name} logoUrl={org.logo_url} />
          <div>
            <div className="eyebrow">ORGANISATION RECORD</div>
            <h1>{org.name}</h1>
            <p className="muted">
              {org.organisation_type} · Owner: {org.owner_name} ({org.registration_email})
            </p>
          </div>
        </div>
        {canManage && (
          <div className="actions-wrap">
            {org.status === 'active' ? (
              <button className="button secondary danger-text" onClick={() => setShowSuspendModal(true)}>
                <PauseCircle size={16} /> Suspend organisation
              </button>
            ) : (
              <button className="button primary" onClick={() => void updateStatus('active')}>
                <PlayCircle size={16} /> Reactivate organisation
              </button>
            )}
          </div>
        )}
      </div>

      {org.status === 'suspended' && (
        <div className="alert">
          <b>Organisation suspended</b>
          {org.suspended_reason ? ` — ${org.suspended_reason}` : ''}. All existing receipts and settings remain preserved.
        </div>
      )}

      <div className="pa-stat-grid pa-stat-grid-4">
        <div className="stat-card">
          <span className="stat-label">Account status</span>
          <div style={{ marginTop: 12 }}>
            <StatusBadge status={org.status} />
          </div>
          <small>Registered {fmtDate(org.created_at)}</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Receipts generated</span>
          <strong>{data.receiptCount}</strong>
          <small>Prefix {org.receipt_prefix}</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Workspace members</span>
          <strong>{data.members.length}</strong>
          <small>Owner &amp; staff accounts</small>
        </div>
        <div className="stat-card">
          <span className="stat-label">Public website</span>
          <strong style={{ fontSize: 16 }}>{data.settings?.website || '—'}</strong>
          <small>{data.settings?.phone || org.registration_email}</small>
        </div>
      </div>

      <div className="pa-two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Workspace members</h2>
              <p>Owner and staff accounts linked to this organisation.</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <b>{m.full_name || '—'}</b>
                    </td>
                    <td>{m.email}</td>
                    <td>{m.role}</td>
                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Organisation activity</h2>
              <p>Audit events affecting this organisation.</p>
            </div>
          </div>
          <div className="pa-log-list">
            {data.activityLogs.map((log) => (
              <div key={log.id} className="pa-log-item">
                <div>
                  <b>{ACTION_LABELS[log.action] || log.action}</b>
                  <small>
                    By {log.actor_email || 'System'} · {fmtDateTime(log.created_at)}
                  </small>
                </div>
              </div>
            ))}
            {data.activityLogs.length === 0 && <p className="muted pa-empty-inline">No administrative events logged yet.</p>}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent receipt references</h2>
            <p>Latest issued receipt numbers and totals (records remain preserved regardless of status).</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Receipt number</th>
                <th>Service</th>
                <th>Date</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.recentReceipts.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.receipt_number}</b>
                  </td>
                  <td>{r.service_type}</td>
                  <td>{fmtDate(r.created_at)}</td>
                  <td className="amount">{money(Number(r.total_amount))}</td>
                  <td>{r.payment_status}</td>
                </tr>
              ))}
              {data.recentReceipts.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No receipts generated by this organisation yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showSuspendModal && (
        <SuspendOrgModal
          org={org}
          onClose={() => setShowSuspendModal(false)}
          onConfirm={(reason) => void updateStatus('suspended', reason)}
        />
      )}
    </div>
  )
}

function SuspendOrgModal({
  org,
  onClose,
  onConfirm,
}: {
  org: PlatformOrganisation
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="staff-modal"
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm(reason)
        }}
      >
        <div className="modal-heading">
          <div>
            <span className="modal-icon">
              <ShieldAlert size={18} />
            </span>
            <h2>Suspend {org.name}?</h2>
            <p>
              Suspending prevents the organisation’s users from creating or modifying receipts. All existing receipts,
              staff, and settings are preserved.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <label>
          Suspension reason <span className="optional">Optional</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Account verification pending"
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary">
            Confirm suspension
          </button>
        </div>
      </form>
    </div>
  )
}

function AdministratorsPage({ admin }: { admin: PlatformAdminRecord }) {
  const [admins, setAdmins] = useState<PlatformAdminRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [showAppoint, setShowAppoint] = useState(false)
  const [editing, setEditing] = useState<PlatformAdminRecord | null>(null)
  const [selectedActivity, setSelectedActivity] = useState<PlatformAdminRecord | null>(null)

  const isSuperAdmin = admin.role === 'super_admin'

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await callPlatformAdmin<{ admins: PlatformAdminRecord[] }>({ action: 'list-admins' })
      setAdmins(res.admins || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load administrators.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = useMemo(
    () =>
      admins.filter((a) => {
        const q = query.trim().toLowerCase()
        return !q || [a.full_name || '', a.email, a.role].some((v) => v.toLowerCase().includes(q))
      }),
    [admins, query]
  )

  async function updateAdminStatus(target: PlatformAdminRecord, status: 'active' | 'suspended' | 'revoked') {
    setError('')
    setNotice('')
    try {
      await callPlatformAdmin({ action: 'update-admin', userId: target.user_id, status })
      setNotice(`Updated ${target.email} to ${status}.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update administrator.')
    }
  }

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">ACCESS GOVERNANCE</div>
          <h1>Platform administrators</h1>
          <p className="muted">
            {isSuperAdmin
              ? 'Appoint registered users as platform administrators and control their role and permissions.'
              : 'View platform administrators. Only the Super Admin can appoint or revoke administrator access.'}
          </p>
        </div>
        {isSuperAdmin && (
          <button className="button primary" onClick={() => setShowAppoint(true)}>
            <Plus size={16} /> Appoint administrator
          </button>
        )}
      </div>

      {error && <div className="alert">{error}</div>}
      {notice && <div className="success">{notice}</div>}

      <section className="panel history-panel pa-panel">
        <div className="filters">
          <div className="searchbox">
            <Search size={17} />
            <input
              placeholder="Search administrator by name, email or role…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="filter-count">{filtered.length} administrators</div>
        </div>

        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading administrators…
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Role</th>
                  <th>Appointed</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const canEdit = isSuperAdmin && !item.is_primary && item.user_id !== admin.user_id
                  return (
                    <tr key={item.user_id}>
                      <td>
                        <div className="pa-org-cell">
                          <span className="staff-avatar">
                            {(item.full_name || item.email)[0]?.toUpperCase() || 'A'}
                          </span>
                          <span>
                            <b>{item.full_name || item.email}</b>
                            <small>{item.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <RoleBadge role={item.role} isPrimary={item.is_primary} />
                      </td>
                      <td>
                        <div>{fmtDate(item.appointed_at)}</div>
                        <small className="muted">
                          {item.appointed_by_email ? `by ${item.appointed_by_email}` : 'System'}
                        </small>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-btn"
                            title="View administrator activity"
                            onClick={() => setSelectedActivity(item)}
                          >
                            <Activity size={16} />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                className="icon-btn"
                                title="Edit role & permissions"
                                onClick={() => setEditing(item)}
                              >
                                <KeyRound size={16} />
                              </button>
                              {item.status === 'active' ? (
                                <button
                                  className="icon-btn danger"
                                  title="Suspend administrator"
                                  onClick={() => void updateAdminStatus(item, 'suspended')}
                                >
                                  <PauseCircle size={16} />
                                </button>
                              ) : (
                                <button
                                  className="icon-btn"
                                  title="Reactivate administrator"
                                  onClick={() => void updateAdminStatus(item, 'active')}
                                >
                                  <PlayCircle size={16} />
                                </button>
                              )}
                              {item.status !== 'revoked' && (
                                <button
                                  className="icon-btn danger"
                                  title="Revoke administrator access"
                                  onClick={() => void updateAdminStatus(item, 'revoked')}
                                >
                                  <LockKeyhole size={16} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showAppoint && (
        <AppointAdminModal
          onClose={() => setShowAppoint(false)}
          onSaved={async () => {
            setShowAppoint(false)
            setNotice('Administrator appointed successfully.')
            await load()
          }}
        />
      )}

      {editing && (
        <EditAdminModal
          target={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            setNotice('Administrator role and permissions updated.')
            await load()
          }}
        />
      )}

      {selectedActivity && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setSelectedActivity(null)}>
          <section className="staff-modal">
            <div className="modal-heading">
              <div>
                <h2>{selectedActivity.full_name || selectedActivity.email}</h2>
                <p>Recent platform administration actions</p>
              </div>
              <button className="icon-btn" onClick={() => setSelectedActivity(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="pa-log-list">
              {(selectedActivity.recent_actions || []).map((a) => (
                <div key={a.id} className="pa-log-item">
                  <div>
                    <b>{ACTION_LABELS[a.action] || a.action}</b>
                    <small>
                      {a.target_label || 'Platform'} · {fmtDateTime(a.created_at)}
                    </small>
                  </div>
                </div>
              ))}
              {!(selectedActivity.recent_actions || []).length && (
                <p className="muted">No recent actions recorded for this administrator.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function AppointAdminModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'platform_admin' | 'super_admin'>('platform_admin')
  const [permissions, setPermissions] = useState<AdminPermissions>({
    view_organisations: true,
    manage_organisations: true,
    view_users: true,
    view_analytics: true,
    view_activity_logs: true,
    manage_platform_settings: false,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await callPlatformAdmin({ action: 'appoint-admin', email, role, permissions })
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not appoint administrator.')
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="staff-modal" onSubmit={submit}>
        <div className="modal-heading">
          <div>
            <span className="modal-icon">
              <UserCog size={18} />
            </span>
            <h2>Appoint platform administrator</h2>
            <p>Enter the email address of an existing registered Swift Receipt user.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {error && <div className="alert">{error}</div>}
        <label>
          Registered user email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@swiftreceipt.app"
            autoFocus
          />
        </label>
        <label>
          Administrator role
          <select value={role} onChange={(e) => setRole(e.target.value as 'platform_admin' | 'super_admin')}>
            <option value="platform_admin">Platform Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </label>
        {role === 'platform_admin' && (
          <div className="pa-perm-group">
            <small>Assigned permissions</small>
            {PERMISSION_LABELS.map((p) => (
              <label key={p.key} className="pa-perm-item">
                <input
                  type="checkbox"
                  checked={Boolean(permissions[p.key])}
                  onChange={(e) => setPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                />
                <span>
                  <b>{p.label}</b>
                  <small>{p.hint}</small>
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Appoint administrator
          </button>
        </div>
      </form>
    </div>
  )
}

function EditAdminModal({
  target,
  onClose,
  onSaved,
}: {
  target: PlatformAdminRecord
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [role, setRole] = useState<'platform_admin' | 'super_admin'>(target.role)
  const [permissions, setPermissions] = useState<AdminPermissions>(target.permissions)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await callPlatformAdmin({
        action: 'update-admin',
        userId: target.user_id,
        role,
        permissions,
      })
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update administrator.')
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="staff-modal" onSubmit={submit}>
        <div className="modal-heading">
          <div>
            <h2>Edit administrator permissions</h2>
            <p>{target.email}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {error && <div className="alert">{error}</div>}
        <label>
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as 'platform_admin' | 'super_admin')}>
            <option value="platform_admin">Platform Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </label>
        {role === 'platform_admin' && (
          <div className="pa-perm-group">
            <small>Assigned permissions</small>
            {PERMISSION_LABELS.map((p) => (
              <label key={p.key} className="pa-perm-item">
                <input
                  type="checkbox"
                  checked={Boolean(permissions[p.key])}
                  onChange={(e) => setPermissions((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                />
                <span>
                  <b>{p.label}</b>
                  <small>{p.hint}</small>
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Save permissions
          </button>
        </div>
      </form>
    </div>
  )
}

function UsersPage() {
  const [users, setUsers] = useState<PlatformUserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    callPlatformAdmin<{ users: PlatformUserRow[] }>({ action: 'list-users' })
      .then((res) => setUsers(res.users || []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load users.'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(
    () =>
      users.filter((u) => {
        const q = query.trim().toLowerCase()
        return (
          !q ||
          [u.email, u.full_name || '', u.organisation_name || '', u.admin_role || ''].some((v) =>
            v.toLowerCase().includes(q)
          )
        )
      }),
    [users, query]
  )

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">USER DIRECTORY</div>
          <h1>Platform users</h1>
          <p className="muted">All authenticated user accounts across organisations and platform administration.</p>
        </div>
      </div>
      {error && <div className="alert">{error}</div>}
      <section className="panel history-panel pa-panel">
        <div className="filters">
          <div className="searchbox">
            <Search size={17} />
            <input
              placeholder="Search user name, email or organisation…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="filter-count">{filtered.length} users</div>
        </div>
        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading users…
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Organisation</th>
                  <th>Workspace role</th>
                  <th>Platform access</th>
                  <th>Joined</th>
                  <th>Last sign in</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <b>{u.full_name || u.email}</b>
                      <small>{u.email}</small>
                    </td>
                    <td>{u.organisation_name || '—'}</td>
                    <td>{u.org_role || '—'}</td>
                    <td>
                      {u.admin_role ? (
                        <RoleBadge role={u.admin_role} isPrimary={u.is_primary_admin} />
                      ) : (
                        <span className="muted">Standard user</span>
                      )}
                    </td>
                    <td>{fmtDate(u.created_at)}</td>
                    <td>{fmtDate(u.last_sign_in_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function AnalyticsPage() {
  const [data, setData] = useState<PlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    callPlatformAdmin<PlatformOverview>({ action: 'overview' })
      .then((res) => setData(res))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load analytics.'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="loading-row">
        <LoaderCircle className="spin" /> Loading platform analytics…
      </div>
    )
  }

  const s = data?.stats
  const maxVolume = Math.max(1, ...(data?.monthlySeries || []).map((m) => m.volume))

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">ANALYTICS</div>
          <h1>Platform analytics</h1>
          <p className="muted">Cross-organisation receipt volume, collection trends, and workspace adoption.</p>
        </div>
      </div>
      {error && <div className="alert">{error}</div>}
      {s && (
        <div className="pa-stat-grid pa-stat-grid-4">
          <div className="stat-card">
            <span className="stat-label">Platform receipt value</span>
            <strong>{money(s.totalVolume)}</strong>
            <small>{s.totalReceipts} receipts issued</small>
          </div>
          <div className="stat-card">
            <span className="stat-label">Total collected</span>
            <strong>{money(s.totalCollected)}</strong>
            <small>
              {s.totalVolume > 0 ? `${Math.round((s.totalCollected / s.totalVolume) * 100)}% collection rate` : 'No volume yet'}
            </small>
          </div>
          <div className="stat-card">
            <span className="stat-label">Active vs suspended</span>
            <strong>
              {s.activeOrganisations} / {s.suspendedOrganisations}
            </strong>
            <small>Active / Suspended organisations</small>
          </div>
          <div className="stat-card">
            <span className="stat-label">Avg receipts per org</span>
            <strong>{s.totalOrganisations > 0 ? (s.totalReceipts / s.totalOrganisations).toFixed(1) : '0'}</strong>
            <small>Across {s.totalOrganisations} organisations</small>
          </div>
        </div>
      )}

      <section className="panel pa-chart-panel">
        <div className="panel-head">
          <div>
            <h2>Monthly recorded receipt volume (GH₵)</h2>
            <p>Aggregate transaction value recorded across all organisations.</p>
          </div>
        </div>
        <div className="pa-bars">
          {(data?.monthlySeries || []).map((m) => (
            <div className="pa-bar-col" key={m.key}>
              <span className="pa-bar-value">{Math.round(m.volume)}</span>
              <div className="pa-bar-track">
                <div
                  className="pa-bar-fill green"
                  style={{ height: `${Math.max(8, Math.round((m.volume / maxVolume) * 100))}%` }}
                />
              </div>
              <small>{m.label}</small>
              <em>{m.receipts} receipts</em>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function ActivityLogsPage() {
  const [logs, setLogs] = useState<PlatformActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')

  useEffect(() => {
    callPlatformAdmin<{ logs: PlatformActivityLog[] }>({ action: 'list-logs' })
      .then((res) => setLogs(res.logs || []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load activity logs.'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(
    () =>
      logs.filter((l) => {
        const q = query.trim().toLowerCase()
        const matchQ =
          !q ||
          [l.action, l.actor_email || '', l.target_label || ''].some((v) => v.toLowerCase().includes(q))
        const matchA = actionFilter === 'all' || l.action === actionFilter
        return matchQ && matchA
      }),
    [logs, query, actionFilter]
  )

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">AUDIT TRAIL</div>
          <h1>Platform activity logs</h1>
          <p className="muted">Protected, immutable record of registrations, suspensions, and administrative actions.</p>
        </div>
      </div>
      {error && <div className="alert">{error}</div>}
      <section className="panel history-panel pa-panel">
        <div className="filters">
          <div className="searchbox">
            <Search size={17} />
            <input
              placeholder="Search actor, target or event…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="all">All events</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <div className="filter-count">{filtered.length} entries</div>
        </div>
        {loading ? (
          <div className="loading-row">
            <LoaderCircle className="spin" /> Loading audit logs…
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Action performed</th>
                  <th>Actor</th>
                  <th>Affected account / org</th>
                  <th>Date &amp; time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <b>{ACTION_LABELS[l.action] || l.action}</b>
                    </td>
                    <td>
                      {l.actor_email || 'System'}
                      {l.actor_role && <small>{l.actor_role}</small>}
                    </td>
                    <td>{l.target_label || '—'}</td>
                    <td>{fmtDateTime(l.created_at)}</td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No activity log entries match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function PlatformSettingsPage({ admin }: { admin: PlatformAdminRecord }) {
  const [form, setForm] = useState<PlatformSettingsRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const canManage = admin.role === 'super_admin' || Boolean(admin.permissions?.manage_platform_settings)

  useEffect(() => {
    callPlatformAdmin<{ settings: PlatformSettingsRecord }>({ action: 'get-settings' })
      .then((res) => setForm(res.settings))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load platform settings.'))
      .finally(() => setLoading(false))
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form || !canManage) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await callPlatformAdmin<{ settings: PlatformSettingsRecord }>({
        action: 'update-settings',
        ...form,
      })
      setForm(res.settings)
      setMessage('Platform settings saved and logged.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save platform settings.')
    } finally {
      setBusy(false)
    }
  }

  if (loading || !form) {
    return (
      <div className="loading-row">
        <LoaderCircle className="spin" /> Loading platform settings…
      </div>
    )
  }

  return (
    <div className="pa-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">CONFIGURATION</div>
          <h1>Platform settings</h1>
          <p className="muted">Global configuration for Swift Receipt registration, support contact, and defaults.</p>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}
      {message && <div className="success">{message}</div>}

      <form className="panel settings-panel" onSubmit={save}>
        <div className="settings-section">
          <div className="section-title">
            <span>
              <SettingsIcon size={16} />
            </span>
            <div>
              <h2>Platform identity &amp; support</h2>
              <p>Displayed on system pages and suspension notices.</p>
            </div>
          </div>
          <div className="field-grid">
            <label>
              Platform name
              <input
                disabled={!canManage}
                value={form.platform_name}
                onChange={(e) => setForm({ ...form, platform_name: e.target.value })}
              />
            </label>
            <label>
              Support email
              <input
                disabled={!canManage}
                type="email"
                value={form.support_email}
                onChange={(e) => setForm({ ...form, support_email: e.target.value })}
              />
            </label>
            <label>
              Support phone
              <input
                disabled={!canManage}
                value={form.support_phone || ''}
                onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
                placeholder="+233 …"
              />
            </label>
            <label className="full">
              Default receipt footer
              <textarea
                disabled={!canManage}
                rows={2}
                value={form.default_receipt_footer}
                onChange={(e) => setForm({ ...form, default_receipt_footer: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="settings-section">
          <div className="section-title">
            <span>
              <ShieldCheck size={16} />
            </span>
            <div>
              <h2>Registration &amp; availability</h2>
              <p>Control whether new organisations can self-register on Swift Receipt.</p>
            </div>
          </div>
          <div className="pa-toggle-list">
            <label className="pa-perm-item">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={form.allow_new_registrations}
                onChange={(e) => setForm({ ...form, allow_new_registrations: e.target.checked })}
              />
              <span>
                <b>Allow new organisation registrations</b>
                <small>When disabled, the public registration page pauses new signups.</small>
              </span>
            </label>
            <label className="pa-perm-item">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={form.maintenance_mode}
                onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })}
              />
              <span>
                <b>Platform maintenance notice</b>
                <small>Flags scheduled maintenance across Swift Receipt workspaces.</small>
              </span>
            </label>
          </div>
        </div>

        <div className="form-footer">
          <span>{canManage ? 'Changes take effect immediately and are recorded in Activity Logs.' : 'Read-only view.'}</span>
          {canManage && (
            <button className="button primary" disabled={busy}>
              {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Save platform settings
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
